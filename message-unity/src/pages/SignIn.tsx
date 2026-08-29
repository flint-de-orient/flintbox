import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { ShieldCheck, UserCircle2, ArrowRight, Lock } from "lucide-react";

const roles = [
  {
    key: "admin",
    path: "/login/admin",
    title: "Admin Login",
    desc: "Full access to all leads, contacts and settings.",
    icon: ShieldCheck,
    iconClass: "bg-gradient-to-br from-slate-800 to-slate-950 text-white",
    ring: "hover:border-slate-700/40",
  },
  {
    key: "employee",
    path: "/login/employee",
    title: "Employee Login",
    desc: "Access only your assigned conversations and leads.",
    icon: UserCircle2,
    iconClass: "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white",
    ring: "hover:border-emerald-500/50",
  },
];

export default function SignInPage() {
  const navigate = useNavigate();

  // Tell search engines not to index the sign-in page (drops it from
  // Google results and sitelinks). Removed again when leaving the page.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    document.title = "Sign in — FlintBox";
    return () => { document.head.removeChild(meta); };
  }, []);

  return (
    <SiteShell>
      <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center px-3 py-8 sm:px-4 sm:py-16">
        {/* Backdrop */}
        <div className="absolute inset-0 -z-10 bg-aurora opacity-90" aria-hidden />
        <div className="absolute inset-0 -z-10 grid-pattern opacity-[0.3]" aria-hidden />
        <div
          className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
          aria-hidden
        />

        <div className="w-full max-w-md animate-fade-in">
          {/* Brand + heading */}
          <div className="mb-5 flex flex-col items-center gap-2 text-center sm:mb-7 sm:gap-3">
            <img
              src="/image.jpg"
              alt="FlintBox Ai"
              className="h-12 w-12 rounded-2xl object-cover shadow-lg ring-1 ring-black/5"
            />
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Welcome back</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Choose how you'd like to sign in
              </p>
            </div>
          </div>

          {/* Card */}
          <div className="rounded-2xl border border-border bg-card/85 p-2.5 shadow-xl backdrop-blur-sm sm:p-6">
            <div className="flex flex-col gap-2 sm:gap-3">
              {roles.map((r) => (
                <button
                  key={r.key}
                  onClick={() => navigate(r.path)}
                  className={`group flex w-full items-center gap-2.5 rounded-xl border border-border bg-background p-2.5 text-left transition-all hover:-translate-y-0.5 hover:shadow-md sm:gap-4 sm:p-4 ${r.ring}`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg shadow-sm sm:h-11 sm:w-11 sm:rounded-xl ${r.iconClass}`}>
                    <r.icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground sm:text-base">{r.title}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{r.desc}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:h-5 sm:w-5" />
                </button>
              ))}
            </div>
          </div>

          {/* Trust note */}
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            Secured with encrypted, tenant-isolated access
          </p>
        </div>
      </div>
    </SiteShell>
  );
}
