// A <input type="date"> and <input type="time"> give local wall-clock strings;
// combine them into an ISO instant. A time with no date is ignored — a call-back
// reminder needs a day. Missing time defaults to 9am so it never lands at
// midnight.
export function toFollowUpISO(date: string, time: string): string | undefined {
  if (!date) return undefined;
  const d = new Date(`${date}T${time || "09:00"}`);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function formatFollowUp(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// A call-back reminder is live from 2 hours before the call until the end of
// that calendar day, in the viewer's own timezone — so it appears with warning
// and is gone the next morning.
export const REMINDER_LEAD_MS = 2 * 60 * 60 * 1000;

export function isReminderDue(followUpAt: string, now: Date = new Date()): boolean {
  const at = new Date(followUpAt);
  if (isNaN(at.getTime())) return false;
  const endOfDay = new Date(at.getFullYear(), at.getMonth(), at.getDate(), 23, 59, 59, 999);
  return now.getTime() >= at.getTime() - REMINDER_LEAD_MS && now <= endOfDay;
}

// A booked site visit is announced at 9am on the day itself and clears at
// midnight — again in the viewer's timezone. visit_date is a plain "YYYY-MM-DD",
// so it is read as that local day, not as UTC.
export const VISIT_REMINDER_HOUR = 9;

export function isVisitDue(visitDate: string, now: Date = new Date()): boolean {
  if (!visitDate) return false;
  const start = new Date(`${visitDate}T${String(VISIT_REMINDER_HOUR).padStart(2, "0")}:00`);
  if (isNaN(start.getTime())) return false;
  const endOfDay = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 23, 59, 59, 999);
  return now >= start && now <= endOfDay;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function formatRelative(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** True when both timestamps fall on the same calendar day. */
export function isSameDay(a: string, b: string): boolean {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
}

/** WhatsApp-style chat date divider: "Today", "Yesterday", or a date for older messages. */
export function formatDateDivider(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(
    [],
    sameYear
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "numeric" }
  );
}
