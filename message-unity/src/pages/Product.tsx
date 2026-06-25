import { Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { ProductMock } from "@/components/site/ProductMock";
import { ArrowRight, Inbox, Bot, Users, Tag, Calendar, FileText } from "lucide-react";

const blocks = [
  { icon: Inbox, eyebrow: "Inbox", title: "A single thread for every customer.", body: "WhatsApp, Instagram, Facebook, Email — all stitched into one conversation history with full context.", img: "/1.png" },
  { icon: Bot, eyebrow: "AI replies", title: "Suggestions that sound like your team.", body: "Trained on your past wins. Approve, edit or send with one click. Never start from a blank cursor again.", img: "/2.png" },
  { icon: Users, eyebrow: "Collaboration", title: "Shared notes, mentions, assignments.", body: "Loop in a teammate without leaving the conversation. Round-robin, skill-based or manual routing.", img: "/3.png" },
  { icon: Tag, eyebrow: "Pipeline", title: "Tags and stages that move with the lead.", body: "Custom tags, status badges and lifecycle stages flow into your CRM and reporting.", img: "/4.png" },
  { icon: Calendar, eyebrow: "Scheduling", title: "Book site visits without the back-and-forth.", body: "Public booking page slots straight into your reps' calendars and feeds the pipeline view.", img: "/5.png" },
  { icon: FileText, eyebrow: "Records", title: "Every contact, every conversation, exportable.", body: "Centralized contacts directory with channel-aware filters and one-click CSV export.", img: "/6.png" },
];

export default function ProductPage() {
  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-80" aria-hidden />
        <div className="container-page pt-20 pb-16 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-green-600">Product</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-balance text-5xl font-bold tracking-tight md:text-6xl">
            The workspace your customer-facing team has been waiting for.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            FlintBox replaces a stack of tabs with one calm interface — designed for speed, accuracy and human-quality replies.
          </p>
        </div>
        <div className="container-page pb-20">
          <div className="mx-auto max-w-6xl">
            <ProductMock />
          </div>
        </div>
      </section>

      <section className="container-page py-20">
        <div className="space-y-24">
          {blocks.map((b, i) => (
            <div key={b.title} className={`grid items-center gap-10 md:grid-cols-2 ${i % 2 ? "md:[&>div:first-child]:order-2" : ""}`}>
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-green-600 shadow-sm">
                  <b.icon className="h-3.5 w-3.5" />
                  {b.eyebrow}
                </span>
                <h2 className="mt-4 text-3xl font-bold tracking-tight md:text-4xl">{b.title}</h2>
                <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{b.body}</p>
              </div>
              {b.img ? (
                <img src={b.img} alt={b.title} className="w-full rounded-lg shadow-sm" />
              ) : (
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted/30 shadow-sm">
                  <div className="absolute inset-0 grid-pattern opacity-50" />
                  <div className="absolute inset-6 rounded-xl border border-border bg-card shadow-md" />
                  <div className="absolute inset-10 rounded-lg bg-primary/10 ring-1 ring-primary/20" />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="rounded-3xl border border-border bg-muted/30 p-10 text-center md:p-14">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Ready when you are.</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">Spin up a workspace in under 10 minutes — no engineering team required.</p>
          <Link to="/contact" className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5">
            Start free trial <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
