import { useMemo, useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel, channelMeta } from "@/data/mockLeads";
import { formatRelative } from "@/lib/time";
import { cn } from "@/lib/utils";

const API = "/api-backend";
const channelTabs: (Channel | "all")[] = ["all", "whatsapp", "facebook", "instagram", "email"];

const colors = [
  "from-rose-400 to-pink-500",
  "from-amber-400 to-orange-500",
  "from-emerald-400 to-teal-500",
  "from-sky-400 to-indigo-500",
  "from-violet-400 to-fuchsia-500",
  "from-cyan-400 to-blue-500",
];
const pickColor = (s: string) =>
  colors[Math.abs([...(s || "a")].reduce((a, c) => a + c.charCodeAt(0), 0)) % colors.length];

interface UItem {
  id: string;
  name: string;
  handle: string;
  channel: Channel;
  lastMessage: string;
  lastMessageAt: string;
}

export default function Inbox() {
  const { channel } = useParams<{ channel?: Channel }>();
  const navigate = useNavigate();
  const [items, setItems] = useState<UItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const userRole = localStorage.getItem("userRole") ?? "Admin";
  const userId   = localStorage.getItem("userId") ?? "";
  const isAdmin  = userRole === "Admin";
  // Employees only see conversations assigned to them. null = not loaded yet.
  const [assignedIds, setAssignedIds] = useState<Set<string> | null>(null);

  // Load this employee's assignments (admins see everything, so skip).
  useEffect(() => {
    if (isAdmin || !userId) { setAssignedIds(null); return; }
    fetch(`${API}/assignments/employee/${userId}`)
      .then((r) => r.json())
      .then((data: { contactId: string }[]) => {
        setAssignedIds(new Set(Array.isArray(data) ? data.map((a) => a.contactId) : []));
      })
      .catch(() => setAssignedIds(new Set()));
  }, [isAdmin, userId]);

  // Pull real conversations from every channel (all tenant-scoped on the backend).
  useEffect(() => {
    Promise.allSettled([
      fetch(`${API}/wp/conversations`).then((r) => r.json()),
      fetch(`${API}/fb/conversations`).then((r) => r.json()),
      fetch(`${API}/insta/conversations`).then((r) => r.json()),
      fetch(`${API}/conversations`).then((r) => r.json()),
    ])
      .then(([wp, fb, ig, em]) => {
        const all: UItem[] = [];
        const push = (
          res: PromiseSettledResult<unknown>,
          ch: Channel,
          idOf: (c: Record<string, string>) => string
        ) => {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            (res.value as Record<string, string>[]).forEach((c) => {
              const handle = idOf(c);
              if (!handle) return;
              all.push({
                id: `${ch}-${handle}`,
                name: c.name || handle,
                handle,
                channel: ch,
                lastMessage: c.lastMessage || "",
                lastMessageAt: c.lastTimestamp,
              });
            });
          }
        };
        push(wp, "whatsapp",  (c) => c.number);
        push(fb, "facebook",  (c) => c.senderId);
        push(ig, "instagram", (c) => c.senderId);
        push(em, "email",     (c) => c.email);
        setItems(all);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = items;
    // Employees: restrict to their assigned conversations (empty until loaded).
    if (!isAdmin) {
      const ids = assignedIds ?? new Set<string>();
      list = list.filter((l) => ids.has(l.id));
    }
    if (channel) list = list.filter((l) => l.channel === channel);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (l) =>
          l.name.toLowerCase().includes(q) ||
          l.handle.toLowerCase().includes(q) ||
          l.lastMessage.toLowerCase().includes(q)
      );
    }
    return [...list].sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt));
  }, [items, channel, query, isAdmin, assignedIds]);

  // Open a conversation in its channel's dedicated inbox (real messaging lives there).
  const open = (l: UItem) => {
    const h = encodeURIComponent(l.handle);
    if (l.channel === "whatsapp")      navigate(`/inbox/whatsapp?number=${h}`);
    else if (l.channel === "facebook") navigate(`/inbox/facebook?senderId=${h}`);
    else if (l.channel === "email")    navigate(`/inbox/email?email=${h}`);
    else                               navigate(`/inbox/instagram`);
  };

  const channelLabel = channel ? channelMeta[channel].label : "Unified";

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{channelLabel} Inbox</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {loading ? "Loading…" : `${filtered.length} conversation${filtered.length !== 1 ? "s" : ""} across your channels`}
          </p>
        </div>

        {/* Channel tabs */}
        <div className="flex flex-wrap gap-1.5">
          {channelTabs.map((c) => {
            const isActive = c === "all" ? !channel : channel === c;
            return (
              <button
                key={c}
                onClick={() => navigate(c === "all" ? "/inbox" : `/inbox/${c}`)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                  isActive ? "border-transparent text-white" : "border-border text-muted-foreground hover:bg-accent"
                )}
                style={isActive ? { backgroundColor: "#062127" } : {}}
              >
                {c !== "all" && <ChannelIcon channel={c} className="h-3.5 w-3.5" />}
                {c === "all" ? "All" : channelMeta[c].label}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 rounded-md border border-border px-2.5 h-10 focus-within:ring-2 focus-within:ring-ring" style={{ backgroundColor: "#F8FAFC" }}>
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, number, email or message…"
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>

        {/* Conversation list */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          {filtered.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-muted-foreground">
              {loading ? "Loading conversations…" : "No conversations yet."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((l) => {
                const meta = channelMeta[l.channel];
                return (
                  <li key={l.id}>
                    <button
                      onClick={() => open(l)}
                      className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-accent/40"
                    >
                      <div className="relative shrink-0">
                        <Avatar name={l.name} color={pickColor(l.handle)} />
                        <span className={cn("absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-card", meta.bg)}>
                          <ChannelIcon channel={l.channel} className={cn("h-2.5 w-2.5", meta.color)} />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold">{l.name}</p>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {l.lastMessageAt ? formatRelative(l.lastMessageAt) : ""}
                          </span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{l.handle}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">{l.lastMessage}</p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
