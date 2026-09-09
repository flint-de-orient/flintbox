import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";

/**
 * Pricing, ported from the standalone flintbox-pricing mock.
 *
 * The mock's layout and Sora headings are kept, but its colours are not: surfaces
 * and text come from the site's theme tokens, and the mock's orange accent is
 * replaced by the FlintBox green, so the section belongs to the rest of the site
 * in both light and dark mode. Everything is scoped under `.fb-pricing` so none
 * of it leaks out. The FAQ block below is unchanged.
 */

const CSS = `
.fb-pricing{
  /* Surfaces, text and borders come from the site's own theme tokens, so this
     section is light by default and turns dark with the rest of the app — no
     seam against the header or the FAQ below in either mode. Only the brand
     accent is the pricing design's own, and it reads on both grounds. */
  --surface:hsl(var(--card));
  --hairline:hsl(var(--border));
  --text:hsl(var(--foreground));
  --text-2:hsl(var(--muted-foreground));
  --text-3:hsl(var(--muted-foreground) / .75);
  --accent:#10B981;
  --accent-tint:rgba(16,185,129,.10);
  /* Deep enough to stay legible on a white card; lightened for dark below. */
  --accent-text:#047857;
  --radius-sm:6px;
  --radius-md:10px;
  background:hsl(var(--background));
  color:var(--text);
  font-family:'Inter',system-ui,sans-serif;
  font-size:15px;
  line-height:1.6;
  -webkit-font-smoothing:antialiased;
}
.dark .fb-pricing{
  --accent-text:#6ee7b7;
}
.fb-pricing .wrap{max-width:1060px;margin:0 auto;padding:72px 24px 96px}

.fb-pricing .head{max-width:560px;margin-bottom:56px}
.fb-pricing .eyebrow{
  font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;
  color:var(--accent);margin-bottom:14px;
}
.fb-pricing h1{
  font-family:'Sora',sans-serif;font-size:40px;font-weight:700;
  line-height:1.15;letter-spacing:-.01em;margin-bottom:14px;color:var(--text);
}
.fb-pricing .head p{color:var(--text-2);font-size:16px}

.fb-pricing .billing{display:flex;align-items:center;gap:12px;margin-bottom:40px}
.fb-pricing .billing .opt{
  font-size:14px;font-weight:500;color:var(--text-3);cursor:pointer;
  background:none;border:none;font-family:inherit;padding:4px 2px;
}
.fb-pricing .billing .opt.active{color:var(--text)}
.fb-pricing .switch{
  width:44px;height:24px;border-radius:999px;border:1px solid var(--hairline);
  background:hsl(var(--muted));position:relative;cursor:pointer;padding:0;
  transition:background .15s ease;
}
.fb-pricing .switch::after{
  content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;
  border-radius:50%;background:var(--text-2);transition:transform .18s ease,background .18s ease;
}
.fb-pricing .switch[aria-checked="true"]{background:var(--accent-tint);border-color:var(--accent)}
.fb-pricing .switch[aria-checked="true"]::after{transform:translateX(20px);background:var(--accent)}
.fb-pricing .switch:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.fb-pricing .save-tag{
  font-size:12px;font-weight:600;color:var(--accent-text);
  background:var(--accent-tint);padding:3px 9px;border-radius:999px;
}

.fb-pricing .plans{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;align-items:stretch}

.fb-pricing .plan{
  background:var(--surface);
  border:1px solid var(--hairline);
  border-radius:var(--radius-md);
  padding:32px 28px;
  display:flex;flex-direction:column;
}
.fb-pricing .plan.featured{
  /* A faint brand-green wash over the card tint, so the highlighted plan lifts off
     the row on a white ground as well as a dark one. */
  background:linear-gradient(rgba(16,185,129,.05),rgba(16,185,129,.05)),var(--surface);
  border-color:var(--accent);
  position:relative;
}
.fb-pricing .badge{
  position:absolute;top:-11px;left:28px;
  background:var(--accent);color:#ffffff;
  font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
  padding:3px 10px;border-radius:999px;
}
.fb-pricing .plan-name{
  font-family:'Sora',sans-serif;font-size:17px;font-weight:600;margin-bottom:4px;color:var(--text);
}
.fb-pricing .plan-for{color:var(--text-3);font-size:13px;margin-bottom:24px;min-height:20px}

.fb-pricing .price{display:flex;align-items:baseline;gap:6px;margin-bottom:4px}
.fb-pricing .price .amount{
  font-family:'Sora',sans-serif;font-size:34px;font-weight:700;letter-spacing:-.01em;
}
.fb-pricing .price .period{color:var(--text-3);font-size:13px}
.fb-pricing .price-note{color:var(--text-3);font-size:12px;margin-bottom:24px;min-height:18px}

.fb-pricing .cta{
  display:block;text-align:center;text-decoration:none;
  font-weight:600;font-size:14px;
  padding:11px 0;border-radius:var(--radius-sm);
  margin-bottom:28px;
  transition:background .15s ease,border-color .15s ease;
}
.fb-pricing .cta.primary{background:var(--accent);color:#ffffff}
.fb-pricing .cta.primary:hover{background:#34d399}
.fb-pricing .cta.ghost{border:1px solid var(--hairline);color:var(--text)}
.fb-pricing .cta.ghost:hover{border-color:var(--text-3)}
.fb-pricing .cta:focus-visible{outline:2px solid var(--accent);outline-offset:2px}

.fb-pricing .features{list-style:none;flex:1;margin:0;padding:0}
.fb-pricing .features li{
  display:flex;gap:10px;align-items:flex-start;
  padding:7px 0;font-size:14px;color:var(--text-2);
}
.fb-pricing .features li strong{color:var(--text);font-weight:600}
.fb-pricing .features li svg{flex:none;margin-top:4px}

.fb-pricing .addon{
  margin-top:22px;padding-top:16px;border-top:1px solid var(--hairline);
  font-size:13px;color:var(--text-3);
}
.fb-pricing .addon b{color:var(--text-2);font-weight:600}

.fb-pricing .onboard{
  margin-top:24px;
  background:var(--surface);
  border:1px solid var(--hairline);
  border-radius:var(--radius-md);
  padding:28px;
  display:grid;grid-template-columns:1fr auto;gap:24px;align-items:center;
}
.fb-pricing .onboard h3{
  font-family:'Sora',sans-serif;font-size:16px;font-weight:600;margin-bottom:6px;color:var(--text);
}
.fb-pricing .onboard h3 .tag{
  font-family:'Inter',sans-serif;font-size:11px;font-weight:600;letter-spacing:.06em;
  text-transform:uppercase;color:var(--accent-text);background:var(--accent-tint);
  padding:3px 9px;border-radius:999px;margin-left:10px;vertical-align:2px;
}
.fb-pricing .onboard p{color:var(--text-2);font-size:14px;max-width:560px}
.fb-pricing .onboard .ob-price{text-align:right}
.fb-pricing .onboard .ob-price .amount{
  font-family:'Sora',sans-serif;font-size:26px;font-weight:700;display:block;
}
.fb-pricing .onboard .ob-price .note{color:var(--text-3);font-size:12px}

.fb-pricing .foot{
  margin-top:48px;color:var(--text-3);font-size:13px;max-width:640px;
}
.fb-pricing .foot a{color:var(--accent-text);text-decoration:none}
.fb-pricing .foot a:hover{text-decoration:underline}

@media (max-width:860px){
  .fb-pricing .onboard{grid-template-columns:1fr}
  .fb-pricing .onboard .ob-price{text-align:left}
  .fb-pricing .plans{grid-template-columns:1fr;max-width:440px}
  .fb-pricing .plan.featured{order:-1}
  .fb-pricing h1{font-size:32px}
  .fb-pricing .wrap{padding:48px 20px 72px}
}
`;

