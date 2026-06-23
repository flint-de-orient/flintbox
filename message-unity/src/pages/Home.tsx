import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MeshGradient } from "@paper-design/shaders-react";
import { SiteShell } from "@/components/site/SiteShell";
import { ProductMock } from "@/components/site/ProductMock";
import {
  ArrowRight, MessageSquare, Mail, Instagram, Facebook, Sparkles, Workflow,
  ShieldCheck, Zap, Users, BarChart3, Check, Star,
} from "lucide-react";

export default function HomePage() {
  return (
    <SiteShell>
      <Hero />
      <LogoStrip />
      <FeatureGrid />
      <ChannelsBand />
      <WorkflowSection />
      <Metrics />
      <Testimonial />
      <CTA />
    </SiteShell>
  );
}

function Hero() {
  const [size, setSize] = useState({ width: 1920, height: 1080 });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const update = () =>
      setSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return (
    <section className="relative isolate overflow-hidden">
      <div
        className="absolute inset-0 z-0"
        aria-hidden
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 55%, rgba(0,0,0,0.6) 80%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, black 0%, black 55%, rgba(0,0,0,0.6) 80%, transparent 100%)",
        }}
      >
        {mounted && (
          <MeshGradient
            width={size.width}
            height={size.height}
            colors={["#062127", "#0d6270", "#10B981", "#6ee7b7", "#a7f3d0", "#F8FAFC"]}
            distortion={0.8}
            swirl={0.55}
            grainMixer={0}
            grainOverlay={0}
            speed={0.38}
            offsetX={0.08}
          />
        )}
        <div className="absolute inset-0 bg-background/60 dark:bg-background/70" />
        <div className="absolute inset-0 grid-pattern opacity-[0.15]" />
      </div>
      {/* Soft emerald glow behind the headline */}
      <div
        className="pointer-events-none absolute left-1/2 top-24 z-0 h-72 w-[36rem] max-w-[90vw] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-40"
        aria-hidden
        style={{
          background:
            "linear-gradient(to bottom, transparent 0%, hsl(var(--muted) / 0.6) 70%, hsl(var(--muted)) 100%)",
        }}
      />
      <div className="container-page relative z-10 pt-16 pb-20 sm:pt-24 sm:pb-24 lg:pt-32 lg:pb-32">
        <div className="mx-auto max-w-3xl text-center animate-fade-in">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/80 px-3 py-1.5 text-[11px] font-medium text-foreground/80 shadow-sm backdrop-blur sm:px-3.5 sm:text-xs">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
            </span>
            New · AI replies trained on your past conversations
          </span>
          <h1 className="mt-6 text-balance text-4xl font-bold leading-[1.07] tracking-tight sm:mt-7 sm:text-5xl sm:leading-[1.04] md:text-6xl lg:text-[4.5rem]">
            One inbox for <span className="text-gradient">every conversation</span> your team has.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-foreground/70 sm:mt-6 sm:text-lg md:text-xl">
            FlintBox brings WhatsApp, Instagram, Facebook and Email into a single workspace — so every lead gets answered in minutes, not days.
          </p>

          {/* Channel chips */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
            {[
              { Icon: MessageSquare, label: "WhatsApp" },
              { Icon: Instagram, label: "Instagram" },
              { Icon: Facebook, label: "Facebook" },
              { Icon: Mail, label: "Email" },
            ].map(({ Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-foreground/70 backdrop-blur"
              >
                <Icon className="h-3.5 w-3.5 text-primary" />
                {label}
              </span>
            ))}
          </div>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/contact"
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-glow transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            >
              Start free trial
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/product"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card/70 px-7 text-sm font-semibold text-foreground backdrop-blur transition-colors hover:border-primary hover:text-primary"
            >
              See the product
            </Link>
          </div>

          {/* Social proof */}
          <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row sm:gap-4">
            <div className="flex items-center gap-1.5 text-sm text-foreground/70">
              <span className="flex">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
                ))}
              </span>
              <span>Loved by <strong className="font-semibold text-foreground">2,400+</strong> teams</span>
            </div>
          </div>
        </div>

        <LogoMarquee />

        <div className="mx-auto mt-16 max-w-6xl">
          <div className="rounded-2xl border border-border/60 bg-card/40 p-1.5 shadow-2xl backdrop-blur-sm">
            <ProductMock />
          </div>
        </div>
      </div>
    </section>
  );
}

