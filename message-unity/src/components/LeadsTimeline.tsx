import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Label, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Table2, BarChart3, TrendingUp } from "lucide-react";
import { tenantConfig } from "@/lib/tenant";

const API = "/api-backend";

// Rolling ranges, and the groupings each one may be shown at. A range only
// offers groupings that produce a readable number of columns.
const RANGES = [
  { key: "month", label: "This month", groups: ["day"] },
  { key: "6m",    label: "6 months",   groups: ["month"] },
  { key: "12m",   label: "1 year",     groups: ["month", "quarter"] },
] as const;

// Earlier years are picked by name instead of as a rolling window, so a whole
// year can be read Jan–Dec on its own.
const YEARS_BACK = 3;
const PAST_YEARS = Array.from({ length: YEARS_BACK }, (_, i) => new Date().getFullYear() - 1 - i);
const isYear = (r: string) => /^\d{4}$/.test(r);
const groupsFor = (r: string): readonly string[] =>
  isYear(r) ? ["month", "quarter"] : RANGES.find((x) => x.key === r)?.groups ?? ["month"];

const GROUP_LABEL: Record<string, string> = {
  day: "Daily", month: "Monthly", quarter: "Quarterly", year: "Yearly",
};

// Stack order follows the temperature ladder, so a column reads cold at the
// baseline up to hottest on top. "Other" holds closed leads and any the scorer
// has not reached yet, so the stack always sums to the real lead count.
const BANDS = [
  { key: "COLD",         label: "Cold",         color: "var(--viz-cold)" },
  { key: "WARM",         label: "Warm",         color: "var(--viz-warm)" },
  { key: "HOT",          label: "Hot",          color: "var(--viz-hot)" },
  { key: "PRIORITY_HOT", label: "Priority hot", color: "var(--viz-priority)" },
  { key: "OTHER",        label: "Other",        color: "var(--viz-other)" },
] as const;

interface Bucket {
  key: string; label: string; total: number;
  COLD: number; WARM: number; HOT: number; PRIORITY_HOT: number; OTHER: number;
  converted: number;
}
const CHANNEL_SERIES = [
  { key: "whatsapp",  label: "WhatsApp",  color: "var(--viz-ch-whatsapp)" },
  { key: "facebook",  label: "Facebook",  color: "var(--viz-ch-facebook)" },
  { key: "instagram", label: "Instagram", color: "var(--viz-ch-instagram)" },
  { key: "email",     label: "Email",     color: "var(--viz-ch-email)" },
] as const;

interface ChannelCount {
  channel: string; label: string; total: number;
  COLD?: number; WARM?: number; HOT?: number; PRIORITY_HOT?: number; OTHER?: number;
}
interface Timeline {
  range: string; groupBy: string; buckets: Bucket[];
  channels?: ChannelCount[];
  totals: Bucket & { conversionRate: number };
}

const EMPTY_TOTALS = {
  key: "", label: "", total: 0, COLD: 0, WARM: 0, HOT: 0, PRIORITY_HOT: 0,
  OTHER: 0, converted: 0, conversionRate: 0,
};

interface TooltipPayload { dataKey?: string | number; value?: number; payload?: unknown }

// Values lead, series names follow: the reader already has the series and wants
// the number. Every figure here is also reachable without hovering, from the
// table view.
function ChartTooltip({ active, payload, label, kind, conversionLabel }: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: string;
  kind: "bands" | "conversion";
  conversionLabel?: string;
}) {
  if (!active || !payload?.length) return null;
  const rows = kind === "bands"
    ? BANDS.map((b) => ({
        label: b.label, color: b.color,
        value: Number(payload.find((p) => p.dataKey === b.key)?.value ?? 0),
      })).filter((r) => r.value > 0)
    : [{ label: conversionLabel ?? "Converted", color: "var(--viz-hot)", value: Number(payload[0]?.value ?? 0) }];
  const total = rows.reduce((s, r) => s + r.value, 0);

  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">No leads</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-2 text-xs">
              <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
              <span className="font-semibold tabular-nums text-foreground">{r.value}</span>
              <span className="text-muted-foreground">{r.label}</span>
            </li>
          ))}
        </ul>
      )}
      {kind === "bands" && rows.length > 1 && (
        <p className="mt-1.5 border-t border-border pt-1.5 text-[11px] text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">{total}</span> total
        </p>
      )}
    </div>
  );
}

