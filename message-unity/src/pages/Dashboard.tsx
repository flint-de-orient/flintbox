import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, TrendingUp, Users, MessageSquare, CheckCircle2 } from "lucide-react";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Avatar } from "@/components/Avatar";
import { Channel, channelMeta, leads } from "@/data/mockLeads";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";

const API = "/api-backend";
const channels: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

const stats = [
  { label: "Total Leads",          value: leads.length.toString(), delta: "+12%", icon: Users },
  { label: "Open Conversations",   value: "24",                    delta: "+8%",  icon: MessageSquare },
  { label: "Qualified This Week",  value: "9",                     delta: "+3",   icon: CheckCircle2 },
  { label: "Response Rate",        value: "94%",                   delta: "+2.1%",icon: TrendingUp },
];

export default function Dashboard() {
  const [counts, setCounts] = useState<Record<Channel, number>>({
    whatsapp: 0, facebook: 0, instagram: 0, email: 0,
  });

  useEffect(() => {
    Promise.allSettled([
      fetch(`${API}/conversations`).then((r) => r.json()),
      fetch(`${API}/fb/conversations`).then((r) => r.json()),
      fetch(`${API}/wp/conversations`).then((r) => r.json()),
    ]).then(([emailRes, fbRes, wpRes]) => {
      setCounts({
        email:     emailRes.status === "fulfilled" && Array.isArray(emailRes.value) ? emailRes.value.length : 0,
        facebook:  fbRes.status === "fulfilled"    && Array.isArray(fbRes.value)    ? fbRes.value.length    : 0,
        whatsapp:  wpRes.status === "fulfilled"    && Array.isArray(wpRes.value)    ? wpRes.value.length    : 0,
        instagram: leads.filter((l) => l.channel === "instagram").length,
      });
    }).catch(() => {});
  }, []);

  const recentLeads = [...leads]
    .sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt))
    .slice(0, 6);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-8 px-6 py-8">

        {/* Page header */}
        <div className="border-b border-border pb-6">
          <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Overview of your leads and conversations across all channels.
          </p>
        </div>

        {/* Stat cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-border bg-card p-5"
              style={{ boxShadow: "0 1px 4px rgba(6,33,39,0.05)" }}
            >
              <div className="flex items-center justify-between">
                <s.icon className="h-4 w-4 text-muted-foreground" />
                <span
                  className="text-xs font-medium"
                  style={{ color: "#10B981" }}
                >
                  {s.delta}
                </span>
              </div>
              <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
                {s.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </section>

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
                const count = counts[ch];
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
            <ul className="divide-y divide-border">
              {recentLeads.map((lead) => {
                const meta = channelMeta[lead.channel];
                return (
                  <li key={lead.id}>
                    <Link
                      to={`/inbox/${lead.channel}`}
                      className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/40"
                    >
                      <Avatar name={lead.name} color={lead.avatarColor} size={34} />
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
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                        {formatRelative(lead.lastMessageAt)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

        </div>
      </div>
    </div>
  );
}
