import { useCallback, useEffect, useMemo, useState } from "react";
import { Bell, Phone, CalendarCheck, LayoutTemplate, Stethoscope, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  isReminderDue, isVisitDue, formatClock, REMINDER_LEAD_MS, VISIT_REMINDER_HOUR,
} from "@/lib/time";
import { tenantConfig } from "@/lib/tenant";
import { STATUS_LABEL, TemplateStatus } from "@/lib/templates";

const API = "/api-backend";
const POLL_MS = 60_000;   // fallback refetch; the socket normally gets there first
const TICK_MS = 20_000;   // how often "is this due yet?" is re-evaluated

interface CallBack {
  channel: string;
  contactId: string;
  contactName: string;
  followUpAt: string;
  text: string;
}

// A decision the FlintBox team made on one of this client's templates.
interface TemplateReview {
  _id: string;
  name: string;
  status: TemplateStatus;
  review_note: string;
  reviewed_at: string;
}

// How long a review stays in the bell — the same week the server looks back.
const REVIEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface SiteVisit {
  _id: string;
  name: string;
  phone: string;
  project?: string;
  visit_date: string;
  visit_time?: string;
  status?: string;
}

// Dismissed notifications, per browser. Stored with the moment each one would
// have expired anyway, so the list prunes itself instead of growing forever.
const DISMISS_KEY = "flintbox:dismissedNotifications";

const endOfDayMs = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();

function loadDismissed(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(DISMISS_KEY) ?? "{}");
    const now = Date.now();
    const live: Record<string, number> = {};
    for (const [id, until] of Object.entries(raw)) {
      if (typeof until === "number" && until > now) live[id] = until;
    }
    return live;
  } catch {
    return {};
  }
}

// Each inbox opens a conversation from its own query param. Instagram has no
// inbox route, so those land on Contacts.
const inboxTarget: Record<string, { path: string; param: string }> = {
  whatsapp: { path: "/inbox/whatsapp", param: "number" },
  facebook: { path: "/inbox/facebook", param: "senderId" },
  email:    { path: "/inbox/email",    param: "email" },
};

// Sits beside the row rather than inside it — a button cannot be nested in a
// button. Always visible on touch, where there is no hover.
function DismissButton({ onDismiss }: { onDismiss: () => void }) {
  return (
    <button
      onClick={onDismiss}
      aria-label="Remove this notification"
      title="Remove"
      className="absolute right-1.5 top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground opacity-60 transition-all hover:bg-muted hover:text-foreground focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
    >
      <X className="h-3 w-3" />
    </button>
  );
}

/**
 * Header notifications. Two kinds, both self-expiring at the end of their day:
 *   • Call backs  — from 2 hours before the time set on a note.
 *   • Site visits — from 9am on the day of the visit.
 */