// The brand-green tick that precedes every feature line.
function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M2.5 7.5L5.5 10.5L11.5 3.5" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface Plan {
  name: string;
  for: string;
  /** Enterprise is quote-only, so it has no monthly/yearly split. */
  amount: { monthly: string; yearly: string } | { fixed: string };
  note: { monthly: string; yearly: string };
  cta: { label: string; variant: "primary" | "ghost" };
  features: ReactNode[];
  addon: ReactNode;
  featured?: boolean;
}

const PLANS: Plan[] = [
  {
    name: "Starter",
    for: "For small teams getting started with AI",
    amount: { monthly: "₹5,999", yearly: "₹4,799" },
    note: { monthly: "Billed monthly", yearly: "₹57,590 billed yearly — 20% off" },
    cta: { label: "Start with Starter", variant: "ghost" },
    features: [
      <><strong>2,000</strong> AI triggers / month</>,
      <>Up to <strong>3 users</strong> included</>,
      <>WhatsApp CRM &amp; automation</>,
      <>Email support</>,
    ],
    addon: <>Additional user — <b>₹999 / month</b></>,
  },
  {
    name: "Premium",
    for: "For growing teams that run on automation",
    amount: { monthly: "₹15,999", yearly: "₹12,799" },
    note: { monthly: "Billed monthly", yearly: "₹1,53,590 billed yearly — 20% off" },
    cta: { label: "Start with Premium", variant: "primary" },
    features: [
      <><strong>6,000</strong> AI triggers / month</>,
      <>Up to <strong>5 users</strong> included</>,
      <>Everything in Starter</>,
      <>Priority support</>,
    ],
    addon: <>Additional user — <b>₹1,299 / month</b></>,
    featured: true,
  },
  {
    name: "Enterprise",
    for: "For large teams with custom requirements",
    amount: { fixed: "Custom" },
    note: {
      monthly: "Tailored to your volume and workflows",
      yearly: "Tailored to your volume — yearly discounts apply",
    },
    cta: { label: "Contact sales team", variant: "ghost" },
    features: [
      <>Custom AI trigger volume</>,
      <>Unlimited users</>,
      <>Dedicated account manager</>,
      <>Custom integrations &amp; onboarding</>,
    ],
    addon: <>Flexible billing — annual &amp; volume discounts</>,
  },
];

