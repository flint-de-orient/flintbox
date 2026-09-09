import { useState } from "react";
import { User, Phone, Calendar, Clock, ArrowRight, MapPin, Star, CheckCircle, Building2, ChevronDown } from "lucide-react";
import { tenantConfig } from "@/lib/tenant";

const BRAND = "#10B981";       // secondary / emerald — accent color
const BRAND_LIGHT = "#34d399"; // secondary-400 — used for gradient highlight
const BRAND_GLOW = "rgba(16,185,129,0.18)";
const BRAND_DEEP = "#062127";  // primary — deep teal (page bg / button text)
const ACCENT_BLUE = "#3B82F6"; // tertiary — accent for silhouettes/orb

function Field({
  icon: Icon,
  type,
  placeholder,
  value,
  onChange,
  required = true,
}: {
  icon: React.ElementType;
  type: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const isPicker = type === "date" || type === "time";
  const openPicker = (el: HTMLInputElement) => {
    const anyEl = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof anyEl.showPicker === "function") {
      try { anyEl.showPicker(); } catch { /* picker already open or no user gesture */ }
    }
  };
  return (
    <div className="relative">
      <Icon
        className="absolute left-[14px] top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: BRAND, width: 18, height: 18, zIndex: 1 }}
      />
      <input
        type={type}
        placeholder={placeholder}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={isPicker ? (e) => openPicker(e.currentTarget) : undefined}
        onKeyDown={isPicker ? (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openPicker(e.currentTarget);
          }
        } : undefined}
        className="w-full rounded-xl text-sm font-medium text-gray-800 outline-none transition-all"
        style={{
          paddingLeft: 44,
          paddingRight: 14,
          paddingTop: 12,
          paddingBottom: 12,
          minWidth: 0,
          border: `1.5px solid ${focused ? BRAND : "#e5e7eb"}`,
          background: "#f9fafb",
          boxShadow: focused ? `0 0 0 3px ${BRAND_GLOW}` : "none",
          cursor: isPicker ? "pointer" : undefined,
          colorScheme: "light",
        }}
      />
    </div>
  );
}

