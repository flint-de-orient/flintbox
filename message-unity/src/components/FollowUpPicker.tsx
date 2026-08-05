import { useRef } from "react";
import { Calendar, Clock, X } from "lucide-react";

// Native date/time inputs are wide even when empty ("dd/mm/yyyy"), so the real
// input is stretched invisibly over a compact chip: the chip shows just an icon
// until a value is picked, then the value itself. Clicking anywhere on the chip
// opens the browser's own calendar / clock.
function PickerChip({
  type, value, label, Icon, onChange, ariaLabel,
}: {
  type: "date" | "time";
  value: string;
  label: string;
  Icon: React.ElementType;
  onChange: (v: string) => void;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLInputElement>(null);

  // showPicker() needs a user gesture and throws if one is already open — the
  // click still focuses the input, which is the fallback.
  const openPicker = () => {
    const el = ref.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try { el.showPicker(); return; } catch { /* fall through to focus */ }
    }
    el.focus();
  };

  return (
    <span
      className={`relative inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background text-xs transition-colors hover:border-emerald-400 ${value ? "px-2.5" : "w-8 justify-center"}`}
      title={ariaLabel}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${value ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`} />
      {value && <span className="whitespace-nowrap font-medium">{label}</span>}
      <input
        ref={ref}
        type={type}
        value={value}
        aria-label={ariaLabel}
        onClick={openPicker}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openPicker(); } }}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}

const prettyDate = (v: string) => {
  const d = new Date(`${v}T00:00`);
  return isNaN(d.getTime()) ? v : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const prettyTime = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return v;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

/** Compact "call back on" picker: a calendar chip, and a clock chip once a day is set. */
export function FollowUpPicker({
  date, time, onDateChange, onTimeChange,
}: {
  date: string;
  time: string;
  onDateChange: (v: string) => void;
  onTimeChange: (v: string) => void;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <PickerChip
        type="date"
        value={date}
        label={date ? prettyDate(date) : ""}
        Icon={Calendar}
        onChange={onDateChange}
        ariaLabel="Call back date"
      />
      {/* The time is meaningless on its own, so it only appears once a day is set. */}
      {date && (
        <PickerChip
          type="time"
          value={time}
          label={time ? prettyTime(time) : ""}
          Icon={Clock}
          onChange={onTimeChange}
          ariaLabel="Call back time"
        />
      )}
      {date && (
        <button
          type="button"
          onClick={() => { onDateChange(""); onTimeChange(""); }}
          aria-label="Clear call back reminder"
          title="Clear"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  );
}

export default FollowUpPicker;
