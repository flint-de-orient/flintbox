import { Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { MessageSquare, Mail, Instagram, Facebook, Bot, Workflow, Tag, Users, ShieldCheck, BarChart3, Globe, Bell, Calendar, Search, KeyRound, Zap } from "lucide-react";

const groups = [
  {
    title: "Messaging",
    items: [
      { icon: MessageSquare, name: "WhatsApp Business", body: "Native rendering, media, voice notes, status receipts." },
      { icon: Instagram, name: "Instagram DMs", body: "Story replies, media, reactions — all threaded." },
      { icon: Facebook, name: "Messenger", body: "Lead forms and Messenger conversations in one view." },
      { icon: Mail, name: "Email", body: "Send rich HTML or plain text. Threaded replies." },
    ],
  },
  {
    title: "Intelligence",
    items: [
      { icon: Bot, name: "AI smart replies", body: "Suggested responses trained on your historical wins." },
      { icon: Search, name: "Semantic search", body: "Find any message, lead or note with natural language." },
      { icon: BarChart3, name: "Pipeline analytics", body: "Response time, conversion and channel performance." },
      { icon: Bell, name: "Smart notifications", body: "Only the alerts that move work forward." },
    ],
  },
  {
    title: "Workflow",
    items: [
      { icon: Workflow, name: "Routing rules", body: "Round-robin, region, language, skill or product." },
      { icon: Users, name: "Shared workspace", body: "Mentions, internal notes, presence and assignments." },
      { icon: Tag, name: "Tags & stages", body: "Custom labels and lifecycle stages per channel." },
      { icon: Calendar, name: "Scheduling", body: "Public booking page that flows into your pipeline." },
    ],
  },
  {
    title: "Trust & Scale",
    items: [
      { icon: ShieldCheck, name: "Enterprise security", body: "Encryption at rest, audit trails, granular roles." },
      { icon: KeyRound, name: "SSO & SCIM", body: "SAML SSO, SCIM provisioning on Business plans." },
      { icon: Globe, name: "Global infrastructure", body: "Low-latency edge — multi-region failover." },
      { icon: Zap, name: "API & webhooks", body: "Open API for every event, message and contact." },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-70" aria-hidden />
        <div className="container-page py-20 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-green-600">Features</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-balance text-5xl font-bold tracking-tight md:text-6xl">
            Everything your team needs. Nothing they don't.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            A focused toolkit for modern customer conversations — every feature shipped to be used, not unused.
          </p>
        </div>
      </section>

      <section className="container-page space-y-20 pb-24">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="mb-6 flex items-end justify-between border-b border-border pb-4">
              <h2 className="text-2xl font-bold tracking-tight">{g.title}</h2>
              <span className="font-mono text-xs text-muted-foreground">{g.items.length} capabilities</span>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {g.items.map((it) => (
                <div key={it.name} className="rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 text-green-600">
                    <it.icon className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 text-base font-bold">{it.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{it.body}</p>
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className="rounded-3xl bg-primary p-10 text-center text-primary-foreground shadow-lg md:p-14">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">See it running on your data.</h2>
          <p className="mx-auto mt-3 max-w-xl opacity-85">Book a 20-minute personalized walkthrough with a product specialist.</p>
          <Link to="/contact" className="mt-6 inline-flex h-12 items-center justify-center rounded-lg bg-green-500 px-6 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5">
            Get a demo
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
