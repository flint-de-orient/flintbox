import { cn } from "@/lib/utils";
import { LEAD_LABEL, leadBadgeClass, type LeadScore } from "@/lib/leadScore";

/**
 * Lead temperature badge: just the band — Hot / Warm / Cold — plus a CALL flag
 * when the customer asked for a salesperson. The number out of 100, the intent
 * level and the next best action are on hover, so a list stays scannable while
 * the detail is one hover away. Pass showScore to put the number inline.
 * A contact that has not been scored yet shows a quiet dash rather than a guess.
 */
export function LeadBadge({ score, showScore = false }: { score?: LeadScore; showScore?: boolean }) {
  if (!score) return <span className="text-xs text-muted-foreground">—</span>;
  const label = LEAD_LABEL[score.temperature] ?? score.temperature;
  const level = score.intent_level.replace(/^L\d_/, "").replace(/_/g, " ").toLowerCase();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span
        className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight", leadBadgeClass(score.temperature))}
        title={`${score.lead_score}/100 · ${level} · ${score.next_best_action}`}
      >
        {label}
      </span>
      {showScore && <span className="text-[11px] tabular-nums text-muted-foreground">{score.lead_score}</span>}
      {score.human_handoff && (
        <span
          className="rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300"
          title="Customer asked for a call or a salesperson"
        >
          CALL
        </span>
      )}
    </span>
  );
}

export default LeadBadge;
