import { SiteShell } from "@/components/site/SiteShell";

const values = [
  { t: "Craft over volume", d: "We ship fewer features, polished. Every pixel earns its place." },
  { t: "Calm by default", d: "Software should reduce stress, not add to it. Clarity is a feature." },
  { t: "Customer obsession", d: "We talk to users every week. Their words shape the roadmap." },
  { t: "Trust, end-to-end", d: "Security and privacy aren't checkboxes — they're the foundation." },
];

const team = [
  { n: "Sabir Ali Mollah", r: "Co-founder & CEO", c: "#062127", img: "/7.jpeg" },
  { n: "MD Salman Shah", r: "Co-founder & CTO", c: "#10B981", img: "/8.jpeg" },
  { n: "Sayantan Dhara", r: "Head of Design", c: "#3B82F6", img: "/9.jpeg" },
  { n: "Sandip Mandal", r: "Head of Customer", c: "#4d8a9b", img: "/10.jpeg" },
];

export default function AboutPage() {
  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-70" aria-hidden />
        <div className="container-page py-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-medium uppercase tracking-wider text-green-600">About</p>
            <h1 className="mt-3 text-balance text-5xl font-bold tracking-tight md:text-6xl">
              We're building the workspace customer-facing teams deserve.
            </h1>
            <p className="mt-5 text-lg text-muted-foreground">
              FlintBox started with a simple frustration — switching between five tools to answer one customer. We're a small team in Stockholm and Bengaluru, building software with the craft of a furniture maker.
            </p>
          </div>
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="grid gap-12 md:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">Our mission</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Help every team — from a two-person agency to a global brand — give every customer a fast, human, complete answer. No matter the channel.
            </p>
            <p className="mt-4 text-lg text-muted-foreground">
              We believe great software should feel like a great room: spacious, considered, and quiet enough to think in.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {values.map((v) => (
              <div key={v.t} className="rounded-2xl border border-border bg-card p-6 shadow-sm">
                <h3 className="text-base font-bold">{v.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{v.d}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-24">
          <h2 className="text-3xl font-bold tracking-tight">The team</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {team.map((p) => (
              <div key={p.n} className="rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
                {p.img ? (
                  <img src={p.img} alt={p.n} className="mx-auto h-28 w-28 rounded-full object-cover object-top" />
                ) : (
                  <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-full text-lg font-semibold text-white" style={{ backgroundColor: p.c }}>
                    {p.n.split(" ").map((x) => x[0]).join("")}
                  </span>
                )}
                <h3 className="mt-4 text-base font-bold">{p.n}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{p.r}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