export default function PricingPage() {
  const [yearly, setYearly] = useState(false);
  const period = yearly ? "yearly" : "monthly";

  return (
    <SiteShell>
      <style>{CSS}</style>

      <div className="fb-pricing">
        <main className="wrap">
          <header className="head">
            <p className="eyebrow">Pricing</p>
            <h1>Pay for what your team actually uses</h1>
            <p>
              Every plan includes the full FlintBox CRM, WhatsApp automation, and AI-powered
              conversations. Scale triggers and seats as you grow.
            </p>
          </header>

          <div className="billing" role="group" aria-label="Billing period">
            <button className={`opt${yearly ? "" : " active"}`} onClick={() => setYearly(false)}>
              Monthly
            </button>
            <button
              className="switch"
              role="switch"
              aria-checked={yearly}
              aria-label="Toggle yearly billing"
              onClick={() => setYearly((v) => !v)}
            />
            <button className={`opt${yearly ? " active" : ""}`} onClick={() => setYearly(true)}>
              Yearly
            </button>
            <span className="save-tag">Save 20%</span>
          </div>

          <section className="plans" aria-label="Pricing plans">
            {PLANS.map((p) => (
              <article key={p.name} className={`plan${p.featured ? " featured" : ""}`}>
                {p.featured && <span className="badge">Most popular</span>}
                <h2 className="plan-name">{p.name}</h2>
                <p className="plan-for">{p.for}</p>

                <div className="price">
                  <span className="amount">
                    {"fixed" in p.amount ? p.amount.fixed : p.amount[period]}
                  </span>
                  {!("fixed" in p.amount) && <span className="period">/month</span>}
                </div>
                <p className="price-note">{p.note[period]}</p>

                <Link to="/contact" className={`cta ${p.cta.variant}`}>
                  {p.cta.label}
                </Link>

                <ul className="features">
                  {p.features.map((f, i) => (
                    <li key={i}><Tick /><span>{f}</span></li>
                  ))}
                </ul>

                <p className="addon">{p.addon}</p>
              </article>
            ))}
          </section>

          <section className="onboard" aria-label="Onboarding">
            <div>
              <h3>
                Launch Setup <span className="tag">One-time · All plans</span>
              </h3>
              <p>
                Go live in days, not weeks. Our team connects every lead source you use — Meta
                &amp; Google ads, email, website forms and more — directly into FlintBox, so leads
                start flowing into your CRM from day one.
              </p>
            </div>
            <div className="ob-price">
              <span className="amount">₹5,999</span>
              <span className="note">One-time, fixed for every plan</span>
            </div>
          </section>

          <p className="foot">
            All prices exclusive of GST. A one-time Launch Setup fee of ₹5,999 applies to every
            plan. Yearly plans are billed upfront at a 20% discount. AI triggers reset monthly and
            do not roll over. Need help choosing? <Link to="/contact">Talk to our team</Link>.
          </p>
        </main>
      </div>

      {/* ── Unchanged from here down ────────────────────────────────────────── */}
      <section className="container-page pb-24 pt-16">
        <div className="grid gap-8 rounded-2xl border border-border bg-muted/30 p-10 md:grid-cols-2">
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
