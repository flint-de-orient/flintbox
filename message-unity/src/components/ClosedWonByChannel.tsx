import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Trophy } from "lucide-react";

const API = "/api-backend";

interface ChannelWon {
  channel: string; label: string;
  leads: number; won: number; lost: number; open: number;
  winRate: number; winRateOfDecided: number;
}
interface ClosedWon {
  year: number;
  years: number[];
  channels: ChannelWon[];
  totals: { leads: number; won: number; lost: number; open: number; winRate: number; winRateOfDecided: number };
}

const EMPTY: ClosedWon = {
  year: new Date().getFullYear(),
  years: Array.from({ length: 3 }, (_, i) => new Date().getFullYear() - i),
  channels: [],
  totals: { leads: 0, won: 0, lost: 0, open: 0, winRate: 0, winRateOfDecided: 0 },
};

// The bar says how many; the tooltip says out of how many, because a count on
// its own cannot tell a good channel from a busy one.
function WonTooltip({ active, payload }: { active?: boolean; payload?: { payload?: ChannelWon }[] }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      <p className="text-[11px] font-medium text-muted-foreground">{row.label}</p>
      <p className="mt-1 text-xs">
        <span className="font-semibold tabular-nums text-foreground">{row.won}</span>
        <span className="text-muted-foreground"> closed won of {row.leads} leads</span>
      </p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">
        {row.lost} lost · {row.open} still open
      </p>
    </div>
  );
}

const pill = (active: boolean) =>
  `rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
    active
      ? "bg-foreground text-background"
      : "border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
  }`;

export default function ClosedWonByChannel() {
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [data, setData] = useState<ClosedWon>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const rendered = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`${API}/stats/closed-won?year=${year}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Failed to load"))))
      .then((d: ClosedWon) => {
        if (cancelled) return;
        if (!Array.isArray(d?.channels)) throw new Error("Unexpected response");
        setData(d);
        setError(d.year !== year
          ? `This server build does not know the year ${year} yet — showing ${d.year}. Restart or redeploy the backend.`
          : "");
        rendered.current = true;
      })
      .catch(() => { if (!cancelled) setError("Could not load closed-won figures."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [year]);

  const channels = useMemo(() => data.channels, [data]);
  const anyLeads = data.totals.leads > 0;
  const anyWon = data.totals.won > 0;
  const dim = loading && rendered.current ? "opacity-50 transition-opacity" : "transition-opacity";
  const axis = { fontSize: 11, fill: "currentColor" };

  return (
    <section className="viz-root space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Closed won by channel</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Leads that first arrived in {data.year}, and how they were decided
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {data.years.map((y) => (
            <button key={y} type="button" onClick={() => setYear(y)}
              aria-pressed={year === y} className={pill(year === y)}>
              {y}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          {error}
        </p>
      )}

      <div className="rounded-xl border border-border bg-card" style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-border px-5 py-4">
          <div>
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              {data.totals.won.toLocaleString()}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">closed won in {data.year}</p>
          </div>
          <div>
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              {data.totals.winRate}%
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              of {data.totals.leads.toLocaleString()} leads that year
            </p>
          </div>
          {data.totals.won + data.totals.lost > 0 && (
            <div>
              <p className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                {data.totals.winRateOfDecided}%
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                of the {data.totals.won + data.totals.lost} already decided
              </p>
            </div>
          )}
        </div>

        <div className={`px-2 py-4 ${dim}`}>
          {!anyLeads ? (
            <div className="flex h-[240px] items-center justify-center px-4 text-center text-sm text-muted-foreground">
              {loading ? "Loading…" : `No leads arrived in ${data.year}.`}
            </div>
          ) : (
            <>
              <ul className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3">
                <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: "var(--viz-won)" }} />
                  Closed won
                </li>
                <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: "var(--viz-lost)" }} />
                  Closed lost
                </li>
              </ul>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={channels} margin={{ top: 20, right: 16, left: 0, bottom: 0 }}
                  barCategoryGap="34%" barGap={4}>
                  <CartesianGrid stroke="var(--viz-grid)" strokeWidth={1} vertical={false} />
                  <XAxis dataKey="label" tick={axis} tickLine={false}
                    axisLine={{ stroke: "var(--viz-grid)" }} className="text-muted-foreground" />
                  <YAxis tick={axis} tickLine={false} axisLine={false} width={34}
                    allowDecimals={false} className="text-muted-foreground" />
                  <Tooltip cursor={{ fill: "var(--viz-grid)", fillOpacity: 0.45 }} content={<WonTooltip />} />
                  {/* Two bars per channel, side by side. Both count leads, so
                      they share one axis — never a second scale. */}
                  <Bar dataKey="won" name="Closed won" fill="var(--viz-won)" maxBarSize={34}
                    radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    <LabelList dataKey="won" position="top" className="fill-muted-foreground"
                      style={{ fontSize: 11, fontVariantNumeric: "tabular-nums" }} />
                  </Bar>
                  <Bar dataKey="lost" name="Closed lost" fill="var(--viz-lost)" maxBarSize={34}
                    radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    <LabelList dataKey="lost" position="top" className="fill-muted-foreground"
                      style={{ fontSize: 11, fontVariantNumeric: "tabular-nums" }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              {/* A bar of 5 wins from 10 leads beats 5 from 500, and the axis
                  alone cannot say which is which. */}
              <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1.5 px-3 sm:grid-cols-4">
                {channels.map((c) => (
                  <li key={c.channel} className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="truncate text-muted-foreground">{c.label}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {c.leads ? `${c.won} of ${c.leads} · ${c.winRate}%` : "no leads"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {anyLeads && !anyWon && !loading && (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <Trophy className="mt-px h-3 w-3 shrink-0" />
          Nothing is marked Closed Won yet. Set a lead's follow-up to “Closed Won” on the
          Contacts page and it will appear here.
        </p>
      )}
    </section>
  );
}