export function NotificationBell() {
  const navigate = useNavigate();
  const [callBacks, setCallBacks] = useState<CallBack[]>([]);
  const [visits, setVisits] = useState<SiteVisit[]>([]);
  const [reviews, setReviews] = useState<TemplateReview[]>([]);
  const [open, setOpen] = useState(false);
  // Re-evaluates what is due without refetching, so an item appears the minute
  // its window opens.
  const [now, setNow] = useState(() => new Date());
  const [dismissed, setDismissed] = useState<Record<string, number>>(loadDismissed);
  // A booking is a site visit for the property tenants and an appointment for
  // the clinic. Same record, same reminder window — only the wording differs.
  const tenant = tenantConfig();

  const fetchAll = useCallback(async () => {
    const [cb, sv, tpl] = await Promise.allSettled([
      fetch(`${API}/contact-status/reminders`).then((r) => r.json()),
      fetch(`${API}/api/schedule/reminders`).then((r) => r.json()),
      fetch(`${API}/templates/reviews`).then((r) => r.json()),
    ]);
    // One source failing must not blank the others.
    if (cb.status === "fulfilled" && Array.isArray(cb.value)) setCallBacks(cb.value);
    if (sv.status === "fulfilled" && Array.isArray(sv.value)) setVisits(sv.value);
    if (tpl.status === "fulfilled" && Array.isArray(tpl.value)) setReviews(tpl.value);
  }, []);

  useEffect(() => {
    fetchAll();

    // Live push: a new booking or a note with a call-back time arrives without
    // waiting for the poll below.
    const socket = io();
    const tenantId = localStorage.getItem("tenantId");
    if (tenantId) socket.emit("join", `tenant:${tenantId}`);
    socket.on("schedule_booked", fetchAll);
    socket.on("contact_status_updated", fetchAll);
    // The FlintBox team moved one of this client's templates through review.
    socket.on("template_reviewed", fetchAll);

    // Safety net for a dropped socket, and the clock that moves an item into
    // its window (2 hours before a call, 9am for a visit) with no new data.
    const poll = setInterval(fetchAll, POLL_MS);
    const tick = setInterval(() => setNow(new Date()), TICK_MS);

    // Coming back to the tab should show the current state immediately.
    const onFocus = () => { setNow(new Date()); fetchAll(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      socket.disconnect();
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [fetchAll]);

  // The server sends wide windows; the exact call is made here, in the viewer's
  // timezone, then both kinds are merged into one list.
  const items = useMemo(() => {
    const due = [
      ...callBacks
        .filter((c) => isReminderDue(c.followUpAt, now))
        .map((c) => {
          const at = new Date(c.followUpAt);
          return {
            kind: "callback" as const,
            id: `cb:${c.channel}:${c.contactId}:${c.followUpAt}`,
            at,
            // A call back starts showing 2 hours before the call.
            since: at.getTime() - REMINDER_LEAD_MS,
            expiresAt: endOfDayMs(at),
            data: c,
          };
        }),
      ...visits
        // A visit already marked completed has been dealt with — stop nagging.
        .filter((v) => v.status !== "Completed" && isVisitDue(v.visit_date, now))
        .map((v) => {
          const at = new Date(`${v.visit_date}T00:00`);
          return {
            kind: "visit" as const,
            id: `sv:${v._id}`,
            at,
            // A site visit starts showing at 9am on the day.
            since: new Date(`${v.visit_date}T${String(VISIT_REMINDER_HOUR).padStart(2, "0")}:00`).getTime(),
            expiresAt: endOfDayMs(at),
            data: v,
          };
        }),
      // A review is an event, not something that falls due — it shows from the
      // moment the decision was made and ages out after a week.
      ...reviews
        .filter((t) => t.reviewed_at)
        .map((t) => {
          const at = new Date(t.reviewed_at);
          return {
            kind: "template" as const,
            // The time is part of the id, so a later decision on the same
            // template is a new notification rather than one already dismissed.
            id: `tpl:${t._id}:${t.reviewed_at}`,
            at,
            since: at.getTime(),
            expiresAt: at.getTime() + REVIEW_WINDOW_MS,
            data: t,
          };
        }),
    ];
    // Newest first: whichever notification started showing most recently is on
    // top, tie-broken by the later appointment.
    return due
      .filter((i) => !dismissed[i.id])
      .sort((a, b) => b.since - a.since || b.at.getTime() - a.at.getTime());
  }, [callBacks, visits, reviews, now, dismissed]);

  const dismiss = (id: string, expiresAt: number) => {
    setDismissed((prev) => {
      const next = { ...prev, [id]: expiresAt };
      try { localStorage.setItem(DISMISS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };

  const openCallBack = (c: CallBack) => {
    setOpen(false);
    const target = inboxTarget[c.channel];
    navigate(target
      ? `${target.path}?${target.param}=${encodeURIComponent(c.contactId)}`
      : "/contacts");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label={
          items.length ? `Notifications — ${items.length} due` : "Notifications"
        }>
          {/* important: Button's base style forces [&_svg]:size-4, which is 32px
              on this spacing scale and would otherwise win. */}
          <Bell className="!h-[27px] !w-[27px]" />
          {/* Same size, weight and border as the notes badge on the chat
              header, so the two read as one system. */}
          {items.length > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-background bg-emerald-500 px-[3px] text-[8px] font-semibold leading-none text-white">
              {items.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          <button
            onClick={() => setOpen(false)}
            className="text-muted-foreground transition-colors hover:text-foreground"
            aria-label="Close"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            Nothing due today.
          </p>
        ) : (
          <ul className="max-h-80 overflow-y-auto">
            {items.map((item) =>
              item.kind === "callback" ? (
                <li key={item.id} className="group relative border-b border-border/50 last:border-0">
                  <DismissButton onDismiss={() => dismiss(item.id, item.expiresAt)} />
                  <button
                    onClick={() => openCallBack(item.data)}
                    className="flex w-full gap-2.5 py-2.5 pl-3 pr-9 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                      <Phone className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">
                        Call at <span className="font-semibold">{formatClock(item.data.followUpAt)}</span>
                        {item.at <= now && (
                          <span className="ml-1 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">due</span>
                        )}
                      </span>
                      <span className="block truncate text-xs font-medium">
                        {item.data.contactName || item.data.contactId}
                      </span>
                      {item.data.contactName && (
                        <span className="block truncate text-[11px] text-muted-foreground">{item.data.contactId}</span>
                      )}
                      {item.data.text && (
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{item.data.text}</span>
                      )}
                    </span>
                  </button>
                </li>
              ) : item.kind === "template" ? (
                <li key={item.id} className="group relative border-b border-border/50 last:border-0">
                  <DismissButton onDismiss={() => dismiss(item.id, item.expiresAt)} />
                  <button
                    onClick={() => { setOpen(false); navigate("/templates"); }}
                    className="flex w-full gap-2.5 py-2.5 pl-3 pr-9 text-left transition-colors hover:bg-muted/50"
                  >
                    <span
                      className={
                        "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full " +
                        (item.data.status === "APPROVED"
                          ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                          : item.data.status === "REJECTED"
                          ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                          : "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400")
                      }
                    >
                      <LayoutTemplate className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">
                        Template{" "}
                        <span className="font-semibold">{STATUS_LABEL[item.data.status].toLowerCase()}</span>
                      </span>
                      <span className="block truncate font-mono text-xs font-medium">{item.data.name}</span>
                      {item.data.review_note && (
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {item.data.review_note}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ) : (
                <li key={item.id} className="group relative border-b border-border/50 last:border-0">
                  <DismissButton onDismiss={() => dismiss(item.id, item.expiresAt)} />
                  <button
                    onClick={() => { setOpen(false); navigate("/schedule-leads"); }}
                    className="flex w-full gap-2.5 py-2.5 pl-3 pr-9 text-left transition-colors hover:bg-muted/50"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400">
                      {tenant.medical
                        ? <Stethoscope className="h-3.5 w-3.5" />
                        : <CalendarCheck className="h-3.5 w-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">
                        {tenant.medical ? "Appointment today" : "Site visit today"}
                        {item.data.visit_time && <> at <span className="font-semibold">{item.data.visit_time}</span></>}
                      </span>
                      <span className="block truncate text-xs font-medium">{item.data.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {item.data.phone}{item.data.project ? ` · ${item.data.project}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              )
            )}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default NotificationBell;
