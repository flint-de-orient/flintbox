import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Users } from "lucide-react";
import { MessagesSquareIcon } from "@/components/icons/MessagesSquareIcon";
import { TagPlusIcon } from "@/components/icons/TagPlusIcon";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Avatar } from "@/components/Avatar";
import LeadsTimeline from "@/components/LeadsTimeline";
import { PageHeading } from "@/components/layout/PageHeading";
import ClosedWonByChannel from "@/components/ClosedWonByChannel";
import { Channel, channelMeta } from "@/data/mockLeads";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";

const API = "/api-backend";
const channels: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

interface RecentLead {
  contact: string;
  name: string;
  channel: Channel;
  lastMessage: string;
  lastTimestamp: string;
}

interface Overview {
  totalLeads: number;
  totalMessages: number;
  activeThisWeek: number;
  newThisWeek: number;
  perChannel: Record<Channel, number>;
  recent: RecentLead[];
}

const EMPTY: Overview = {
  totalLeads: 0,
  totalMessages: 0,
  activeThisWeek: 0,
  newThisWeek: 0,
  perChannel: { whatsapp: 0, facebook: 0, instagram: 0, email: 0 },
  recent: [],
};

const avatarColors = [
  "from-rose-400 to-pink-500",
  "from-amber-400 to-orange-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-indigo-500",
  "from-violet-400 to-fuchsia-500",
  "from-cyan-400 to-blue-500",
];

export default function Dashboard() {
  const [data, setData] = useState<Overview>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/stats/overview`)
      .then((r) => r.json())
      .then((d: Overview) => {
        if (d && typeof d.totalLeads === "number") setData(d);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stats = [
    { label: "Total Leads",      value: data.totalLeads,     icon: Users },
    { label: "Active This Week", value: data.activeThisWeek, icon: MessagesSquareIcon },
    { label: "New This Week",    value: data.newThisWeek,    icon: TagPlusIcon },
    { label: "Total Messages",   value: data.totalMessages,  icon: MessagesSquareIcon },
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-[24px] px-6 pb-8 pt-5">

        {/* The title sits in the top bar; this page starts at its content. */}
        <PageHeading
          title="Dashboard"
          subtitle="Overview of your leads and conversations across all channels."
        />

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
              style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}
            >
              <s.icon className="h-[20px] w-[20px] shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <p className="text-xl font-semibold leading-tight tracking-tight text-foreground tabular-nums">
                  {loading ? "—" : s.value.toLocaleString()}
                </p>
                <p className="truncate text-xs text-muted-foreground">{s.label}</p>
              </div>
            </div>
          ))}
        </section>

        {/* Lead history — how leads arrived over time and how many converted */}
        <LeadsTimeline />

        {/* Which channels actually close, one year at a time */}
        <ClosedWonByChannel />

        {/* Main content — 2 column on lg */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

          {/* Channel breakdown — takes 1 col */}
          <section className="rounded-xl border border-border bg-card lg:col-span-1"
            style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="text-sm font-semibold text-foreground">Channels</h2>
              <Link
                to="/inbox"
                className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <ul className="divide-y divide-border">
              {channels.map((ch) => {
                const count = data.perChannel[ch] ?? 0;
                const meta  = channelMeta[ch];
                return (
                  <li key={ch}>
                    <Link
                      to={`/inbox/${ch}`}
                      className="flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={cn("flex h-8 w-8 items-center justify-center rounded-lg", meta.bg)}
                        >
                          <ChannelIcon channel={ch} className={cn("h-4 w-4", meta.color)} />
                        </span>
                        <span className="text-sm font-medium text-foreground">{meta.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {count}
                        </span>
                        <span className="text-xs text-muted-foreground">leads</span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Recent leads — takes 2 cols */}
          <section
            className="rounded-xl border border-border bg-card lg:col-span-2"
            style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="text-sm font-semibold text-foreground">Recent Leads</h2>
              <Link
                to="/inbox"
                className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Open inbox <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                {loading ? "Loading…" : "No recent leads yet."}
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.recent.map((lead, i) => {
                  const meta = channelMeta[lead.channel];
                  return (
                    <li key={`${lead.channel}-${lead.contact}`}>
                      <Link
                        to={`/inbox/${lead.channel}`}
                        className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40"
                      >
                        <Avatar name={lead.name} color={avatarColors[i % avatarColors.length]} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-foreground truncate">{lead.name}</p>
                            <span
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium",
                                meta.bg,
                                meta.color
                              )}
                            >
                              <ChannelIcon channel={lead.channel} className="h-2.5 w-2.5" />
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {lead.lastMessage}
                          </p>
                        </div>
                        {lead.lastTimestamp && (
                          <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                            {formatRelative(lead.lastTimestamp)}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}