function LogoMarquee() {
  const logos = [
    { src: "/easymakan_logo.png", alt: "Easymakan" },
    { src: "/packhill_logo.jfif", alt: "Packhill" },
    { src: "/nawjanlogo.png", alt: "Nawjan" },
    { src: "/aponjon_logo.png", alt: "Aponjon" },
    { src: "/easydecor_logo.png", alt: "Easydecor" },
  ];
  // One "half" repeats the logos enough times to overflow the container width,
  // then the half is duplicated so the -50% translate loops with no gap or jump.
  const half = Array.from({ length: 4 }).flatMap(() => logos);
  const track = [...half, ...half];

  return (
    <div
      className="group relative mx-auto mt-10 w-full max-w-5xl overflow-hidden rounded-2xl bg-white sm:mt-14"
      style={{
        WebkitMaskImage:
          "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
        maskImage:
          "linear-gradient(to right, transparent, black 12%, black 88%, transparent)",
      }}
      aria-label="Trusted companies"
    >
      <div className="flex w-max animate-marquee items-center gap-8 py-4 sm:gap-12 lg:gap-16">
        {track.map((logo, i) => (
          <img
            key={i}
            src={logo.src}
            alt={logo.alt}
            className="h-8 w-auto shrink-0 object-contain grayscale transition-all hover:grayscale-0 sm:h-10 lg:h-12"
            loading="lazy"
          />
        ))}
      </div>
    </div>
  );
}

