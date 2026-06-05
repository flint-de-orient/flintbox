import { MessageSquare, Mail, Instagram, Facebook, Search, Send, Paperclip, Smile } from "lucide-react";

export function ProductMock() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 opacity-80 blur-2xl bg-aurora" aria-hidden />
      <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-card shadow-elevated">
        <div className="flex items-center gap-2 border-b border-border/60 bg-muted/50 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
          <span className="ml-3 truncate text-[11px] font-medium text-muted-foreground">app.flintbox.io / inbox</span>
        </div>
        <div className="grid grid-cols-12 min-h-[480px]">
          <aside className="col-span-2 hidden flex-col gap-1 border-r border-border/60 bg-muted/30 p-3 lg:flex">
            <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Workspace</div>
            <NavItem active label="Inbox" />
            <NavItem label="Leads" />
            <NavItem label="Contacts" />
            <NavItem label="Schedule" />
            <div className="mt-4 mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Channels</div>
            <ChannelItem icon={<MessageSquare className="h-3.5 w-3.5" />} color="#10B981" label="WhatsApp" badge="3" />
            <ChannelItem icon={<Facebook className="h-3.5 w-3.5" />} color="#3B82F6" label="Facebook" badge="1" />
            <ChannelItem icon={<Instagram className="h-3.5 w-3.5" />} color="#E1306C" label="Instagram" badge="2" />
            <ChannelItem icon={<Mail className="h-3.5 w-3.5" />} color="#062127" label="Email" />
          </aside>

          <section className="col-span-12 border-r border-border/60 lg:col-span-4">
            <div className="border-b border-border/60 px-4 pt-4 pb-3">
              <div className="text-sm font-semibold">Unified inbox</div>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Search leads, messages…</span>
              </div>
            </div>
            <ul className="divide-y divide-border/60">
              <ConvRow name="Maya Patel" ch="wa" preview="Can we book a tour for Saturday?" time="2m" unread={2} active />
              <ConvRow name="Daniel Rivera" ch="ig" preview="Loved the listing — is it still..." time="14m" />
              <ConvRow name="Hiroshi Tanaka" ch="fb" preview="Thanks! Sending the docs over." time="1h" />
              <ConvRow name="Aisha Khan" ch="email" preview="Re: Mortgage pre-approval" time="3h" />
            </ul>
          </section>

          <section className="col-span-12 hidden flex-col bg-aurora/40 lg:col-span-6 lg:flex">
            <div className="flex items-center justify-between border-b border-border/60 bg-card/80 px-5 py-3">
              <div className="flex items-center gap-3">
                <Av name="Maya Patel" />
                <div>
                  <div className="text-sm font-semibold">Maya Patel</div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex h-1.5 w-1.5 rounded-full bg-green-500" />
                    WhatsApp · +1 415 555 0142
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Pill>Hot lead</Pill>
                <Pill tone="muted">Assigned to Alex</Pill>
              </div>
            </div>
            <div className="flex-1 space-y-3 px-5 py-5">
              <Bubble side="in">Hi! I saw the 2-bed condo on Pine Street — is it still available?</Bubble>
              <Bubble side="in">Also, what's the earliest viewing slot this weekend?</Bubble>
              <Bubble side="out">Hi Maya — yes, it's available. I have Saturday at 10:30 or 14:00.</Bubble>
              <Bubble side="out">Want me to lock 10:30 in for you?</Bubble>
              <Bubble side="in">10:30 works perfectly 🙏</Bubble>
            </div>
            <div className="border-t border-border/60 bg-card/80 px-3 py-2.5">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                <Paperclip className="h-4 w-4 text-muted-foreground" />
                <Smile className="h-4 w-4 text-muted-foreground" />
                <span className="flex-1 text-xs text-muted-foreground">Reply to Maya…</span>
                <button className="inline-flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#10B981" }}>
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function NavItem({ label, active }: { label: string; active?: boolean }) {
  return (
    <div className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}>
      {label}
    </div>
  );
}

function ChannelItem({ icon, color, label, badge }: { icon: React.ReactNode; color: string; label: string; badge?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded text-white" style={{ backgroundColor: color }}>{icon}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      {badge && <span className="rounded-full px-1.5 text-[10px] font-semibold text-white" style={{ backgroundColor: "#10B981" }}>{badge}</span>}
    </div>
  );
}

const chStyle = {
  wa: { bg: "#10B981", Icon: MessageSquare },
  ig: { bg: "#E1306C", Icon: Instagram },
  fb: { bg: "#3B82F6", Icon: Facebook },
  email: { bg: "#062127", Icon: Mail },
} as const;

function ConvRow({ name, ch, preview, time, unread, active }: { name: string; ch: keyof typeof chStyle; preview: string; time: string; unread?: number; active?: boolean }) {
  const { bg, Icon } = chStyle[ch];
  return (
    <li className={`flex gap-3 px-4 py-3 ${active ? "bg-primary/5" : ""}`}>
      <div className="relative">
        <Av name={name} />
        <span className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full text-white ring-2 ring-card" style={{ backgroundColor: bg }}>
          <Icon className="h-2.5 w-2.5" />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between">
          <span className="truncate text-xs font-semibold">{name}</span>
          <span className="text-[10px] text-muted-foreground">{time}</span>
        </div>
        <p className="truncate text-[11px] text-muted-foreground">{preview}</p>
      </div>
      {unread ? <span className="self-center rounded-full px-1.5 text-[10px] font-semibold text-white" style={{ backgroundColor: "#10B981" }}>{unread}</span> : null}
    </li>
  );
}

function Av({ name }: { name: string }) {
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("");
  return (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold text-white" style={{ backgroundColor: "#062127" }}>
      {initials}
    </span>
  );
}

function Bubble({ side, children }: { side: "in" | "out"; children: React.ReactNode }) {
  if (side === "out") return (
    <div className="flex justify-end">
      <div className="max-w-[78%] rounded-2xl rounded-br-md px-3.5 py-2 text-xs text-white" style={{ backgroundColor: "#062127" }}>{children}</div>
    </div>
  );
  return (
    <div className="flex justify-start">
      <div className="max-w-[78%] rounded-2xl rounded-bl-md border border-border bg-card px-3.5 py-2 text-xs">{children}</div>
    </div>
  );
}

function Pill({ children, tone = "primary" }: { children: React.ReactNode; tone?: "primary" | "muted" }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${tone === "primary" ? "bg-green-50 text-green-700" : "bg-muted text-muted-foreground"}`}>
      {children}
    </span>
  );
}
