import { useNavigate, Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { ShieldCheck, UserCircle2, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/ThemeToggle";
import { toast } from "sonner";

const API = "/api-backend";

export type LoginRole = "Admin" | "employee";

// One page per role. The copy, the icon and the landing page differ, but the
// credentials themselves are checked the same way — the server decides whether
// the account matches the door it came through.
const ROLE_UI: Record<LoginRole, { title: string; blurb: string; icon: typeof ShieldCheck; iconClass: string }> = {
  Admin: {
    title: "Admin sign in",
    blurb: "Full access to all leads, contacts and settings.",
    icon: ShieldCheck,
    iconClass: "bg-gradient-to-br from-slate-800 to-slate-950 text-white",
  },
  employee: {
    title: "Employee sign in",
    blurb: "Access your assigned conversations and leads.",
    icon: UserCircle2,
    iconClass: "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white",
  },
};

export default function Login({ role }: { role?: LoginRole }) {
  const navigate = useNavigate();
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);
  const ui = role ? ROLE_UI[role] : null;

  // Keep the credentials page out of search results and sitelinks.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    document.title = ui ? `${ui.title} — FlintBox` : "Log in — FlintBox";
    return () => { document.head.removeChild(meta); };
  }, [ui]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res  = await fetch(`${API}/profile/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // role is only sent from the per-role pages; /login stays neutral so an
        // existing bookmark keeps working exactly as before.
        body: JSON.stringify(role ? { email, password, role } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Invalid credentials");
        return;
      }
      localStorage.clear();
      localStorage.setItem("auth", "true");
      localStorage.setItem("token", data.token);
      localStorage.setItem("userId", data.data._id);
      localStorage.setItem("userName", data.data.name);
      localStorage.setItem("userRole", data.data.role);
      localStorage.setItem("tenantId", data.data.tenant_id);
      localStorage.setItem("tenantSlug", data.data.tenant_slug);
      // Decides which interface this client gets (see lib/tenant.ts).
      localStorage.setItem("tenantCategory", data.data.tenant_category ?? "college");
      // Where this client's outbound WhatsApp goes (see lib/tenant.ts).
      localStorage.setItem("tenantWebhook", data.data.tenant_webhook ?? "");
      toast.success("Welcome back!");
      // Land where the account can actually work: employees have no dashboard.
      navigate(data.data.role === "Admin" ? "/dashboard" : "/inbox");
    } catch {
      toast.error("Could not reach server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-background bg-aurora">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-12">
        <a href="/" className="mb-10 self-start">
          <Logo variant="page" />
        </a>

        <div className="rounded-xl border border-border bg-card p-8 shadow-elevated animate-fade-in">
          {ui ? (
            <div className="flex items-center gap-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${ui.iconClass}`}>
                <ui.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold tracking-tight">{ui.title}</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">{ui.blurb}</p>
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-tight">Sign in to FlintBox</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Manage every lead from one beautiful inbox.
              </p>
            </>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="h-11 w-full text-white shadow-glow hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          {ui && (
            <Link
              to="/signin"
              className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Choose a different login
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
