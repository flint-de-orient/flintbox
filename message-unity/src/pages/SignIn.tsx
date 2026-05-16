import { useNavigate, Link } from "react-router-dom";
import { SiteShell } from "@/components/site/SiteShell";
import { MessageCircle, ShieldCheck, UserCircle2, ArrowRight } from "lucide-react";

export default function SignInPage() {
  const navigate = useNavigate();

  return (
    <SiteShell>
      <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-16">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-90" aria-hidden />
        <div className="absolute inset-0 -z-10 grid-pattern opacity-[0.35]" aria-hidden />

        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center gap-3 text-center">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <MessageCircle className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
            <p className="text-sm text-muted-foreground">Choose how you want to sign in</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-8 shadow-md flex flex-col gap-4">

            {/* Admin login */}
            <button
              onClick={() => navigate("/login")}
              className="group flex items-center gap-4 rounded-xl border border-border bg-background px-5 py-4 text-left transition-all hover:border-primary hover:shadow-md"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <p className="text-sm font-semibold">Admin Login</p>
                <p className="text-xs text-muted-foreground">Full access to all leads, contacts and settings</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </button>

            {/* Employee login */}
            <button
              onClick={() => navigate("/login")}
              className="group flex items-center gap-4 rounded-xl border border-border bg-background px-5 py-4 text-left transition-all hover:border-[#10B981] hover:shadow-md"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: "#10B981" }}>
                <UserCircle2 className="h-5 w-5 text-white" />
              </span>
              <div className="flex-1">
                <p className="text-sm font-semibold">Employee Login</p>
                <p className="text-xs text-muted-foreground">Access only your assigned conversations and leads</p>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-[#10B981]" />
            </button>

            <p className="mt-2 text-center text-sm text-muted-foreground">
              Don't have an account?{" "}
              <Link to="/register" className="font-medium text-[#10B981] hover:underline">Start free trial</Link>
            </p>
          </div>
        </div>
      </div>
    </SiteShell>
  );
}
