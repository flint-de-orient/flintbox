import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { Trash2, Camera } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleSwitch } from "@/components/ToggleSwitch";
import { ChannelIcon } from "@/components/ChannelIcon";
import { Channel, channelMeta } from "@/data/mockLeads";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface Employee { _id: string; name: string; email: string; }

const API = "/api-backend";
const channels: Channel[] = ["whatsapp", "facebook", "instagram", "email"];

const NOTIFICATIONS = [
  { id: "n1", label: "Email me when a new lead arrives", def: true },
  { id: "n2", label: "Desktop push for assigned conversations", def: true },
  { id: "n3", label: "Weekly performance digest", def: false },
];

// Downscale a chosen image to a small square-ish JPEG data URL so it stays tiny in the DB.
function resizeImage(file: File, max = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("no canvas context"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Settings() {
  const navigate = useNavigate();
  const [name, setName]       = useState("");
  const [email, setEmail]     = useState("");
  const [role, setRole]       = useState("Admin");
  const [avatarColor]         = useState("from-violet-400 to-fuchsia-500");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [saving, setSaving]   = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empName, setEmpName]     = useState("");
  const [empEmail, setEmpEmail]   = useState("");
  const [empPass, setEmpPass]     = useState("");
  const [empSaving, setEmpSaving] = useState(false);
  const isAdmin = (localStorage.getItem("userRole") ?? "Admin") === "Admin";
  // The toggle is controlled, so these rows need real state (they were
  // uncontrolled defaultChecked switches before).
  const [notifs, setNotifs] = useState<Record<string, boolean>>(
    Object.fromEntries(NOTIFICATIONS.map((n) => [n.id, n.def]))
  );
  // Theme lives here now — it was removed from the app header.
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const isDark = mounted && (resolvedTheme ?? theme) === "dark";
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
        setAvatarUrl(data.avatarUrl ?? "");
      })
      .catch(() => toast.error("Failed to load profile"));
  }, []);

  const handleLogout = () => {
    localStorage.clear();
    navigate("/signin");
  };

  const onPickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error("Please choose an image file"); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image too large (max 5MB)"); return; }
    try {
      const dataUrl = await resizeImage(file, 256);
      setAvatarUrl(dataUrl);
      toast.success("Photo selected — click “Save changes” to update");
    } catch {
      toast.error("Couldn't process that image");
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, avatarUrl }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Profile updated successfully");
        // Instantly update the sidebar avatar/name, plus refresh counts.
        window.dispatchEvent(new CustomEvent("profile-updated", { detail: { name, email, avatarUrl } }));
        window.dispatchEvent(new Event("focus"));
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
      <section className="rounded-xl border border-border bg-card p-4 shadow-elegant sm:p-6">
        <h2 className="text-lg font-semibold">Profile</h2>
        <div className="mt-4 flex items-center gap-4">
          <div className="relative">
            <Avatar name={name || "?"} color={avatarColor} size={64} src={avatarUrl || undefined} />
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickPhoto} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title={avatarUrl ? "Change photo" : "Upload photo"}
              aria-label={avatarUrl ? "Change photo" : "Upload photo"}
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-card text-white shadow transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <p className="break-words font-semibold">{name}</p>
            <p className="break-all text-sm text-muted-foreground">{role} · {email}</p>
            {avatarUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-1 h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                onClick={() => setAvatarUrl("")}
              >
                Remove photo
              </Button>
            )}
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
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button
              type="submit"
              disabled={saving}
              className="text-white hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              {saving ? "Saving…" : "Save changes"}
            </Button>
            <Button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="text-white hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              Log out
            </Button>
          </div>
        </form>
      </section>

      {/* Channel integrations */}
      <section className="rounded-xl border border-border bg-card p-4 shadow-elegant sm:p-6">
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
                  <ToggleSwitch
                    size="sm"
                    checked={isOn}
                    aria-label={`${meta.label} integration`}
                    onChange={(v) => {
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
        <section className="rounded-xl border border-border bg-card p-4 shadow-elegant sm:p-6">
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

      {/* Appearance — the only place the theme can be changed. */}
      <section className="rounded-xl border border-border bg-card p-4 shadow-elegant sm:p-6">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm">Dark mode</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isDark ? "Using the dark theme." : "Using the light theme."} Saved on this device.
            </p>
          </div>
          {/* next-themes resolves the stored preference on the client, so the
              switch stays disabled until then to avoid a wrong first paint. */}
          <ToggleSwitch
            size="sm"
            checked={isDark}
            disabled={!mounted}
            onChange={(on) => setTheme(on ? "dark" : "light")}
            aria-label="Dark mode"
          />
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-xl border border-border bg-card p-4 shadow-elegant sm:p-6">
        <h2 className="text-lg font-semibold">Notifications</h2>
        <ul className="mt-4 space-y-4">
          {NOTIFICATIONS.map((n) => (
            <li key={n.id} className="flex items-center justify-between gap-4">
              <p className="text-sm">{n.label}</p>
              <ToggleSwitch
                size="sm"
                checked={notifs[n.id]}
                aria-label={n.label}
                onChange={(v) => setNotifs((prev) => ({ ...prev, [n.id]: v }))}
              />
            </li>
          ))}
        </ul>
      </section>

      {/* Confirm before signing out */}
      <Dialog open={confirmLogout} onOpenChange={setConfirmLogout}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="pr-[56px]">Are you sure you want to log out?</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmLogout(false)}>
              No
            </Button>
            <Button
              type="button"
              onClick={handleLogout}
              className="text-white hover:opacity-90"
              style={{ backgroundColor: "#062127" }}
            >
              Yes, log out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </div>
  );
}
