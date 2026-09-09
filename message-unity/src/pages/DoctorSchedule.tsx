import { useEffect, useState } from "react";
import {
  User, Phone, Mail, Calendar, Stethoscope, HeartPulse, Building2,
  Users as GenderIcon, ClipboardList, ArrowRight, ArrowLeft, CheckCircle, ChevronDown,
  ChevronLeft, ChevronRight, Check, Sparkles,
} from "lucide-react";

const BRAND = "#10B981";       // emerald — accent color
const BRAND_LIGHT = "#34d399"; // emerald-400 — gradient highlight
const BRAND_GLOW = "rgba(16,185,129,0.18)";
const BRAND_DEEP = "#062127";  // deep teal (page bg / button text)
const ACCENT_BLUE = "#3B82F6"; // accent for orb

const DOCTOR = "Dr. John Doe"; // only doctor available for booking — set to your clinic's doctor

// Which clinic this booking is filed under. ?tenant=<slug> lets one route serve
// every doctor-category client; with no parameter it stays the original
// /doctor-schedule link for the founding "doctor" tenant.
const tenantSlugFromUrl = () =>
  new URLSearchParams(window.location.search).get("tenant")?.trim().toLowerCase() || "doctor";

type FieldType = "text" | "tel" | "email" | "date" | "time" | "select" | "textarea";