export default function EasymakanSchedule({ tenantSlug: fixedSlug = "easymakan" }: { tenantSlug?: string }) {
  // ?tenant=<slug> lets this one route serve every real-estate client created
  // from the admin panel. The prop still fixes the tenant for the original
  // /easymakan-schedule and /ledgerit-schedule links, which carry no parameter.
  const tenantSlug =
    new URLSearchParams(window.location.search).get("tenant")?.trim().toLowerCase() || fixedSlug;
  // Public form: nobody is logged in, so the tenant comes from the route this
  // visitor opened, never from stored session data. The booking is filed under
  // exactly that tenant and is invisible to every other one.
  const tenant = tenantConfig(tenantSlug);
  const brand = tenant.booking ?? { wordmark: [tenant.name, ""] as [string, string], tagline: "Book Your Site Visit" };
  const [form, setForm] = useState({ name: "", mobile: "", project: "", date: "", time: "" });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const formatTime12h = (time24: string) => {
    const [h, m] = time24.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const hour = h % 12 || 12;
    return `${hour}:${String(m).padStart(2, "0")} ${ampm}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api-backend/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          phone: form.mobile,
          project: form.project,
          visit_date: form.date,
          visit_time: form.time ? formatTime12h(form.time) : "",
          tenant_slug: tenantSlug,
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
      setSubmitted(true);
      setForm({ name: "", mobile: "", project: "", date: "", time: "" });
      setTimeout(() => setSubmitted(false), 4000);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-[16px] sm:px-[24px] py-[40px] sm:py-[64px] relative overflow-hidden"
      style={{
        background: "linear-gradient(135deg, #062127 0%, #094e59 40%, #041a1f 70%, #021215 100%)",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Glow orbs */}
      <div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 70%)`, opacity: 0.1 }}
      />
      <div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, ${ACCENT_BLUE} 0%, transparent 70%)`, opacity: 0.1 }}
      />

      {/* Building silhouettes */}
      <svg
        className="absolute bottom-0 left-0 w-full pointer-events-none"
        viewBox="0 0 1440 280"
        preserveAspectRatio="none"
        style={{ height: 220, opacity: 0.09 }}
      >
        {[
          [0,120,60,160],[70,160,80,120],[160,100,50,180],[220,130,90,150],
          [320,80,40,200],[370,150,70,130],[450,60,55,220],[515,130,85,150],
          [610,90,45,190],[665,155,75,125],[750,70,50,210],[810,115,90,165],
          [910,85,55,195],[975,145,70,135],[1055,65,45,215],[1110,110,80,170],
          [1200,80,50,200],[1260,150,85,130],[1355,95,85,185],
        ].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill={i % 2 === 0 ? BRAND : ACCENT_BLUE} />
        ))}
      </svg>

      {/* Stars */}
      {Array.from({ length: 24 }, (_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-white pointer-events-none"
          style={{
            width: (i % 3) + 1 + "px",
            height: (i % 3) + 1 + "px",
            top: ((i * 37) % 65) + "%",
            left: ((i * 43) % 100) + "%",
            opacity: 0.08 + (i % 5) * 0.05,
          }}
        />
      ))}

      {/* Main content */}
      <div className="relative z-10 w-full max-w-lg flex flex-col items-center gap-7">

        {/* Badge */}
        {brand.badge && (
          <div
            className="flex items-center gap-[6px] px-[14px] py-[6px] rounded-full text-[11px] sm:text-xs font-semibold tracking-widest uppercase"
            style={{ border: `1px solid rgba(16,185,129,0.35)`, background: "rgba(16,185,129,0.07)", color: BRAND }}
          >
            <Star className="w-3 h-3 fill-current" />
            {brand.badge}
            <Star className="w-3 h-3 fill-current" />
          </div>
        )}

        {/* Heading */}
        <div className="text-center">
          <h1 className="text-5xl sm:text-7xl font-black tracking-tight leading-none select-none">
            <span style={{ color: "#ffffff" }}>{brand.wordmark[0]}</span>
            <span
              style={{
                background: `linear-gradient(90deg, ${BRAND}, ${BRAND_LIGHT}, ${BRAND})`,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              {brand.wordmark[1]}
            </span>
          </h1>
          <p className="mt-3 text-base sm:text-lg font-light tracking-wide" style={{ color: "rgba(255,255,255,0.5)" }}>
            {brand.tagline}
          </p>
        </div>

        {/* Stats — only for a tenant that has its own figures. */}
        {brand.stats && (
          <div className="flex items-center gap-[24px] sm:gap-[32px]">
            {brand.stats.map(([val, label]) => (
              <div key={label} className="flex flex-col items-center gap-0.5">
                <span className="text-lg font-bold" style={{ color: BRAND }}>{val}</span>
                <span className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>{label}</span>
              </div>
            ))}
          </div>
        )}

        {/* Card */}
        <div
          className="w-full rounded-3xl p-[24px] sm:p-[40px]"
          style={{
            background: "rgba(255,255,255,0.97)",
            boxShadow: `0 30px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(16,185,129,0.14), inset 0 1px 0 rgba(255,255,255,0.9)`,
          }}
        >
          {/* Card header */}
          <div className="flex items-start gap-[12px] mb-[24px]">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{ background: `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})` }}
            >
              <MapPin className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Book Your Site Visit</h2>
              <p className="text-sm mt-0.5 text-gray-500">
                Fill the form &amp; our expert will reach out shortly.
              </p>
            </div>
          </div>

          {submitted ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <CheckCircle className="w-14 h-14" style={{ color: BRAND }} />
              <p className="text-lg font-semibold text-gray-800">Visit Scheduled!</p>
              <p className="text-sm text-gray-400 text-center">Our expert will contact you shortly.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-[14px]">
              <Field icon={User} type="text" placeholder="Your Full Name" value={form.name} onChange={set("name")} />
              <Field icon={Phone} type="tel" placeholder="Mobile Number" value={form.mobile} onChange={set("mobile")} />

              {/* Project select. A tenant with no configured project list
                  types the name instead of picking from an empty dropdown. */}
              {tenant.projects.length ? (
              <div className="relative">
                <Building2
                  className="absolute left-[14px] top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: BRAND, width: 18, height: 18, zIndex: 1 }}
                />
                <select
                  value={form.project}
                  required
                  onChange={(e) => set("project")(e.target.value)}
                  className={`w-full appearance-none rounded-xl border-[1.5px] border-gray-200 bg-[#f9fafb] py-3 pl-11 pr-9 text-sm font-medium outline-none transition-all focus:border-emerald-500 focus:ring-[3px] focus:ring-emerald-500/20 ${form.project ? "text-gray-800" : "text-gray-400"}`}
                  style={{ colorScheme: "light" }}
                >
                  <option value="" disabled>Select Project</option>
                  {tenant.projects.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-[14px] top-1/2 -translate-y-1/2 text-gray-400"
                  style={{ width: 16, height: 16 }}
                />
              </div>
              ) : (
                <Field icon={Building2} type="text" placeholder="Project of Interest" value={form.project} onChange={set("project")} />
              )}

              <div className="grid grid-cols-2 gap-[10px] sm:gap-[12px]">
                <Field icon={Calendar} type="date" placeholder="" value={form.date} onChange={set("date")} />
                <Field icon={Clock} type="time" placeholder="" value={form.time} onChange={set("time")} />
              </div>

              {error && (
                <p className="text-xs text-red-500 text-center -mt-1">{error}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-[8px] w-full flex items-center justify-center gap-[8px] py-[14px] rounded-xl text-sm font-bold tracking-wide transition-all duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed disabled:translate-y-0"
                style={{
                  background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 50%, ${BRAND} 100%)`,
                  color: BRAND_DEEP,
                  boxShadow: "0 8px 30px rgba(16,185,129,0.4)",
                }}
              >
                {loading ? "Saving…" : (<>Schedule Visit <ArrowRight className="w-4 h-4" /></>)}
              </button>
            </form>
          )}

          {/* Trust badges */}
          <div className="mt-[20px] pt-[18px] border-t border-gray-100 flex items-center justify-center gap-x-[16px] gap-y-[8px] flex-wrap">
            {["Verified Listings", "Expert Agents", "Free Consultation"].map((t) => (
              <span key={t} className="flex items-center gap-[6px] text-xs font-medium text-gray-400">
                <CheckCircle className="w-3.5 h-3.5" style={{ color: BRAND }} />
                {t}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs" style={{ color: "rgba(255,255,255,0.2)" }}>
          © 2025 Easy Makan. All rights reserved.
        </p>
      </div>
    </div>
  );
}
