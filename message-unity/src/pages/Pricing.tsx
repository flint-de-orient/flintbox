import { Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { Check, Sparkles } from "lucide-react";

const tiers = [
  {
    name: "Starter", price: "$0", cadence: "free forever",
    blurb: "For solo operators getting started.",
    features: ["1 user", "2 channels", "100 conversations / mo", "Community support"],
    cta: "Start free", highlight: false,
  },
  {
    name: "Team", price: "$49", cadence: "/ user / month",
    blurb: "For growing teams that close every lead.",
    features: ["Unlimited channels", "AI smart replies", "Routing rules & shared notes", "Priority support", "Public scheduling page"],
    cta: "Start 14-day trial", highlight: true,
  },
  {
    name: "Business", price: "Custom", cadence: "talk to sales",
    blurb: "For large orgs with security & scale needs.",
    features: ["SSO & SCIM", "Dedicated CSM", "SLA & data residency", "Custom integrations", "Audit log & granular roles"],
    cta: "Contact sales", highlight: false,
  },
];

export default function PricingPage() {
  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-70" aria-hidden />
        <div className="container-page py-20 text-center">
          <p className="text-sm font-medium uppercase tracking-wider text-green-600">Pricing</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-balance text-5xl font-bold tracking-tight md:text-6xl">Simple pricing. Real value.</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
            Start free. Upgrade when your team is ready. No per-message fees, no hidden seats.
          </p>
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="grid gap-6 md:grid-cols-3">
          {tiers.map((t) => (
            <div key={t.name} className={`relative flex flex-col rounded-2xl border p-8 ${t.highlight ? "border-primary/40 bg-card shadow-lg ring-1 ring-primary/20" : "border-border bg-card shadow-sm"}`}>
              {t.highlight && (
                <span className="absolute -top-3 right-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground shadow-sm">
                  <Sparkles className="h-3 w-3" /> Most popular
                </span>
              )}
              <h3 className="text-lg font-bold">{t.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t.blurb}</p>
              <div className="mt-6 flex items-baseline gap-2">
                <span className="text-5xl font-bold tracking-tight">{t.price}</span>
                <span className="text-sm text-muted-foreground">{t.cadence}</span>
              </div>
              <ul className="mt-6 space-y-3 text-sm">
                {t.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 text-green-500" /> {f}
                  </li>
                ))}
              </ul>
              <Link
                to="/contact"
                className={`mt-8 inline-flex h-11 items-center justify-center rounded-lg px-5 text-sm font-medium transition-all duration-200 ${t.highlight ? "bg-primary text-primary-foreground hover:-translate-y-0.5" : "border border-primary bg-transparent text-primary hover:bg-primary hover:text-primary-foreground"}`}
              >
                {t.cta}
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-20 grid gap-8 rounded-2xl border border-border bg-muted/30 p-10 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Frequently asked</h2>
            <p className="mt-2 text-sm text-muted-foreground">Have a different question? <Link to="/contact" className="text-blue-600 underline-offset-4 hover:underline">Talk to us</Link>.</p>
          </div>
          <dl className="space-y-5">
            {[
              ["Is there a free trial?", "Yes — every paid plan includes a 14-day free trial. No card required."],
              ["Do you charge per message?", "No. Pricing is per user. Use as many channels and messages as you need."],
              ["Can I switch plans later?", "Anytime, prorated to the day. Upgrade or downgrade in one click."],
              ["What's your refund policy?", "Cancel anytime. We'll refund the unused portion of your annual plan."],
            ].map(([q, a]) => (
              <div key={q}>
                <dt className="text-sm font-semibold">{q}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{a}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </SiteShell>
  );
}
