import { useState, useEffect } from "react";
import { Trash2 } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel, channelMeta } from "@/data/mockLeads";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface Employee { _id: string; name: string; email: string; }

const API = "/api-backend";
const channels: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

export default function Settings() {
  const [name, setName]       = useState("");
  const [email, setEmail]     = useState("");
  const [role, setRole]       = useState("Admin");
  const [avatarColor]         = useState("from-violet-400 to-fuchsia-500");
  const [saving, setSaving]   = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empName, setEmpName]     = useState("");
  const [empEmail, setEmpEmail]   = useState("");
  const [empPass, setEmpPass]     = useState("");
  const [empSaving, setEmpSaving] = useState(false);
  const isAdmin = (localStorage.getItem("userRole") ?? "Admin") === "Admin";
  const [connected, setConnected] = useState<Record<Channel, boolean>>({
    whatsapp: true, facebook: true, instagram: false, email: true,
  });

  useEffect(() => {
    if (isAdmin) {
      fetch(`${API}/profile/employees`)
        .then((r) => r.json())
        .then((data) => Array.isArray(data) && setEmployees(data))
        .catch(() => {});
    }
  }, [isAdmin]);

  useEffect(() => {
    fetch(`${API}/profile`)
      .then((r) => r.json())
      .then((data) => {
        setName(data.name ?? "");
        setEmail(data.email ?? "");
        setRole(data.role ?? "Admin");
      })
      .catch(() => toast.error("Failed to load profile"));
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Profile updated successfully");
        window.dispatchEvent(new Event("focus")); // trigger sidebar refresh
      } else {
        toast.error(data.error ?? "Failed to update profile");
      }
    } catch {
      toast.error("Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
    <div className="mx-auto max-w-3xl space-y-8 p-4 md:p-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your profile, channels and notifications.</p>
      </header>

      {/* Profile */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-elegant">
        <h2 className="text-lg font-semibold">Profile</h2>
        <div className="mt-4 flex items-center gap-4">
          <Avatar name={name || "?"} color={avatarColor} size={64} />
          <div>
            <p className="font-semibold">{name}</p>
            <p className="text-sm text-muted-foreground">{role} · {email}</p>
          </div>
        </div>
        <form onSubmit={saveProfile} className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="name">Full name</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="submit"
              disabled={saving}
              className="text-white hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </section>

      {/* Channel integrations */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-elegant">
        <h2 className="text-lg font-semibold">Channel integrations</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect your business accounts to sync leads automatically.
        </p>
        <ul className="mt-4 divide-y divide-border">
          {channels.map((c) => {
            const meta = channelMeta[c];
            const isOn = connected[c];
            return (
              <li key={c} className="flex items-center justify-between gap-4 py-4">
                <div className="flex items-center gap-3">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", meta.bg)}>
                    <ChannelIcon channel={c} className={cn("h-5 w-5", meta.color)} />
                  </span>
                  <div>
                    <p className="font-semibold">{meta.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {isOn ? "Connected and syncing" : "Not connected"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {isOn && <Badge variant="secondary" className="hidden sm:inline-flex">Active</Badge>}
                  <Switch
                    checked={isOn}
                    onCheckedChange={(v) => {
                      setConnected((prev) => ({ ...prev, [c]: v }));
                      toast.success(`${meta.label} ${v ? "connected" : "disconnected"}`);
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Employee Management — admin only */}
      {isAdmin && (
        <section className="rounded-xl border border-border bg-card p-6 shadow-elegant">
          <h2 className="text-lg font-semibold">Employee Accounts</h2>
          <p className="mt-1 text-sm text-muted-foreground">Create employee logins and assign them to leads in Contacts.</p>

          {/* Existing employees */}
          {employees.length > 0 && (
            <ul className="mt-4 divide-y divide-border">
              {employees.map((emp) => (
                <li key={emp._id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={emp.name} color="from-sky-400 to-indigo-500" size={36} />
                    <div>
                      <p className="text-sm font-semibold">{emp.name}</p>
                      <p className="text-xs text-muted-foreground">{emp.email}</p>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                    onClick={async () => {
                      await fetch(`${API}/profile/employees/${emp._id}`, { method: "DELETE" });
                      setEmployees((prev) => prev.filter((e) => e._id !== emp._id));
                      toast.success("Employee removed");
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {/* Add new employee */}
          <form
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setEmpSaving(true);
              try {
                const res  = await fetch(`${API}/profile/employees`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: empName, email: empEmail, password: empPass }),
                });
                const data = await res.json();
                if (!res.ok) { toast.error(data.error ?? "Failed"); return; }
                setEmployees((prev) => [...prev, data.data]);
                setEmpName(""); setEmpEmail(""); setEmpPass("");
                toast.success("Employee created");
              } catch { toast.error("Failed to create employee"); }
              finally { setEmpSaving(false); }
            }}
          >
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder="Jane Doe" required />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} placeholder="jane@company.com" required />
            </div>
            <div className="space-y-1">
              <Label>Password</Label>
              <Input type="password" value={empPass} onChange={(e) => setEmpPass(e.target.value)} placeholder="••••••••" required />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={empSaving} className="text-white hover:opacity-90" style={{ backgroundColor: "#062127" }}>
                {empSaving ? "Creating…" : "Add Employee"}
              </Button>
            </div>
          </form>
        </section>
      )}

      {/* Notifications */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-elegant">
        <h2 className="text-lg font-semibold">Notifications</h2>
        <ul className="mt-4 space-y-4">
          {[
            { id: "n1", label: "Email me when a new lead arrives", def: true },
            { id: "n2", label: "Desktop push for assigned conversations", def: true },
            { id: "n3", label: "Weekly performance digest", def: false },
          ].map((n) => (
            <li key={n.id} className="flex items-center justify-between">
              <Label htmlFor={n.id} className="text-sm font-normal">{n.label}</Label>
              <Switch id={n.id} defaultChecked={n.def} />
            </li>
          ))}
        </ul>
      </section>
    </div>
    </div>
  );
}