function Field({
  icon: Icon,
  type,
  placeholder,
  value,
  onChange,
  options,
  required = true,
  min,
}: {
  icon: React.ElementType;
  type: FieldType;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: string;
}) {
  const [focused, setFocused] = useState(false);

  const isPicker = type === "date" || type === "time";
  const openPicker = (el: HTMLInputElement) => {
    const anyEl = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof anyEl.showPicker === "function") {
      try { anyEl.showPicker(); } catch { /* picker already open or no user gesture */ }
    }
  };

  const baseStyle: React.CSSProperties = {
    paddingLeft: 44,
    paddingRight: 14,
    paddingTop: 12,
    paddingBottom: 12,
    minWidth: 0,
    border: `1.5px solid ${focused ? BRAND : "#e5e7eb"}`,
    background: "#f9fafb",
    boxShadow: focused ? `0 0 0 3px ${BRAND_GLOW}` : "none",
    colorScheme: "light",
  };

  return (
    <div className="relative">
      <Icon
        className="absolute left-[14px] pointer-events-none"
        style={{
          color: BRAND,
          width: 18,
          height: 18,
          zIndex: 1,
          top: type === "textarea" ? 14 : "50%",
          transform: type === "textarea" ? "none" : "translateY(-50%)",
        }}
      />

      {type === "select" ? (
        <>
          <select
            value={value}
            required={required}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="w-full rounded-xl text-sm font-medium outline-none transition-all appearance-none"
            style={{ ...baseStyle, paddingRight: 36, color: value ? "#1f2937" : "#9ca3af", cursor: "pointer" }}
          >
            <option value="" disabled>{placeholder}</option>
            {options?.map((o) => (
              <option key={o.value} value={o.value} style={{ color: "#1f2937" }}>{o.label}</option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-[14px] top-1/2 -translate-y-1/2 text-gray-400"
            style={{ width: 16, height: 16 }}
          />
        </>
      ) : type === "textarea" ? (
        <textarea
          placeholder={placeholder}
          value={value}
          required={required}
          rows={2}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="w-full rounded-xl text-sm font-medium text-gray-800 outline-none transition-all resize-none"
          style={baseStyle}
        />
      ) : (
        <input
          type={type}
          placeholder={placeholder}
          value={value}
          required={required}
          min={min}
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
          style={{ ...baseStyle, cursor: isPicker ? "pointer" : undefined }}
        />
      )}
    </div>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");
// Shift a "YYYY-MM-DD" date string by n days.
const addDays = (d: string, n: number) => {
  const [y, m, day] = d.split("-").map(Number);
  const dt = new Date(y, m - 1, day + n);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
};
const toMinutes = (label: string) => {
  // "10:30 AM" → minutes from midnight
  const m = label.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (/PM/i.test(m[3])) h += 12;
  return h * 60 + Number(m[2]);
};

interface Slot { time: string; mins: number; booked: boolean }

const initialForm = {
  name: "",
  phone: "",
  email: "",
  gender: "",
  chamber: "",
  date: "",
  reason: "",
};

export default function DoctorSchedule() {
  // Read once per mount — the booking link never changes underneath the form.
  const [tenantSlug] = useState(tenantSlugFromUrl);
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState<1 | 2>(1); // 1 = patient details, 2 = pick a slot
  const [slot, setSlot] = useState("");        // selected slot label e.g. "10:30 AM"
  const [chambers, setChambers] = useState<string[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]); // slots configured for chosen chamber+date
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  // Load the chambers the doctor has configured availability for.
  useEffect(() => {
    fetch(`/api-backend/api/schedule/chambers?tenant_slug=${tenantSlug}`)
      .then((r) => (r.ok ? r.json() : { chambers: [] }))
      .then((d) => setChambers(Array.isArray(d.chambers) ? d.chambers : []))
      .catch(() => setChambers([]));
  }, []);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const isToday = form.date === todayStr;

  // A slot is selectable if it isn't booked and (if today) hasn't already passed.
  const isSelectable = (s: Slot) => !s.booked && !(isToday && s.mins <= nowMinutes);

  const formatDateLabel = (d: string) => {
    if (!d) return "";
    const [y, m, day] = d.split("-").map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(undefined, {
      weekday: "long", day: "numeric", month: "short", year: "numeric",
    });
  };

  // Step 1 → 2: validate patient details + chamber, then go pick a date & slot.
  const goToSlots = () => {
    setError("");
    if (!form.name || !form.phone || !form.gender || !form.chamber) {
      setError("Please fill in name, mobile, gender and chamber.");
      return;
    }
    setStep(2);
    // Default to today (or keep the date already chosen) and load its slots.
    pickDate(form.date || todayStr);
  };

  // On step 2: choose a date → fetch the slots configured for this chamber+date.
  const pickDate = async (date: string) => {
    setForm((f) => ({ ...f, date }));
    setSlot("");
    setSlots([]);
    if (!date) return;
    setSlotsLoading(true);
    try {
      const res = await fetch(
        `/api-backend/api/schedule/availability?tenant_slug=${tenantSlug}` +
        `&chamber=${encodeURIComponent(form.chamber)}&date=${encodeURIComponent(date)}`,
      );
      const data = res.ok ? await res.json() : { slots: [] };
      const list: Slot[] = Array.isArray(data.slots)
        ? data.slots.map((s: { time: string; mins?: number; booked?: boolean }) => ({
            time: s.time,
            mins: s.mins ?? toMinutes(s.time),
            booked: !!s.booked,
          }))
        : [];
      setSlots(list);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slot) {
      setError("Please select a time slot.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api-backend/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          email: form.email,
          gender: form.gender,
          project: DOCTOR,
          chamber: form.chamber,
          visit_date: form.date,
          visit_time: slot,
          address: form.reason,
          tenant_slug: tenantSlug,
        }),
      });
      if (!res.ok) throw new Error("Failed to save");
      setSubmitted(true);
      setForm(initialForm);
      setSlot("");
      setStep(1);
      setTimeout(() => setSubmitted(false), 4000);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const selectableSlots = slots.filter(isSelectable);

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-4 sm:px-6 py-10 sm:py-16 relative overflow-hidden"
      style={{
        background: "linear-gradient(135deg, #062127 0%, #094e59 40%, #041a1f 70%, #021215 100%)",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Glow orbs */}
      <div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl pointer-events-none animate-pulse"
        style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 70%)`, opacity: 0.1, animationDuration: "6s" }}
      />
      <div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full blur-3xl pointer-events-none animate-pulse"
        style={{ background: `radial-gradient(circle, ${ACCENT_BLUE} 0%, transparent 70%)`, opacity: 0.1, animationDuration: "8s" }}
      />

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
      <div className="relative z-10 w-full max-w-xl flex flex-col items-center gap-6 sm:gap-7">

        {/* Badge */}
        <div
          className="flex items-center gap-[6px] px-[14px] py-[6px] rounded-full text-[11px] sm:text-xs font-semibold tracking-widest uppercase"
          style={{ border: `1px solid rgba(16,185,129,0.35)`, background: "rgba(16,185,129,0.07)", color: BRAND }}
        >
          <HeartPulse className="w-3.5 h-3.5" />
          Trusted Healthcare
        </div>

        {/* Doctor hero */}
        <div className="flex flex-col items-center text-center gap-4">
          <div
            className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full"
            style={{
              background: `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})`,
              boxShadow: `0 12px 40px ${BRAND_GLOW}, 0 0 0 6px rgba(16,185,129,0.12)`,
            }}
          >
            <Stethoscope className="w-9 h-9 sm:w-11 sm:h-11 text-white" />
          </div>
          <div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight select-none">
              <span style={{ color: "#ffffff" }}>Dr. John </span>
              <span
                style={{
                  background: `linear-gradient(90deg, ${BRAND}, ${BRAND_LIGHT}, ${BRAND})`,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  backgroundClip: "text",
                }}
              >
                Doe
              </span>
            </h1>
            <p className="mt-2 text-sm sm:text-base font-semibold tracking-wide" style={{ color: BRAND_LIGHT }}>
              MBBS, MD – Medicine
            </p>
            <p className="mt-1 text-sm sm:text-base font-light tracking-wide" style={{ color: "rgba(255,255,255,0.5)" }}>
              Your appointment will be booked with this doctor
            </p>
          </div>
        </div>

        {/* Card */}
        <div
          className="w-full rounded-3xl p-5 sm:p-9"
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
              <Stethoscope className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                {step === 1 ? "Book an Appointment" : "Choose a Time Slot"}
              </h2>
              <p className="text-sm mt-0.5 text-gray-500">
                {step === 1
                  ? "Fill your details & pick a chamber."
                  : form.date ? `${form.chamber} · ${formatDateLabel(form.date)}` : form.chamber}
              </p>
            </div>
          </div>

          {/* Step progress */}
          {!submitted && (
            <div className="mb-[24px] flex items-center gap-3">
              <div className="flex shrink-0 items-center gap-2">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all"
                  style={{ background: `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})`, color: "#fff", boxShadow: `0 4px 12px ${BRAND_GLOW}` }}
                >
                  {step > 1 ? <Check className="h-4 w-4" /> : 1}
                </div>
                <span className="text-xs font-semibold" style={{ color: "#1f2937" }}>Your details</span>
              </div>
              <div className="h-[2px] flex-1 rounded-full transition-all" style={{ background: step > 1 ? BRAND : "#e5e7eb" }} />
              <div className="flex shrink-0 items-center gap-2">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all"
                  style={
                    step >= 2
                      ? { background: `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})`, color: "#fff", boxShadow: `0 4px 12px ${BRAND_GLOW}` }
                      : { background: "#f1f5f9", color: "#94a3b8" }
                  }
                >
                  2
                </div>
                <span className="text-xs font-semibold" style={{ color: step >= 2 ? "#1f2937" : "#9ca3af" }}>Pick a slot</span>
              </div>
            </div>
          )}

          {submitted ? (
            <div className="flex flex-col items-center justify-center gap-4 py-10">
              <div
                className="relative flex h-20 w-20 items-center justify-center rounded-full"
                style={{ background: `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})`, boxShadow: `0 12px 36px ${BRAND_GLOW}, 0 0 0 8px rgba(16,185,129,0.10)` }}
              >
                <CheckCircle className="h-10 w-10 text-white" strokeWidth={2.2} />
                <Sparkles className="absolute -right-1 -top-1 h-5 w-5" style={{ color: BRAND_LIGHT }} />
              </div>
              <div className="text-center">
                <p className="text-xl font-bold text-gray-900">Appointment Requested! 🎉</p>
                <p className="mt-1.5 text-sm text-gray-500">Our team will call you shortly to confirm your appointment.</p>
              </div>
            </div>
          ) : step === 1 ? (
            <div className="flex flex-col gap-[14px]">
              {/* Patient name */}
              <Field icon={User} type="text" placeholder="Patient Full Name" value={form.name} onChange={set("name")} />

              {/* Phone + Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
                <Field icon={Phone} type="tel" placeholder="Mobile Number" value={form.phone} onChange={set("phone")} />
                <Field icon={Mail} type="email" placeholder="Email Address" value={form.email} onChange={set("email")} required={false} />
              </div>

              {/* Gender */}
              <Field
                icon={GenderIcon}
                type="select"
                placeholder="Gender"
                value={form.gender}
                onChange={set("gender")}
                options={[
                  { value: "Male", label: "Male" },
                  { value: "Female", label: "Female" },
                  { value: "Other", label: "Other" },
                ]}
              />

              {/* Chamber */}
              {chambers.length > 0 ? (
                <Field
                  icon={Building2}
                  type="select"
                  placeholder="Select Chamber"
                  value={form.chamber}
                  onChange={set("chamber")}
                  options={chambers.map((c) => ({ value: c, label: c }))}
                />
              ) : (
                <Field icon={Building2} type="text" placeholder="Chamber" value={form.chamber} onChange={set("chamber")} />
              )}

              {/* Reason for visit */}
              <Field icon={ClipboardList} type="textarea" placeholder="Reason for visit / symptoms (optional)" value={form.reason} onChange={set("reason")} required={false} />

              {error && <p className="text-xs text-red-500 text-center -mt-1">{error}</p>}

              <button
                type="button"
                onClick={goToSlots}
                className="mt-[8px] w-full flex items-center justify-center gap-[8px] py-[14px] rounded-xl text-sm font-bold tracking-wide transition-all duration-200 hover:-translate-y-0.5 active:scale-95"
                style={{
                  background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 50%, ${BRAND} 100%)`,
                  color: BRAND_DEEP,
                  boxShadow: "0 8px 30px rgba(16,185,129,0.4)",
                }}
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* Step 2 — slot picker */
            <form onSubmit={handleSubmit} className="flex flex-col gap-[16px]">
              {/* Pick the appointment date — prev / next day on either side */}
              <div className="flex items-center gap-[8px]">
                <button
                  type="button"
                  onClick={() => pickDate(addDays(form.date, -1))}
                  disabled={!form.date || form.date <= todayStr}
                  aria-label="Previous day"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl transition-all hover:-translate-y-0.5 hover:border-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                  style={{ border: "1.5px solid #e5e7eb", background: "#f9fafb", color: BRAND }}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="flex-1">
                  <Field icon={Calendar} type="date" placeholder="Appointment Date" value={form.date} onChange={pickDate} min={todayStr} />
                </div>
                <button
                  type="button"
                  onClick={() => pickDate(addDays(form.date || todayStr, 1))}
                  aria-label="Next day"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl transition-all hover:-translate-y-0.5 hover:border-emerald-300"
                  style={{ border: "1.5px solid #e5e7eb", background: "#f9fafb", color: BRAND }}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {!form.date ? (
                <p className="py-6 text-center text-sm text-gray-500">Select a date to see available slots.</p>
              ) : slotsLoading ? (
                <p className="py-6 text-center text-sm text-gray-500">Loading slots…</p>
              ) : slots.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-sm font-semibold text-gray-700">🚫 Doctor is on break this day</p>
                  <p className="text-xs text-gray-400 mt-1">No sittings at {form.chamber} on {formatDateLabel(form.date)}. Please pick another date.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-[10px]">
                    {slots.map((s) => {
                      const selectable = isSelectable(s);
                      const active = slot === s.time;
                      return (
                        <button
                          key={s.time}
                          type="button"
                          disabled={!selectable}
                          onClick={() => setSlot(s.time)}
                          className={`rounded-xl py-[10px] text-xs font-semibold transition-all disabled:cursor-not-allowed ${selectable ? "hover:-translate-y-0.5" : ""}`}
                          style={{
                            // Booked / unavailable slots show in a light gray.
                            border: `1.5px solid ${active ? "transparent" : selectable ? "#e5e7eb" : "#eef0f2"}`,
                            background: active
                              ? `linear-gradient(135deg, ${BRAND}, ${BRAND_LIGHT})`
                              : selectable ? "#f9fafb" : "#f3f4f6",
                            color: active ? "#fff" : selectable ? "#1f2937" : "#9ca3af",
                            textDecoration: selectable ? "none" : "line-through",
                            boxShadow: active ? `0 6px 18px ${BRAND_GLOW}` : "none",
                          }}
                        >
                          {s.time}
                        </button>
                      );
                    })}
                  </div>
                  {selectableSlots.length === 0 && (
                    <p className="text-center text-xs text-gray-400">All slots are booked for this date. Please choose another date.</p>
                  )}
                </>
              )}

              {error && <p className="text-xs text-red-500 text-center">{error}</p>}

              <div className="flex gap-[10px]">
                <button
                  type="button"
                  onClick={() => { setStep(1); setError(""); }}
                  className="flex items-center justify-center gap-[6px] py-[14px] px-[18px] rounded-xl text-sm font-bold text-gray-600 transition-all hover:bg-gray-100"
                  style={{ border: "1.5px solid #e5e7eb" }}
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={loading || !slot}
                  className="flex-1 flex items-center justify-center gap-[8px] py-[14px] rounded-xl text-sm font-bold tracking-wide transition-all duration-200 hover:-translate-y-0.5 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed disabled:translate-y-0"
                  style={{
                    background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_LIGHT} 50%, ${BRAND} 100%)`,
                    color: BRAND_DEEP,
                    boxShadow: "0 8px 30px rgba(16,185,129,0.4)",
                  }}
                >
                  {loading ? "Booking…" : (<>Confirm Booking <ArrowRight className="w-4 h-4" /></>)}
                </button>
              </div>
            </form>
          )}

          {/* Trust badges */}
          <div className="mt-[20px] pt-[18px] border-t border-gray-100 flex items-center justify-center gap-x-[16px] gap-y-[8px] flex-wrap">
            {["Certified Doctors", "Modern Facilities", "24/7 Support"].map((t) => (
              <span key={t} className="flex items-center gap-[6px] text-xs font-medium text-gray-400">
                <CheckCircle className="w-3.5 h-3.5" style={{ color: BRAND }} />
                {t}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-center" style={{ color: "rgba(255,255,255,0.2)" }}>
          © 2026 FlintBox. All rights reserved.
        </p>
      </div>
    </div>
  );
}