function LogoStrip() {
  const logos = ["NORTHWIND", "ATLAS REALTY", "MERIDIAN", "OAK & PINE", "VANTAGE", "HALCYON"];
  return (
    <section className="border-b border-border/60 bg-muted/40">
      <div className="container-page py-10">
        <p className="mb-6 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Trusted by 2,400+ teams worldwide
        </p>
        <div className="grid grid-cols-2 items-center gap-x-8 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
          {logos.map((l) => (
            <div key={l} className="text-center text-sm font-semibold tracking-[0.2em] text-muted-foreground/70">
              {l}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const features = [
  { icon: Workflow, title: "Unified inbox", body: "Every channel — WhatsApp, IG, FB, Email — in one threaded view with full lead context." },
  { icon: Zap, title: "Real-time sync", body: "Messages stream in instantly via Socket.IO. No refreshing, no missed leads." },
  { icon: Sparkles, title: "AI smart replies", body: "Suggested responses trained on your team's voice, tone and historical wins." },
  { icon: Users, title: "Shared assignments", body: "Route conversations to the right rep with tags, notes and round-robin rules." },
  { icon: BarChart3, title: "Pipeline insight", body: "Track response time, qualified leads and conversion across every channel." },
  { icon: ShieldCheck, title: "Enterprise-grade", body: "SOC 2 in progress. Encrypted at rest. Granular permissions and audit trails." },
];

function FeatureGrid() {
  return (
    <section className="container-page py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-4xl font-bold tracking-tight md:text-5xl">
          Built for the way modern teams sell.
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">
          Stop copy-pasting between five tabs. FlintBox gives every rep a calm, complete view of the customer.
        </p>
      </div>
      <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3">
        {features.map((f) => (
          <div key={f.title} className="group flex flex-col gap-3 bg-card p-7 transition-colors hover:bg-muted/50">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-green-50 text-green-600">
              <f.icon className="h-5 w-5" />
            </span>
            <h3 className="text-lg font-bold">{f.title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const channels = [
  { icon: MessageSquare, name: "WhatsApp", color: "#10B981", desc: "Real-time chat, media, voice notes — natively rendered." },
  { icon: Instagram, name: "Instagram", color: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)", desc: "DMs and story replies routed to the right rep." },
  { icon: Facebook, name: "Facebook", color: "#3B82F6", desc: "Messenger and lead forms unified into one thread." },
  { icon: Mail, name: "Email", color: "#062127", desc: "Send rich HTML or plain replies — full thread history." },
];

function ChannelsBand() {
  return (
    <section className="bg-muted/30 py-24">
      <div className="container-page">
        <div className="grid items-end gap-8 md:grid-cols-2">
          <div>
            <p className="text-sm font-medium uppercase tracking-wider text-green-600">Every channel</p>
            <h2 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">
              Connect the apps your customers already live in.
            </h2>
          </div>
          <p className="text-lg text-muted-foreground md:text-right">
            One-click integrations. No webhooks to wire. Your team sees every lead the moment it lands.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {channels.map((c) => (
            <div key={c.name} className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-1 hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: c.color }}>
                  <c.icon className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
              </div>
              <h3 className="mt-5 text-lg font-bold">{c.name}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{c.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const steps = [
  { n: "01", title: "Connect channels", body: "OAuth into WhatsApp Business, Meta, and your email provider in under 4 minutes." },
  { n: "02", title: "Route & assign", body: "Set rules to send leads to the right team, region or product specialist automatically." },
  { n: "03", title: "Reply & close", body: "Use AI suggestions, saved templates and shared notes to move deals forward — together." },
];

function WorkflowSection() {
  return (
    <section className="container-page py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-medium uppercase tracking-wider text-green-600">How it works</p>
        <h2 className="mt-3 text-4xl font-bold tracking-tight md:text-5xl">From scattered to shipped in three steps.</h2>
      </div>
      <div className="mt-14 grid gap-8 md:grid-cols-3">
        {steps.map((s) => (
          <div key={s.n} className="relative rounded-2xl border border-border bg-card p-8 shadow-sm">
            <span className="text-xs font-mono font-semibold tracking-widest text-green-600">{s.n}</span>
            <h3 className="mt-3 text-xl font-bold">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Metrics() {
  const stats = [
    { v: "3.2×", l: "faster first response" },
    { v: "94%", l: "of leads replied within 5 min" },
    { v: "+38%", l: "average conversion lift" },
    { v: "12 hrs", l: "saved per rep, per week" },
  ];
  return (
    <section className="border-y border-border/60 bg-primary text-primary-foreground">
      <div className="container-page grid gap-10 py-20 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.l}>
            <div className="text-5xl font-bold tracking-tight">{s.v}</div>
            <div className="mt-2 text-sm opacity-70">{s.l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Testimonial() {
  return (
    <section className="container-page py-24">
      <div className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-medium uppercase tracking-wider text-green-600">Customer story</p>
        <blockquote className="mt-6 text-3xl font-bold leading-snug tracking-tight md:text-4xl">
          "We replaced four tools with FlintBox. Our team replies in minutes now, and we've doubled the deals our agents close every month."
        </blockquote>
        <div className="mt-8 flex items-center justify-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">PS</span>
          <div className="text-left">
            <div className="text-sm font-semibold">Priya Sharma</div>
            <div className="text-xs text-muted-foreground">Head of Sales, Atlas Realty</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="container-page pb-24">
      <div className="relative overflow-hidden rounded-3xl bg-primary px-8 py-16 text-center shadow-lg md:px-16 md:py-20">
        <div className="absolute inset-0 -z-0 opacity-30 mix-blend-overlay" style={{ backgroundImage: "radial-gradient(60% 100% at 50% 0%, white, transparent)" }} />
        <h2 className="relative text-4xl font-bold tracking-tight text-primary-foreground md:text-5xl">
          Calm your inbox. Close more deals.
        </h2>
        <p className="relative mx-auto mt-4 max-w-xl text-lg text-primary-foreground/85">
          Set up FlintBox in under 10 minutes. Free for 14 days, no credit card required.
        </p>
        <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to="/contact" className="inline-flex h-12 items-center justify-center rounded-lg bg-green-500 px-6 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5">
            Start free trial
          </Link>
          <Link to="/pricing" className="inline-flex h-12 items-center justify-center rounded-lg border border-primary-foreground/30 bg-transparent px-6 text-sm font-medium text-primary-foreground hover:bg-primary-foreground/10">
            See pricing
          </Link>
        </div>
        <ul className="relative mx-auto mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-primary-foreground/85">
          {["No credit card", "Cancel anytime", "Onboarding included"].map((x) => (
            <li key={x} className="inline-flex items-center gap-1.5"><Check className="h-4 w-4" />{x}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
