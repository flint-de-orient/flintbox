import { useMemo, useState, useEffect, useCallback } from "react";
import { Search, Download, MessageSquare } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/Avatar";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Channel, channelMeta } from "@/data/mockLeads";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const API = "/api-backend";
const channels: (Channel | "all")[] = ["all", "whatsapp", "facebook", "instagram", "email"];

type DateFilter = "newest" | "oldest" | "today" | "yesterday" | "week";
const dateFilterOptions: { value: DateFilter; label: string }[] = [
  { value: "newest",    label: "Newest contacts" },
  { value: "oldest",    label: "Oldest contacts" },
  { value: "today",     label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week",      label: "Last 1 week" },
];

type LeadFilter = "all" | "hot" | "warm" | "cold";
const leadFilterOptions: { value: LeadFilter; label: string }[] = [
  { value: "all",  label: "All leads" },
  { value: "hot",  label: "Hot leads" },
  { value: "warm", label: "Warm leads" },
  { value: "cold", label: "Cold leads" },
];
const LEAD_TAG: Record<Exclude<LeadFilter, "all">, string> = {
  hot: "Hot lead", warm: "Warm lead", cold: "Cold lead",
};

const colorPalette = [
  "from-rose-400 to-pink-500",
  "from-amber-400 to-orange-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-indigo-500",
  "from-violet-400 to-fuchsia-500",
  "from-lime-400 to-green-500",
  "from-cyan-400 to-blue-500",
  "from-red-400 to-rose-500",
];
const pickColor = (s: string) =>
  colorPalette[Math.abs([...s].reduce((a, c) => a + c.charCodeAt(0), 0)) % colorPalette.length];

// Lead temperature from the number of messages the person sent (sender = "user").
//   >= 5 → Hot · 3–4 (more than 2) → Warm · 1–2 → Cold · 0 → none
function leadTag(userCount: number): string | null {
  if (userCount >= 5) return "Hot lead";
  if (userCount > 2)  return "Warm lead";
  if (userCount >= 1) return "Cold lead";
  return null;
}
const leadBadgeClass = (t: string) =>
  t === "Hot lead"  ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
  : t === "Warm lead" ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
  : t === "Cold lead" ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400"
  : "";

interface UnifiedContact {
  id: string;
  name: string;
  handle: string;
  avatarColor: string;
  channel: Channel;
  status: string;
  tags: string[];
  assignedTo?: string;
  assignedToName?: string;
  lastMessageAt: string;
}

interface Employee {
  _id: string;
  name: string;
  email: string;
}

export default function Contacts() {
  const [query, setQuery]       = useState("");
  const [active, setActive]     = useState<Channel | "all">("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("newest");
  const [leadFilter, setLeadFilter] = useState<LeadFilter>("all");
  const [contacts, setContacts] = useState<UnifiedContact[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({}); // contactId -> employeeId
  const [assignedNames, setAssignedNames] = useState<Record<string, string>>({}); // contactId -> employeeName

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const navigate = useNavigate();

  // Open this contact's conversation in the right channel inbox.
  const openConversation = (l: UnifiedContact) => {
    const h = encodeURIComponent(l.handle);
    if (l.channel === "facebook")       navigate(`/inbox/facebook?senderId=${h}`);
    else if (l.channel === "instagram") navigate(`/inbox/instagram?senderId=${h}`);
    else if (l.channel === "email")     navigate(`/inbox/email?email=${h}`);
    else                                navigate(`/inbox/whatsapp?number=${h}`);
  };

  // Load employees (admin only)
  useEffect(() => {
    if (!isAdmin) return;
    fetch(`${API}/profile/employees`)
      .then((r) => r.json())
      .then((data) => Array.isArray(data) && setEmployees(data))
      .catch(() => {});
  }, [isAdmin]);

  // Load existing assignments
  const loadAssignments = useCallback(() => {
    fetch(`${API}/assignments`)
      .then((r) => r.json())
      .then((data: { contactId: string; assignedTo: { _id: string; name: string } }[]) => {
        if (!Array.isArray(data)) return;
        const map: Record<string, string>  = {};
        const names: Record<string, string> = {};
        data.forEach((a) => {
          map[a.contactId]   = a.assignedTo?._id ?? "";
          names[a.contactId] = a.assignedTo?.name ?? "";
        });
        setAssignments(map);
        setAssignedNames(names);
      })
      .catch(() => {});
  }, []);

  useEffect(() => { loadAssignments(); }, [loadAssignments]);

  // Load contacts
  useEffect(() => {
    const toContact = (channel: Channel, id: string, name: string, handle: string, ts: string, userCount: number): UnifiedContact => {
      const tag = leadTag(userCount);
      return {
        id: `${channel}-${id}`,
        name: name || handle,
        handle,
        avatarColor: pickColor(id),
        channel,
        status: "open",
        tags: tag ? [tag] : [],
        lastMessageAt: ts,
      };
    };

    Promise.allSettled([
      fetch(`${API}/conversations`).then((r) => r.json()),
      fetch(`${API}/fb/conversations`).then((r) => r.json()),
      fetch(`${API}/wp/conversations`).then((r) => r.json()),
    ]).then(([emailRes, fbRes, wpRes]) => {
      const all: UnifiedContact[] = [];

      if (emailRes.status === "fulfilled" && Array.isArray(emailRes.value))
        emailRes.value.forEach((c: { email: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("email", c.email, c.name, c.email, c.lastTimestamp, c.userCount ?? 0))
        );

      if (fbRes.status === "fulfilled" && Array.isArray(fbRes.value))
        fbRes.value.forEach((c: { senderId: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("facebook", c.senderId, c.name, c.senderId, c.lastTimestamp, c.userCount ?? 0))
        );

      if (wpRes.status === "fulfilled" && Array.isArray(wpRes.value))
        wpRes.value.forEach((c: { number: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("whatsapp", c.number, c.name, c.number, c.lastTimestamp, c.userCount ?? 0))
        );

      setContacts(all);
    }).catch(() => toast.error("Failed to load contacts"));
  }, []);

  const handleAssign = async (contactId: string, channel: Channel, employeeId: string) => {
    try {
      if (!employeeId) {
        await fetch(`${API}/assignments`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contactId, channel }),
        });
        setAssignments((prev) => { const n = { ...prev }; delete n[contactId]; return n; });
        setAssignedNames((prev) => { const n = { ...prev }; delete n[contactId]; return n; });
        toast.success("Assignment removed");
        return;
      }

      const res  = await fetch(`${API}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId, channel, assignedTo: employeeId }),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error ?? "Failed to assign"); return; }

      setAssignments((prev) => ({ ...prev, [contactId]: employeeId }));
      setAssignedNames((prev) => ({ ...prev, [contactId]: data.data.assignedTo.name }));
      toast.success(`Assigned to ${data.data.assignedTo.name}`);
    } catch {
      toast.error("Failed to assign contact");
    }
  };

  const filtered = useMemo(() => {
    let list = contacts;

    // Employee sees only their assigned contacts
    if (!isAdmin) {
      list = list.filter((l) => assignments[l.id] === userId);
    }

    if (active !== "all") list = list.filter((l) => l.channel === active);
    if (leadFilter !== "all") list = list.filter((l) => l.tags.includes(LEAD_TAG[leadFilter]));
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.handle.toLowerCase().includes(q) ||
          l.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    // Date-range filter
    const ts = (l: UnifiedContact) => new Date(l.lastMessageAt).getTime();
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const yesterdayStart = new Date(todayStart); yesterdayStart.setDate(todayStart.getDate() - 1);
    const weekStart = new Date(todayStart); weekStart.setDate(todayStart.getDate() - 6); // last 7 days incl. today

    if (dateFilter === "today") list = list.filter((l) => ts(l) >= todayStart.getTime());
    else if (dateFilter === "yesterday") list = list.filter((l) => ts(l) >= yesterdayStart.getTime() && ts(l) < todayStart.getTime());
    else if (dateFilter === "week") list = list.filter((l) => ts(l) >= weekStart.getTime());

    // Sort: newest-first by default; "oldest" reverses it.
    const sorted = [...list].sort((a, b) => ts(b) - ts(a));
    return dateFilter === "oldest" ? sorted.reverse() : sorted;
  }, [contacts, query, active, isAdmin, assignments, userId, dateFilter, leadFilter]);

  const exportCSV = () => {
    const rows = [
      ["Name", "Handle", "Channel", "Status", "Tags", "Assigned", "Last activity"],
      ...filtered.map((l) => [
        l.name, l.handle, l.channel, l.status,
        l.tags.join("|"), assignedNames[l.id] ?? "", l.lastMessageAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = `flintbox-contacts-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Contacts exported");
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Contacts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin ? "All leads across every channel." : "Your assigned leads."}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={leadFilter}
            onChange={(e) => setLeadFilter(e.target.value as LeadFilter)}
            aria-label="Filter contacts by lead temperature"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          >
            {leadFilterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            aria-label="Filter contacts by date"
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          >
            {dateFilterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <Button onClick={exportCSV} variant="outline" className="w-full gap-2 rounded-md border-border hover:bg-neutral-100 sm:w-auto">
            <Download className="h-4 w-4" /> Export CSV
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 flex items-center gap-2 rounded-md border border-border px-2.5 h-10 focus-within:ring-2 focus-within:ring-ring" style={{ backgroundColor: "#F8FAFC" }}>
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, handle or tag…"
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {channels.map((c) => (
            <Button
              key={c}
              size="sm"
              variant={active === c ? "default" : "outline"}
              onClick={() => setActive(c)}
              className={cn("h-8 rounded-md text-xs capitalize", active === c ? "text-white" : "border-border")}
              style={active === c ? { backgroundColor: "#062127" } : {}}
            >
              {c === "all" ? "All" : channelMeta[c].label}
            </Button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-elegant">
        {/* Mobile */}
        <ul className="divide-y divide-border md:hidden">
          {filtered.map((l) => {
            const meta = channelMeta[l.channel];
            return (
              <li key={l.id} className="flex items-center gap-3 p-4">
                <Avatar name={l.name} color={l.avatarColor} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{l.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{l.handle}</p>
                </div>
                <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", meta.bg)}>
                  <ChannelIcon channel={l.channel} className={cn("h-3.5 w-3.5", meta.color)} />
                </span>
                <button
                  onClick={() => openConversation(l)}
                  title="Open conversation"
                  aria-label="Open conversation"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <MessageSquare className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>

        {/* Desktop */}
        <table className="hidden w-full text-sm md:table">
          <thead className="border-b border-border bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Name</th>
              <th className="px-4 py-3 text-left font-semibold">Channel</th>
              <th className="px-4 py-3 text-left font-semibold">Status</th>
              <th className="px-4 py-3 text-left font-semibold">Tags</th>
              <th className="px-4 py-3 text-left font-semibold">Assigned</th>
              <th className="px-4 py-3 text-left font-semibold">Last activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((l) => {
              const meta = channelMeta[l.channel];
              return (
                <tr key={l.id} className="transition-colors hover:bg-accent/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={l.name} color={l.avatarColor} size={36} />
                      <div>
                        <p className="font-semibold">{l.name}</p>
                        <p className="text-xs text-muted-foreground">{l.handle}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", meta.bg, meta.color)}>
                      <ChannelIcon channel={l.channel} className="h-3 w-3" />
                      {meta.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="secondary" className="capitalize">{l.status}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {l.tags.map((t) => (
                        <Badge key={t} variant="outline" className={cn("whitespace-nowrap text-[11px] font-medium", leadBadgeClass(t))}>{t}</Badge>
                      ))}
                      {l.tags.length === 0 && <span className="text-xs text-muted-foreground">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {isAdmin ? (
                      <select
                        value={assignments[l.id] ?? ""}
                        onChange={(e) => handleAssign(l.id, l.channel, e.target.value)}
                        className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        <option value="">Unassigned</option>
                        {employees.map((emp) => (
                          <option key={emp._id} value={emp._id}>{emp.name}</option>
                        ))}
                      </select>
                    ) : (
                      <span>{assignedNames[l.id] ?? <span className="text-muted-foreground">—</span>}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    <div className="flex items-center justify-between gap-2">
                      <span>{formatRelative(l.lastMessageAt)}</span>
                      <button
                        onClick={() => openConversation(l)}
                        title="Open conversation"
                        aria-label="Open conversation"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  {isAdmin ? "No contacts found." : "No contacts assigned to you yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
