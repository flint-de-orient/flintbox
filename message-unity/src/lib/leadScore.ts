import { useCallback, useEffect, useState } from "react";

/**
 * Lead temperature, from the scoring engine (backend config/leadScoring.js).
 *
 * This lives in one place on purpose. It replaced a rule that counted
 * messages — `if (userCount >= 5) return "Hot lead"` — which existed as an
 * identical copy in two pages, so a contact who sent nine greetings was tagged
 * Hot on both. One definition means the next change lands everywhere.
 *
 *   0-29 Cold · 30-54 Warm · 55-74 Hot · 75-100 Priority Hot
 */
export interface LeadScore {
  channel: string;
  contactId: string;
  contactName?: string;
  lead_score: number;
  temperature: "COLD" | "WARM" | "HOT" | "PRIORITY_HOT" | "CLOSED";
  crm_label: "COLD" | "WARM" | "HOT" | "CLOSED";
  intent_level: string;
  visit_status: string;
  human_handoff: boolean;
  next_best_action: string;
}

// Stored numbers carry stray formatting, so match on digits alone.
export const digitsOf = (v?: string | null) => String(v ?? "").replace(/\D/g, "");

// The four classifications from the scheme, plus CLOSED for a lead that said
// stop or bought elsewhere (§6.3 — an override, not a score band).
export const LEAD_LABEL: Record<string, string> = {
  PRIORITY_HOT: "Priority hot lead",
  HOT: "Hot lead",
  WARM: "Warm lead",
  COLD: "Cold lead",
  CLOSED: "Closed",
};

export const leadBadgeClass = (t: string) =>
  t === "PRIORITY_HOT" ? "border-red-300 bg-red-100 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
  : t === "HOT"    ? "border-red-200 bg-red-50 text-red-600 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
  : t === "WARM"   ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400"
  : t === "COLD"   ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400"
  : t === "CLOSED" ? "border-border bg-muted text-muted-foreground"
  : "";

/**
 * Loads every scored lead once and returns a lookup by channel + handle.
 * Failure is silent by design: a scoring outage should leave the page working
 * without badges, never break it.
 */
export function useLeadScores() {
  const [scores, setScores] = useState<Record<string, LeadScore>>({});

  useEffect(() => {
    fetch("/api-backend/lead-scores")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: LeadScore[]) => {
        if (!Array.isArray(rows)) return;
        const map: Record<string, LeadScore> = {};
        for (const row of rows) {
          const key = digitsOf(row.contactId) || String(row.contactId).toLowerCase();
          map[`${row.channel}:${key}`] = row;
        }
        setScores(map);
      })
      .catch(() => {});
  }, []);

  const scoreFor = useCallback(
    (handle: string, channel = "whatsapp") =>
      scores[`${channel}:${digitsOf(handle) || handle.toLowerCase()}`],
    [scores]
  );

  return { scores, scoreFor };
}
