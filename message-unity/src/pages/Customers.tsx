import { Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { Quote } from "lucide-react";

const stories = [
  { name: "Atlas Realty", quote: "We replaced four tools with FlintBox. Deals closed are up 2× in 90 days.", who: "Priya Sharma · Head of Sales", color: "#062127" },
  { name: "Northwind Auto", quote: "First-response time dropped from 3 hours to 4 minutes. The team finally feels in control.", who: "Marcus Liu · COO", color: "#3B82F6" },
  { name: "Halcyon Wellness", quote: "Booking site visits used to take 14 messages. Now it's one link, one tap.", who: "Sofía Reyes · Founder", color: "#10B981" },
];

export default function CustomersPage() {
  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-70" aria-hidden />
        <div className="container-page py-20 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-green-600">Customers</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-balance text-5xl font-bold tracking-tight md:text-6xl">
            Teams who answer faster, close more, and breathe easier.
          </h1>
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="grid gap-6 md:grid-cols-3">
          {stories.map((s) => (
            <article key={s.name} className="flex flex-col rounded-2xl border border-border bg-card p-8 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-white" style={{ backgroundColor: s.color }}>
                  <Quote className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold">{s.name}</span>
              </div>
              <p className="mt-6 text-lg leading-snug">"{s.quote}"</p>
              <p className="mt-6 text-xs text-muted-foreground">{s.who}</p>
            </article>
          ))}
        </div>

        <div className="mt-20 grid gap-10 rounded-3xl border border-border bg-muted/30 p-10 md:grid-cols-4 md:p-14">
          {[["2,400+", "Active teams"], ["48 M", "Conversations / month"], ["190", "Countries served"], ["99.98%", "Uptime, last 12 months"]].map(([v, l]) => (
            <div key={l}>
              <div className="text-4xl font-bold tracking-tight">{v}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>

        <div className="mt-16 text-center">
          <Link to="/contact" className="inline-flex h-12 items-center justify-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5">
            Join them — start free
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
