import { useMemo, useState, useEffect, useCallback } from "react";
import { Search, Download, Phone, Mail, MessageSquare, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Avatar } from "@/components/Avatar";
import { ChannelIcon } from "@/components/ChannelIcon";
import { FollowUpPicker } from "@/components/FollowUpPicker";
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

type LeadFilter = "all" | "hot" | "warm" | "cold";
const leadFilterOptions: { value: LeadFilter; label: string }[] = [
  { value: "all",  label: "All leads" },
  { value: "hot",  label: "Hot leads" },
  { value: "warm", label: "Warm leads" },
  { value: "cold", label: "Cold leads" },
];
// Filter values map to the three-label CRM view; Priority Hot folds into Hot.
const LEAD_FILTER_LABEL: Record<Exclude<LeadFilter, "all">, string> = {
  hot: "HOT", warm: "WARM", cold: "COLD",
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

// Lead temperature comes from the scoring engine (backend config/leadScoring.js),
// which reads what the customer actually asked for. It replaced a rule that
// counted messages — nine "hi"s used to make someone a Hot lead, which is the
// exact failure the scoring scheme exists to prevent.
export interface LeadScore {
  channel: string;
  contactId: string;
  lead_score: number;
  temperature: "COLD" | "WARM" | "HOT" | "PRIORITY_HOT" | "CLOSED";
  crm_label: "COLD" | "WARM" | "HOT" | "CLOSED";
  intent_level: string;
  visit_status: string;
  human_handoff: boolean;
  next_best_action: string;
}

// Stored numbers carry stray formatting, so match on digits alone.
const digitsOf = (v?: string | null) => String(v ?? "").replace(/\D/g, "");

const LEAD_LABEL: Record<string, string> = {
  PRIORITY_HOT: "Priority hot", HOT: "Hot lead", WARM: "Warm lead", COLD: "Cold lead", CLOSED: "Closed",
};
const leadBadgeClass = (t: string) =>
  t === "PRIORITY_HOT" ? "border-red-300 bg-red-100 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
  : t === "HOT"    ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
  : t === "WARM"   ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
  : t === "COLD"   ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400"
  : t === "CLOSED" ? "border-border bg-muted text-muted-foreground"
  : "";

// Badge + score, or a quiet dash when this contact has not been scored yet.
function LeadBadge({ score }: { score?: LeadScore }) {
  if (!score) return <span className="text-xs text-muted-foreground">—</span>;
  const label = LEAD_LABEL[score.temperature] ?? score.temperature;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", leadBadgeClass(score.temperature))}
        title={`${score.lead_score}/100 · ${score.intent_level.replace(/^L\d_/, "").replace(/_/g, " ").toLowerCase()} · ${score.next_best_action}`}
      >
        {label}
      </span>
      <span className="text-[11px] tabular-nums text-muted-foreground">{score.lead_score}</span>
      {score.human_handoff && (
        <span className="rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" title="Customer asked for a call or a salesperson">
          CALL
        </span>
      )}
    </span>
  );
}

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
  const [followUp, setFollowUp] = useState<Record<string, { status: string; notes: NoteEntry[] }>>({});
  const [modal, setModal] = useState<{ contact: UnifiedContact; status: string } | null>(null);
  const [contacts, setContacts] = useState<UnifiedContact[]>([]);
  // Scores keyed by `${channel}:${digits}` — the contactId stored by the
  // scoring engine can carry formatting the conversation list doesn't.
  const [leadScores, setLeadScores] = useState<Record<string, LeadScore>>({});
  const scoreFor = useCallback(
    (c: UnifiedContact) => leadScores[`${c.channel}:${digitsOf(c.handle) || c.handle.toLowerCase()}`],
    [leadScores]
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

    // Lead scores load separately: a scoring outage must leave Contacts usable,
    // just without badges.
    fetch(`${API}/lead-scores`)
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: LeadScore[]) => {
        if (!Array.isArray(rows)) return;
        const map: Record<string, LeadScore> = {};
        for (const row of rows) {
          const key = digitsOf(row.contactId) || String(row.contactId).toLowerCase();
          map[`${row.channel}:${key}`] = row;
        }
        setLeadScores(map);
      })
      .catch(() => {});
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
      list = list.filter((l) => scoreFor(l)?.crm_label === LEAD_FILTER_LABEL[leadFilter]);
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

  const exportCSV = () => {
    const rows = [
      ["Name", "Handle", "Channel", "Status", "Lead", "Score", "Intent level", "Next best action", "Assigned", "Last activity"],
      ...filtered.map((l) => {
        const s = scoreFor(l);
        return [
          l.name, l.handle, l.channel, l.status,
          s ? LEAD_LABEL[s.temperature] ?? s.temperature : "",
          s ? String(s.lead_score) : "",
          s?.intent_level ?? "",
          s?.next_best_action ?? "",
          assignedNames[l.id] ?? "", l.lastMessageAt,
        ];
      }),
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
                    className={cn("rounded-md border border-border bg-background px-2 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring", statusTextClass(fu.status))}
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
        <table className="hidden w-full min-w-[720px] text-sm md:table">
          <thead className="border-b border-border bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-3 py-3 text-left font-semibold">Name</th>
              <th className="px-3 py-3 text-left font-semibold">Follow up</th>
              <th className="px-3 py-3 text-left font-semibold">Status</th>
              <th className="px-3 py-3 text-left font-semibold">Lead score</th>
              <th className="px-3 py-3 text-left font-semibold">Assigned</th>
              <th className="px-3 py-3 text-left font-semibold">Last activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((l) => {
              const fu = followUp[l.id] ?? { status: "not_contacted", notes: [] };
              return (
                <tr key={l.id} className="align-top transition-colors hover:bg-accent/30">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={l.name} color={l.avatarColor} size={36} />
                      <div>
                        <p className="font-semibold">{l.name}</p>
                        <p className="text-xs text-muted-foreground">{l.handle}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex w-36 flex-col gap-1.5">
                      <select
                        value={fu.status}
                        onChange={(e) => onSelectStatus(l, e.target.value)}
                        className={cn("rounded-md border border-border bg-background px-2 py-1.5 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring", statusTextClass(fu.status))}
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
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="secondary" className="capitalize">{l.status}</Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      <LeadBadge score={scoreFor(l)} />
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs">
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
                  <td className="px-3 py-3 text-xs text-muted-foreground">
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
