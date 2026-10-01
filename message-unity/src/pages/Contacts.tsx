import { useMemo, useState, useEffect, useCallback } from "react";
import { Search, FileSpreadsheet, Phone, Mail, MessageSquare, Clock, ChevronDown } from "lucide-react";
import { FileDownIcon } from "@/components/icons/FileDownIcon";
import { NotebookIcon } from "@/components/icons/NotebookIcon";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/Avatar";
import { ChannelIcon } from "@/components/ChannelIcon";
import { FollowUpPicker } from "@/components/FollowUpPicker";
import { PageHeading } from "@/components/layout/PageHeading";
import { LeadBadge } from "@/components/LeadBadge";
import { useLeadScores, LEAD_LABEL } from "@/lib/leadScore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Channel, channelMeta } from "@/data/mockLeads";
import { formatRelative, toFollowUpISO, formatFollowUp } from "@/lib/time";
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

// The four bands from the scheme, kept distinct rather than folded into the
// three-label CRM view — Priority Hot is a human-sales queue, so it needs to be
// filterable on its own.
//   0-29 Cold · 30-54 Warm · 55-74 Hot · 75-100 Priority Hot
type LeadFilter = "all" | "priority" | "hot" | "warm" | "cold";
const leadFilterOptions: { value: LeadFilter; label: string }[] = [
  { value: "all",      label: "All leads" },
  { value: "priority", label: "Priority hot" },
  { value: "hot",      label: "Hot leads" },
  { value: "warm",     label: "Warm leads" },
  { value: "cold",     label: "Cold leads" },
];
// Matched against `temperature`, so "Hot leads" means 55-74 exactly and does
// not silently include the Priority Hot band above it.
const LEAD_FILTER_TEMPERATURE: Record<Exclude<LeadFilter, "all">, string> = {
  priority: "PRIORITY_HOT", hot: "HOT", warm: "WARM", cold: "COLD",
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

// Lead temperature comes from the scoring engine — see components/LeadBadge.tsx.
// It replaced a rule that counted messages, where nine "hi"s made a Hot lead.

// Follow-up pipeline status options + the colour for the current value.
const followUpOptions = [
  { value: "not_contacted", label: "Not contacted" },
  { value: "contacted",     label: "Contacted" },
  { value: "closed_won",    label: "Closed Won" },
  { value: "closed_lost",   label: "Closed Lost" },
];
const statusTextClass = (s: string) =>
  s === "closed_won"    ? "text-emerald-600 dark:text-emerald-400"
  : s === "closed_lost" ? "text-red-600 dark:text-red-400"
  : s === "contacted"   ? "text-sky-600 dark:text-sky-400"
  : "text-muted-foreground";
const statusLabelMap: Record<string, string> = {
  not_contacted: "Not contacted",
  contacted: "Contacted",
  closed_won: "Closed Won",
  closed_lost: "Closed Lost",
};

interface NoteEntry { text: string; author: string; at: string; type?: string; followUpAt?: string; }

const noteTypes = [
  { value: "call",    label: "Call",    Icon: Phone },
  { value: "message", label: "Message", Icon: MessageSquare },
  { value: "email",   label: "Email",   Icon: Mail },
];
const NoteTypeIcon = ({ type }: { type?: string }) => {
  const Icon = type === "call" ? Phone : type === "email" ? Mail : MessageSquare;
  return <Icon className="h-3.5 w-3.5" />;
};

// Form-style modal: a timeline of notes (Call / Message / Email) with add + edit.
function NotesDialog({
  open, status, notes, userName, onClose, onPersist,
}: {
  open: boolean;
  status: string;
  notes: NoteEntry[];
  userName: string;
  onClose: () => void;
  onPersist: (notes: NoteEntry[]) => void;
}) {
  const [addDraft, setAddDraft] = useState("");
  const [noteType, setNoteType] = useState<string>("call");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpTime, setFollowUpTime] = useState("");
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [showAll, setShowAll] = useState(false);

  // Newest first for display only — notes stay in write order underneath, so
  // each row carries its original index for editing.
  const ordered = useMemo(
    () =>
      notes
        .map((n, index) => ({ n, index }))
        .sort((a, b) => {
          const ta = a.n.at ? new Date(a.n.at).getTime() : 0;
          const tb = b.n.at ? new Date(b.n.at).getTime() : 0;
          return tb - ta || b.index - a.index;   // undated notes fall back to write order
        }),
    [notes]
  );

  const addNote = () => {
    const text = addDraft.trim();
    if (!text) return;
    onPersist([...notes, {
      text,
      author: userName,
      at: new Date().toISOString(),
      type: noteType,
      followUpAt: toFollowUpISO(followUpDate, followUpTime),
    }]);
    setAddDraft("");
    setFollowUpDate("");
    setFollowUpTime("");
  };
  const saveEdit = () => {
    if (editIndex === null) return;
    const text = editDraft.trim();
    if (text) onPersist(notes.map((n, i) => (i === editIndex ? { ...n, text } : n)));
    setEditIndex(null);
    setEditDraft("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setAddDraft(""); setEditIndex(null); onClose(); } }}>
      <DialogContent className="flex max-h-[85vh] w-[calc(100vw_-_1.5rem)] max-w-xl flex-col overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-8 text-lg font-bold tracking-tight">
            {statusLabelMap[status] ?? "Notes"} · Activities
          </DialogTitle>
        </DialogHeader>

        {/* Activity timeline (glowing connector between notes) */}
        <div className="space-y-0">
          {notes.length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">
              No activity yet. Log your first note below.
            </p>
          )}
          {(showAll ? ordered : ordered.slice(0, 2)).map(({ n, index }, i, arr) => (
            <div key={index} className="relative flex gap-3 pb-3 last:pb-1">
              {i < arr.length - 1 && (
                <span className="timeline-line absolute left-[13px] top-7 bottom-0 w-[2px] rounded-full" aria-hidden />
              )}
              <span className="relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-background text-emerald-600 shadow-sm dark:border-emerald-900 dark:text-emerald-400">
                <NoteTypeIcon type={n.type} />
              </span>
              <div className="min-w-0 flex-1 rounded-md border border-border bg-muted/30 px-2.5 py-1.5">
                {editIndex === index ? (
                  <div className="space-y-2">
                    <textarea
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      rows={2}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={saveEdit}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => { setEditIndex(null); setEditDraft(""); }}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="whitespace-pre-wrap break-words text-sm">{n.text}</p>
                    {n.followUpAt && (
                      <p className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        <Clock className="h-2.5 w-2.5 shrink-0" strokeWidth={2.5} />
                        Call back {formatFollowUp(n.followUpAt)}
                      </p>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                        {n.author || "—"}{n.at ? ` · ${new Date(n.at).toLocaleString()}` : ""}
                      </span>
                      <button
                        onClick={() => { setEditIndex(index); setEditDraft(n.text); }}
                        className="shrink-0 text-[10px] font-semibold text-primary hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {notes.length > 2 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="mx-auto block py-0.5 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            {showAll ? "Show less" : `View all ${notes.length} Activities`}
          </button>
        )}

        {/* Add-note form */}
        <div className="space-y-3 rounded-md border border-border bg-card p-3">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Activity type</p>
            <div className="grid grid-cols-3 gap-2">
              {noteTypes.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setNoteType(value)}
                  className={cn(
                    "flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors",
                    noteType === value
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                      : "border-border text-muted-foreground hover:bg-accent"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Note</p>
            <textarea
              value={addDraft}
              onChange={(e) => setAddDraft(e.target.value)}
              placeholder="Write what happened…"
              rows={2}
              className="w-full rounded-md border border-border bg-background px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="flex items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Call back</p>
            <FollowUpPicker
              date={followUpDate}
              time={followUpTime}
              onDateChange={setFollowUpDate}
              onTimeChange={setFollowUpTime}
            />
          </div>
          <Button
            onClick={addNote}
            disabled={!addDraft.trim()}
            size="sm"
            className="w-full font-semibold text-white shadow-sm hover:opacity-90"
            style={{ backgroundColor: "#10B981" }}
          >
            Add note
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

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
  // Guards the Excel button while SheetJS is being fetched on first use.
  const [exporting, setExporting] = useState(false);
  const [followUp, setFollowUp] = useState<Record<string, { status: string; notes: NoteEntry[] }>>({});
  const [modal, setModal] = useState<{ contact: UnifiedContact; status: string } | null>(null);
  const [contacts, setContacts] = useState<UnifiedContact[]>([]);
  const { scoreFor: lookupScore } = useLeadScores();
  const scoreFor = useCallback(
    (c: UnifiedContact) => lookupScore(c.handle, c.channel),
    [lookupScore]
  );
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string>>({}); // contactId -> employeeId
  const [assignedNames, setAssignedNames] = useState<Record<string, string>>({}); // contactId -> employeeName

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  const userName = localStorage.getItem("userName") ?? "";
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
    const toContact = (channel: Channel, id: string, name: string, handle: string, ts: string): UnifiedContact => ({
      id: `${channel}-${id}`,
      name: name || handle,
      handle,
      avatarColor: pickColor(id),
      channel,
      status: "open",
      tags: [],
      lastMessageAt: ts,
    });

    Promise.allSettled([
      fetch(`${API}/conversations`).then((r) => r.json()),
      fetch(`${API}/fb/conversations`).then((r) => r.json()),
      fetch(`${API}/wp/conversations`).then((r) => r.json()),
    ]).then(([emailRes, fbRes, wpRes]) => {
      const all: UnifiedContact[] = [];

      if (emailRes.status === "fulfilled" && Array.isArray(emailRes.value))
        emailRes.value.forEach((c: { email: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("email", c.email, c.name, c.email, c.lastTimestamp))
        );

      if (fbRes.status === "fulfilled" && Array.isArray(fbRes.value))
        fbRes.value.forEach((c: { senderId: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("facebook", c.senderId, c.name, c.senderId, c.lastTimestamp))
        );

      if (wpRes.status === "fulfilled" && Array.isArray(wpRes.value))
        wpRes.value.forEach((c: { number: string; name: string; lastTimestamp: string; userCount?: number }) =>
          all.push(toContact("whatsapp", c.number, c.name, c.number, c.lastTimestamp))
        );

      setContacts(all);
    }).catch(() => toast.error("Failed to load contacts"));
  }, []);

  // Load saved follow-up status + notes (shared across the team, tenant-scoped).
  useEffect(() => {
    fetch(`${API}/contact-status`)
      .then((r) => r.json())
      .then((rows: { channel: string; contactId: string; status?: string; note?: string; notes?: NoteEntry[] }[]) => {
        if (!Array.isArray(rows)) return;
        const map: Record<string, { status: string; notes: NoteEntry[] }> = {};
        rows.forEach((s) => {
          const notes: NoteEntry[] = Array.isArray(s.notes)
            ? s.notes.map((n) => ({ text: n.text || "", author: n.author || "", at: n.at || "", type: n.type, followUpAt: n.followUpAt }))
            : (s.note ? [{ text: s.note, author: "", at: "" }] : []);
          map[`${s.channel}-${s.contactId}`] = { status: s.status || "not_contacted", notes };
        });
        setFollowUp(map);
      })
      .catch(() => {});
  }, []);

  // Save just the status (notes untouched).
  const saveStatus = async (l: UnifiedContact, status: string) => {
    setFollowUp((prev) => ({ ...prev, [l.id]: { status, notes: prev[l.id]?.notes ?? [] } }));
    try {
      const res = await fetch(`${API}/contact-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: l.channel, contactId: l.handle, contactName: l.name, status, contactedBy: userName }),
      });
      if (!res.ok) throw new Error();
    } catch {
      toast.error("Couldn't update status");
    }
  };

  // Changing the dropdown: save the status, and for an active status open the notes popup.
  const onSelectStatus = (l: UnifiedContact, status: string) => {
    saveStatus(l, status);
    if (status !== "not_contacted") setModal({ contact: l, status });
  };

  // Save the full notes array (used by the popup add/edit).
  const persistNotes = async (l: UnifiedContact, notes: NoteEntry[], status: string) => {
    setFollowUp((prev) => ({ ...prev, [l.id]: { status, notes } }));
    try {
      const res = await fetch(`${API}/contact-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: l.channel, contactId: l.handle, contactName: l.name, status, notes, contactedBy: userName }),
      });
      if (!res.ok) throw new Error();
    } catch {
      toast.error("Couldn't save note");
    }
  };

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
    // Filter on the scored temperature. Unscored contacts drop out of a
    // specific band rather than being lumped into Cold.
    if (leadFilter !== "all")
      list = list.filter((l) => scoreFor(l)?.temperature === LEAD_FILTER_TEMPERATURE[leadFilter]);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.handle.toLowerCase().includes(q) ||
          (LEAD_LABEL[scoreFor(l)?.temperature ?? ""] ?? "").toLowerCase().includes(q)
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
    // scoreFor must be a dependency: without it the list would not re-filter
    // when lead scores finish loading after the contacts.
  }, [contacts, query, active, isAdmin, assignments, userId, dateFilter, leadFilter, scoreFor]);

  const EXPORT_HEADERS = [
    "Name", "Handle", "Channel", "Status", "Lead", "Score",
    "Intent level", "Next best action", "Assigned", "Last activity",
  ];

  // Whatever the filters currently show, in the order they are shown. Score is
  // left as a number so Excel can sort and total it; the CSV writer stringifies
  // everything on its way out anyway.
  const exportRows = () =>
    filtered.map((l) => {
      const s = scoreFor(l);
      return [
        l.name, l.handle, l.channel, l.status,
        s ? LEAD_LABEL[s.temperature] ?? s.temperature : "",
        s ? s.lead_score : "",
        s?.intent_level ?? "",
        s?.next_best_action ?? "",
        assignedNames[l.id] ?? "", l.lastMessageAt,
      ];
    });

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  };

  const exportCSV = () => {
    const rows = [EXPORT_HEADERS, ...exportRows()];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    download(new Blob([csv], { type: "text/csv" }), `flintbox-contacts-${Date.now()}.csv`);
    toast.success("Contacts exported");
  };

  // SheetJS is ~400KB, so it is pulled in only when someone actually exports —
  // it never lands in the main bundle.
  const exportExcel = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.aoa_to_sheet([EXPORT_HEADERS, ...exportRows()]);
      // Without explicit widths every column opens collapsed to ~8 characters.
      sheet["!cols"] = [
        { wch: 24 }, { wch: 22 }, { wch: 12 }, { wch: 12 }, { wch: 10 },
        { wch: 8 }, { wch: 14 }, { wch: 34 }, { wch: 18 }, { wch: 22 },
      ];
      sheet["!autofilter"] = { ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 }, e: { r: filtered.length, c: EXPORT_HEADERS.length - 1 },
      }) };
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, "Contacts");
      const buf = XLSX.write(book, { bookType: "xlsx", type: "array" });
      download(
        new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `flintbox-contacts-${Date.now()}.xlsx`,
      );
      toast.success(`Exported ${filtered.length} contact${filtered.length === 1 ? "" : "s"} to Excel`);
    } catch {
      toast.error("Could not build the Excel file");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 px-4 pb-8 pt-4 md:px-8">
      {/* The title sits in the top bar; the controls stay on the page. */}
      <PageHeading
        title="Contacts"
        subtitle={isAdmin ? "All leads across every channel." : "Your assigned leads."}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={leadFilter}
            onChange={(e) => setLeadFilter(e.target.value as LeadFilter)}
            aria-label="Filter contacts by lead temperature"
            className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          >
            {leadFilterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            aria-label="Filter contacts by date"
            className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto"
          >
            {dateFilterOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <Button onClick={exportCSV} variant="outline" className="h-9 w-full gap-1.5 rounded-md border-border px-3 text-[13px] hover:bg-neutral-100 sm:w-auto">
            <FileDownIcon className="!h-[15px] !w-[15px]" /> Export CSV
          </Button>
          <Button
            onClick={exportExcel}
            disabled={exporting}
            variant="outline"
            className="h-9 w-full gap-1.5 rounded-md border-border px-3 text-[13px] hover:bg-neutral-100 sm:w-auto"
          >
            <FileSpreadsheet className="!h-[15px] !w-[15px]" />
            {exporting ? "Exporting…" : "Export Excel"}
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
            className="flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-500"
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

      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-elegant">
        {/* Mobile */}
        <ul className="divide-y divide-border md:hidden">
          {filtered.map((l) => {
            const fu = followUp[l.id] ?? { status: "not_contacted", notes: [] };
            return (
              <li key={l.id} className="flex flex-col gap-2.5 p-4">
                <div className="flex items-center gap-3">
                  <Avatar name={l.name} color={l.avatarColor} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{l.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{l.handle}</p>
                    <span className="mt-1 block"><LeadBadge score={scoreFor(l)} /></span>
                  </div>
                  <button
                    onClick={() => openConversation(l)}
                    title="Open conversation"
                    aria-label="Open conversation"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <ChannelIcon channel={l.channel} className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  <select
                    value={fu.status}
                    onChange={(e) => onSelectStatus(l, e.target.value)}
                    className={cn("w-full min-w-0 rounded-md border border-border bg-background px-2 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring", statusTextClass(fu.status))}
                  >
                    {followUpOptions.map((o) => (
                      <option key={o.value} value={o.value} className="text-foreground">{o.label}</option>
                    ))}
                  </select>
                  {fu.status !== "not_contacted" && (
                    <button
                      type="button"
                      onClick={() => setModal({ contact: l, status: fu.status })}
                      className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
                    >
                      <MessageSquare className="h-3 w-3" />
                      {fu.notes.length > 0 ? `${fu.notes.length} note${fu.notes.length > 1 ? "s" : ""}` : "Add note"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {/* Desktop */}
        <table className="hidden w-full table-fixed text-sm md:table">
          <colgroup>
            <col className="w-[21%]" />
            <col className="w-[17%]" />
            <col className="w-[12%]" />
            <col className="w-[16%]" />
            <col className="w-[16%]" />
            <col className="w-[18%]" />
          </colgroup>
          <thead className="border-b border-border bg-secondary/50 text-xs uppercase tracking-wider text-foreground/80">
            <tr>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Name</th>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Follow up</th>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Status</th>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Lead score</th>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Assigned</th>
              <th className="truncate px-2 py-3 text-left font-semibold lg:px-3">Last activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((l) => {
              const fu = followUp[l.id] ?? { status: "not_contacted", notes: [] };
              return (
                <tr key={l.id} className="align-top transition-colors hover:bg-accent/30">
                  <td className="px-2 py-3 lg:px-3">
                    <div className="flex items-center gap-2 lg:gap-3">
                      <Avatar name={l.name} color={l.avatarColor} size={36} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold" title={l.name}>{l.name}</p>
                        <p className="truncate text-xs text-muted-foreground" title={l.handle}>{l.handle}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex w-full min-w-0 items-center gap-1.5">
                      {/* A native select ignores height styling, so the arrow is
                          drawn here and the box sized freely. Text size is unchanged. */}
                      <span className="relative inline-flex max-w-full items-center">
                        <select
                          value={fu.status}
                          onChange={(e) => onSelectStatus(l, e.target.value)}
                          className={cn(
                            "h-7 w-full min-w-[124px] appearance-none rounded-md border border-border bg-background pl-1.5 pr-[22px] text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring",
                            statusTextClass(fu.status)
                          )}
                        >
                          {followUpOptions.map((o) => (
                            <option key={o.value} value={o.value} className="text-foreground">{o.label}</option>
                          ))}
                        </select>
                        <ChevronDown
                          className={cn(
                            "pointer-events-none absolute h-[11.7px] w-[11.7px] opacity-70",
                            // The longer labels sit closer to the arrow, so it is
                            // nudged left for everything except "Not contacted".
                            fu.status === "not_contacted" ? "right-1.5" : "right-[9px]"
                          )}
                        />
                      </span>
                      {fu.status !== "not_contacted" && (() => {
                        // Icon only, beside the status — the count lives in the tooltip.
                        const label = fu.notes.length > 0
                          ? `${fu.notes.length} note${fu.notes.length > 1 ? "s" : ""}`
                          : "Add note";
                        return (
                          <button
                            type="button"
                            onClick={() => setModal({ contact: l, status: fu.status })}
                            title={label}
                            aria-label={label}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
                          >
                            <NotebookIcon className="h-[15px] w-[15px]" />
                          </button>
                        );
                      })()}
                    </div>
                  </td>
                  <td className="px-2 py-3 lg:px-3">
                    <Badge variant="secondary" className="capitalize">{l.status}</Badge>
                  </td>
                  <td className="px-2 py-3 lg:px-3">
                    <div className="flex flex-wrap gap-1">
                      <LeadBadge score={scoreFor(l)} />
                    </div>
                  </td>
                  <td className="px-2 py-3 text-xs lg:px-3">
                    {isAdmin ? (
                      <span className="relative inline-flex max-w-full items-center">
                        {/* Same treatment as the status box: the arrow is drawn
                            here so the control can be shorter than a native select. */}
                        <select
                          value={assignments[l.id] ?? ""}
                          onChange={(e) => handleAssign(l.id, l.channel, e.target.value)}
                          className="h-7 w-full min-w-[112px] appearance-none rounded-md border border-border bg-background pl-1.5 pr-[22px] text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                          <option value="">Unassigned</option>
                          {employees.map((emp) => (
                            <option key={emp._id} value={emp._id}>{emp.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-[9px] h-[11.7px] w-[11.7px] opacity-70" />
                      </span>
                    ) : (
                      <span className="block truncate" title={assignedNames[l.id] ?? ""}>{assignedNames[l.id] ?? <span className="text-muted-foreground">—</span>}</span>
                    )}
                  </td>
                  <td className="px-2 py-3 text-xs text-muted-foreground lg:px-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap">{formatRelative(l.lastMessageAt)}</span>
                      <button
                        onClick={() => openConversation(l)}
                        title="Open conversation"
                        aria-label="Open conversation"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <ChannelIcon channel={l.channel} className="h-4 w-4" />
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

      {modal && (
        <NotesDialog
          open={!!modal}
          status={modal.status}
          notes={followUp[modal.contact.id]?.notes ?? []}
          userName={userName}
          onClose={() => setModal(null)}
          onPersist={(notes) => persistNotes(modal.contact, notes, modal.status)}
        />
      )}
      </div>
    </div>
  );
}
