import { useEffect, useMemo, useState } from "react";
import { Phone, Mail, MessageSquare, MessageCircleMore, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { FollowUpPicker } from "@/components/FollowUpPicker";
import { toFollowUpISO, formatFollowUp } from "@/lib/time";
import { toast } from "sonner";

const API = "/api-backend";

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

export interface NoteEntry { text: string; author: string; at: string; type?: string; followUpAt?: string; }

const noteTypes = [
  { value: "call",    label: "Call",    Icon: Phone },
  { value: "message", label: "Message", Icon: MessageSquare },
  { value: "email",   label: "Email",   Icon: Mail },
];
const NoteTypeIcon = ({ type }: { type?: string }) => {
  const Icon = type === "call" ? Phone : type === "email" ? Mail : MessageSquare;
  return <Icon className="h-3.5 w-3.5" />;
};

function NotesDialog({
  open, status, notes, userName, showStatus = false, onStatusChange, onClose, onPersist,
}: {
  open: boolean;
  status: string;
  notes: NoteEntry[];
  userName: string;
  showStatus?: boolean;
  onStatusChange?: (status: string) => void;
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

        {showStatus && (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Follow-up status</p>
            <select
              value={status}
              onChange={(e) => onStatusChange?.(e.target.value)}
              className={cn(
                "h-10 w-full rounded-md border border-border bg-background px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring",
                statusTextClass(status)
              )}
            >
              {followUpOptions.map((o) => (
                <option key={o.value} value={o.value} className="text-foreground">{o.label}</option>
              ))}
            </select>
          </div>
        )}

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

/**
 * Compact follow-up control (status dropdown + notes) for a single contact.
 * Reads/writes the shared, tenant-scoped `/contact-status` store, so it stays
 * in sync with the Contacts page.
 */
export function ContactFollowUp({ channel, contactId, contactName = "" }: {
  channel: string;
  contactId: string;
  /** Stored alongside the status so call-back reminders can name the person. */
  contactName?: string;
}) {
  const userName = localStorage.getItem("userName") ?? "Admin";
  const [status, setStatus] = useState("not_contacted");
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [open, setOpen] = useState(false);

  // Load saved status + notes for this contact.
  useEffect(() => {
    if (!contactId) return;
    fetch(`${API}/contact-status`)
      .then((r) => r.json())
      .then((rows: { channel: string; contactId: string; status?: string; note?: string; notes?: NoteEntry[] }[]) => {
        if (!Array.isArray(rows)) return;
        const row = rows.find((s) => s.channel === channel && String(s.contactId) === String(contactId));
        if (row) {
          const ns: NoteEntry[] = Array.isArray(row.notes)
            ? row.notes.map((n) => ({ text: n.text || "", author: n.author || "", at: n.at || "", type: n.type, followUpAt: n.followUpAt }))
            : (row.note ? [{ text: row.note, author: "", at: "" }] : []);
          setStatus(row.status || "not_contacted");
          setNotes(ns);
        } else {
          setStatus("not_contacted");
          setNotes([]);
        }
      })
      .catch(() => {});
  }, [channel, contactId]);

  const saveStatus = async (s: string) => {
    setStatus(s);
    try {
      const res = await fetch(`${API}/contact-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, contactId, contactName, status: s, contactedBy: userName }),
      });
      if (!res.ok) throw new Error();
    } catch {
      toast.error("Couldn't update status");
    }
  };

  const persistNotes = async (ns: NoteEntry[]) => {
    setNotes(ns);
    try {
      const res = await fetch(`${API}/contact-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, contactId, contactName, status, notes: ns, contactedBy: userName }),
      });
      if (!res.ok) throw new Error();
    } catch {
      toast.error("Couldn't save note");
    }
  };

  return (
    <div className="flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Notes & status"
        title="Notes & status"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-400"
      >
        <MessageCircleMore className="h-4 w-4" />
        {notes.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-background bg-emerald-500 px-[3px] text-[8px] font-semibold leading-none text-white">
            {notes.length}
          </span>
        )}
      </button>
      <NotesDialog
        open={open}
        status={status}
        notes={notes}
        userName={userName}
        showStatus
        onStatusChange={saveStatus}
        onClose={() => setOpen(false)}
        onPersist={persistNotes}
      />
    </div>
  );
}