// Reads either a hovered pie slice or a period's worth of channel values, so
// the same tooltip serves the sources chart in whichever form it takes.
function ChannelTooltip({ active, payload, label, slices }: {
  active?: boolean; payload?: TooltipPayload[]; label?: string; slices?: boolean;
}) {
  if (!active || !payload?.length) return null;
  const rows = slices
    ? payload.map((p) => {
        const slice = p.payload as { label?: string; color?: string; total?: number } | undefined;
        return { label: slice?.label ?? "", color: slice?.color ?? "var(--viz-other)", value: Number(slice?.total ?? 0) };
      })
    : CHANNEL_SERIES.map((c) => ({
        label: c.label, color: c.color,
        value: Number(payload.find((p) => p.dataKey === c.key)?.value ?? 0),
      })).filter((r) => r.value > 0);
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">No leads</p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center gap-2 text-xs">
              <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
              <span className="font-semibold tabular-nums text-foreground">{r.value}</span>
              <span className="text-muted-foreground">{r.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The headline figure lives in the hole of the ring. Recharts hands the label
// the ring's geometry, so it centres on the ring rather than on the whole card.
function CentreTotal({ total, viewBox }: { total: number; viewBox?: { cx?: number; cy?: number } }) {
  const { cx = 0, cy = 0 } = viewBox ?? {};
  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
      <tspan x={cx} dy="-0.15em" className="fill-foreground"
        style={{ fontSize: 30, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
        {total.toLocaleString()}
      </tspan>
      <tspan x={cx} dy="1.7em" className="fill-muted-foreground" style={{ fontSize: 12 }}>
        {total === 1 ? "lead" : "leads"}
      </tspan>
    </text>
  );
}

// Beside the ring: what each channel's leads were actually worth. The ring says
// where leads came from; this says whether they were any good, which is the
// question that decides where effort goes. Two palettes meet in this list — the
// dot is the channel (keyed by the ring), the bar is temperature (keyed by its
// own legend above) — so each is labelled rather than left to be inferred.
function ChannelQuality({ channels }: { channels: ChannelCount[] }) {
  const grand = channels.reduce((s, c) => s + c.total, 0);
  return (
    <div className="w-full flex-1">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5">
        <h3 className="text-xs font-semibold text-foreground">Lead quality by source</h3>
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {BANDS.map((b) => (
            <li key={b.key} className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <span className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: b.color }} />
              {b.label}
            </li>
          ))}
        </ul>
      </div>
      {/* One compact tile per channel rather than four full-width rows: a lone
          dominant channel used to stretch into one enormous bar, and the empty
          channels read as broken tracks. Tiles keep every bar short. */}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CHANNEL_SERIES.map((c) => {
          const row = channels.find((x) => x.channel === c.key);
          const n = row?.total ?? 0;
          const share = grand ? Math.round((n / grand) * 100) : 0;
          return (
            <li key={c.key}
              className={`rounded-xl border p-3 ${n ? "border-border bg-card/60" : "border-dashed border-border/70"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-foreground">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: c.color }} />
                  <span className="truncate">{c.label}</span>
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{share}%</span>
              </div>
              <p className="mt-1.5 text-xl font-semibold tabular-nums tracking-tight text-foreground">
                {n.toLocaleString()}
                <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                  {n === 1 ? "lead" : "leads"}
                </span>
              </p>
              {n === 0 ? (
                <p className="mt-2 text-[11px] text-muted-foreground">Not connected yet</p>
              ) : (
                <>
                  <div className="mt-2 flex h-2 w-full gap-px overflow-hidden rounded-full">
                    {BANDS.map((b) => {
                      const v = (row?.[b.key as keyof ChannelCount] as number) ?? 0;
                      if (!v) return null;
                      return (
                        <span key={b.key} title={`${v} ${b.label.toLowerCase()}`}
                          style={{ width: `${(v / n) * 100}%`, backgroundColor: b.color }} />
                      );
                    })}
                  </div>
                  {/* The headline of the mix in words, so the bar is never the
                      only way to read it. */}
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {(() => {
                      const worth = (["HOT", "PRIORITY_HOT"] as const)
                        .reduce((s, k) => s + ((row?.[k] as number) ?? 0), 0);
                      return worth
                        ? `${worth} hot or better · ${Math.round((worth / n) * 100)}%`
                        : "No hot leads yet";
                    })()}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Identity is never carried by colour alone, so the legend is always present.
function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {BANDS.map((b) => (
        <li key={b.key} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: b.color }} />
          {b.label}
        </li>
      ))}
    </ul>
  );
}

const pill = (active: boolean) =>
  `rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
    active
      ? "bg-foreground text-background"
      : "border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;

export default function LeadsTimeline() {
  const [range, setRange] = useState<string>("12m");
  const [groupBy, setGroupBy] = useState<string>("month");
  const [data, setData] = useState<Timeline | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [asTable, setAsTable] = useState(false);
  // While a new slice loads the previous render is held at reduced opacity —
  // no skeleton, no layout jump.
  const hasRendered = useRef(false);

  // Nawjan registers students, the property tenants book site visits — same
  // measurement, each in its own tenant's words.
  const conversion = tenantConfig().conversion;
  const groups = groupsFor(range);

  const chooseRange = (key: string) => {
    const allowed = groupsFor(key);
    setRange(key);
    if (!allowed.includes(groupBy)) setGroupBy(allowed[0]);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API}/stats/leads-timeline?range=${encodeURIComponent(range)}&groupBy=${encodeURIComponent(groupBy)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Failed to load"))))
      .then((d: Timeline) => {
        if (cancelled) return;
        if (!Array.isArray(d?.buckets)) throw new Error("Unexpected response");
        setData(d);
        // A server that does not know the requested range answers with its
        // default instead. Say so, rather than labelling another period's
        // numbers as the one that was asked for.
        setError(d.range !== range
          ? `This server build does not support the "${range}" range yet — showing its default instead. Restart or redeploy the backend.`
          : "");
        hasRendered.current = true;
      })
      .catch(() => { if (!cancelled) setError("Could not load lead history."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [range, groupBy]);

  // Memoised so the fallback array is not a fresh value on every render.
  const buckets = useMemo(() => data?.buckets ?? [], [data]);
  const totals = data?.totals ?? EMPTY_TOTALS;
  const hasData = buckets.some((b) => b.total > 0);
  const peak = useMemo(() => Math.max(0, ...buckets.map((b) => b.total)), [buckets]);
  const channels = useMemo(() => data?.channels ?? [], [data]);
  // Only channels that actually produced leads become slices — a zero-width
  // slice is invisible but still drags a label onto the chart. The zeros stay
  // visible in the legend and the table, so nothing is hidden.
  const pieSlices = useMemo(
    () => CHANNEL_SERIES
      .map((c) => ({ ...c, channel: c.key, total: channels.find((x) => x.channel === c.key)?.total ?? 0 }))
      .filter((c) => c.total > 0),
    [channels],
  );

  const axis = { fontSize: 11, fill: "currentColor" };
  const dim = loading && hasRendered.current ? "opacity-50 transition-opacity" : "transition-opacity";

  return (
    <section className="viz-root space-y-4">
      {/* Filters sit in one row above the charts and scope everything below. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => chooseRange(r.key)}
              aria-pressed={range === r.key} className={pill(range === r.key)}>
              {r.label}
            </button>
          ))}
          {/* Earlier years, picked by name. Selecting one shows that whole
              year and clears the rolling presets. */}
          <select
            aria-label="Show a past year"
            value={isYear(range) ? range : ""}
            onChange={(e) => { if (e.target.value) chooseRange(e.target.value); }}
            className={`cursor-pointer ${pill(isYear(range))}`}
          >
            <option value="">Past year…</option>
            {PAST_YEARS.map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>
        {groups.length > 1 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">Group by</span>
            {groups.map((g) => (
              <button key={g} type="button" onClick={() => setGroupBy(g)}
                aria-pressed={groupBy === g} className={pill(groupBy === g)}>
                {GROUP_LABEL[g]}
              </button>
            ))}
          </div>
        )}
        <button type="button" onClick={() => setAsTable((v) => !v)}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          {asTable ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
          {asTable ? "Chart" : "Table"}
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          {error}
        </p>
      )}

      {asTable ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card" style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Leads generated per period, by temperature, with {conversion.column.toLowerCase()} leads</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-3 py-2.5 font-semibold">Period</th>
                  {BANDS.map((b) => (
                    <th key={b.key} scope="col" className="px-3 py-2.5 text-right font-semibold">{b.label}</th>
                  ))}
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Total</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">{conversion.column}</th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((b) => (
                  <tr key={b.key} className="border-b border-border/50 last:border-0">
                    <th scope="row" className="whitespace-nowrap px-3 py-2 text-left font-medium">{b.label}</th>
                    {BANDS.map((band) => (
                      <td key={band.key} className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                        {b[band.key as keyof Bucket] as number}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{b.total}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{b.converted}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/30 font-semibold">
                  <th scope="row" className="px-3 py-2.5 text-left">Total</th>
                  {BANDS.map((band) => (
                    <td key={band.key} className="px-3 py-2.5 text-right tabular-nums">
                      {totals[band.key as keyof typeof totals] as number}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right tabular-nums">{totals.total}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{totals.converted}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* The source breakdown belongs in the table view too, or switching
              to it would drop a chart's worth of data. */}
          <div className="border-t border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">Leads in this period by the channel they arrived through</caption>
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-3 py-2.5 font-semibold">Source</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">Leads</th>
                </tr>
              </thead>
              <tbody>
                {channels.map((c) => (
                  <tr key={c.channel} className="border-b border-border/50 last:border-0">
                    <th scope="row" className="px-3 py-2 text-left font-medium">{c.label}</th>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{c.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {/* Lead generation, split by temperature */}
          <div className="flex flex-col rounded-xl border border-border bg-card xl:col-span-2" style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Lead generation</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  New leads per period, by the temperature they carry now
                </p>
              </div>
              <Legend />
            </div>
            {/* Fills the height the row gives the card, so a stretched card has
                no dead band under the plot. */}
            <div className={`min-h-[260px] flex-1 px-2 py-4 ${dim}`}>
              {!hasData ? (
                <div className="flex h-full min-h-[220px] items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  {loading ? "Loading…" : "No leads in this period yet."}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="22%">
                    <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} vertical={false} />
                    <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: "var(--viz-grid)" }}
                      className="text-muted-foreground" interval="preserveStartEnd" minTickGap={8} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} width={34}
                      allowDecimals={false} className="text-muted-foreground" />
                    <Tooltip cursor={{ fill: "var(--viz-grid)", fillOpacity: 0.45 }}
                      content={<ChartTooltip kind="bands" />} />
                    {BANDS.map((b, i) => (
                      <Bar key={b.key} dataKey={b.key} stackId="t" fill={b.color} maxBarSize={24}
                        /* The filters refetch on every click; an entry
                           animation each time is a flash, not a transition. */
                        isAnimationActive={false}
                        /* A 2px stroke in the card colour is the surface gap
                           that separates touching segments. */
                        stroke="hsl(var(--card))" strokeWidth={2}
                        radius={i === BANDS.length - 1 ? [4, 4, 0, 0] : undefined} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Conversions — its own chart, never a second axis on the one above. */}
          <div className="flex flex-col rounded-xl border border-border bg-card" style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}>
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-sm font-semibold text-foreground">{conversion.label}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{conversion.description}</p>
            </div>
            {/* The count leads. A percentage of leads would be misleading:
                people register or book without ever messaging, so the two are
                not subsets of one another. */}
            <div className="flex items-baseline gap-2 px-5 pt-4">
              <span className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {totals.converted.toLocaleString()}
              </span>
              <span className="text-xs text-muted-foreground">
                in this period · {totals.total.toLocaleString()} new {totals.total === 1 ? "lead" : "leads"}
              </span>
            </div>
            {/* Fills whatever height the row gives it, so the card has no dead
                space when the grid stretches it to match the chart beside it. */}
            <div className={`min-h-[180px] flex-1 px-2 pb-4 pt-2 ${dim}`}>
              {!hasData ? (
                <div className="flex h-full min-h-[180px] items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  {loading ? "Loading…" : "Nothing to chart yet."}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={buckets} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} vertical={false} />
                    <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: "var(--viz-grid)" }}
                      className="text-muted-foreground" interval="preserveStartEnd" minTickGap={12} />
                    <YAxis tick={axis} tickLine={false} axisLine={false} width={28}
                      allowDecimals={false} className="text-muted-foreground" />
                    <Tooltip cursor={{ stroke: "var(--viz-grid)", strokeWidth: 1 }}
                      content={<ChartTooltip kind="conversion" conversionLabel={conversion.label} />} />
                    <Line type="monotone" dataKey="converted" stroke="var(--viz-hot)" strokeWidth={2}
                      isAnimationActive={false}
                      strokeLinecap="round" strokeLinejoin="round"
                      dot={{ r: 4, fill: "var(--viz-hot)", stroke: "hsl(var(--card))", strokeWidth: 2 }}
                      activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Where the leads came from. One series comparing magnitude, so it
              is one hue with the value written on each bar — colour carries no
              meaning here and there is nothing for a legend to say. */}
          {/* No card here: the ring and its readout are the section, so a panel
              around them would only add a box. */}
          <div className="xl:col-span-3">
            <div className="mb-2">
              <h2 className="text-sm font-semibold text-foreground">Lead sources</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Share of this period's leads by the channel they arrived through
              </p>
            </div>
            <div className={dim}>
              {!hasData ? (
                <div className="flex h-[300px] items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  {loading ? "Loading…" : "No leads in this period yet."}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-8 md:flex-row md:items-center md:gap-12">
                  <div className="w-full md:max-w-[420px] md:flex-1">
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Tooltip content={<ChannelTooltip slices />} />
                        <Pie
                          data={pieSlices}
                          dataKey="total"
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={78}
                          outerRadius={128}
                          /* The gap between segments IS the separator, so no
                             stroke. With a single 100% segment there is nothing
                             to separate — a gap there just notches the ring. */
                          paddingAngle={pieSlices.length > 1 ? 2 : 0}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {pieSlices.map((s) => (
                            <Cell key={s.channel} fill={s.color} />
                          ))}
                          {/* The total sits in the hole rather than floating as
                              another label outside the ring. */}
                          <Label position="center" content={<CentreTotal total={totals.total} />} />
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Identity lives here, not in the colours: the ring can only
                      draw channels that produced something, and this keeps the
                      ones that produced nothing on screen as real zeros. */}
                  <ChannelQuality channels={channels} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {hasData && !asTable && (
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <TrendingUp className="h-3 w-3" />
          Busiest period: {buckets.find((b) => b.total === peak)?.label} · {peak} leads
        </p>
      )}
    </section>
  );
}
