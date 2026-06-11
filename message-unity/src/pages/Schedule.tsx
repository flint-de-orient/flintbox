import { useState } from "react";
import {
  User, Phone, Mail, MapPin, Calendar, Hash, GraduationCap,
  Users as GenderIcon, Award, ArrowRight, CheckCircle, Stethoscope,
} from "lucide-react";

const BRAND = "#10B981";       // emerald — accent color
const BRAND_LIGHT = "#34d399"; // emerald-400 — gradient highlight
const BRAND_GLOW = "rgba(16,185,129,0.18)";
const BRAND_DEEP = "#062127";  // deep teal (page bg / button text)
const ACCENT_BLUE = "#3B82F6"; // accent for orb

type FieldType = "text" | "tel" | "email" | "number" | "date" | "select" | "textarea";

function Field({
  icon: Icon,
  type,
  placeholder,
  value,
  onChange,
  options,
  required = true,
}: {
  icon: React.ElementType;
  type: FieldType;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
  options?: { value: string; label: string }[];
  required?: boolean;
}) {
  const [focused, setFocused] = useState(false);

  const isPicker = type === "date";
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
        <select
          value={value}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="w-full rounded-xl text-sm font-medium outline-none transition-all appearance-none"
          style={{ ...baseStyle, color: value ? "#1f2937" : "#9ca3af", cursor: "pointer" }}
        >
          <option value="" disabled>{placeholder}</option>
          {options?.map((o) => (
            <option key={o.value} value={o.value} style={{ color: "#1f2937" }}>{o.label}</option>
          ))}
        </select>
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
          inputMode={type === "number" ? "numeric" : undefined}
          placeholder={placeholder}
          value={value}
          required={required}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onClick={isPicker ? (e) => openPicker(e.currentTarget) : undefined}
          className="w-full rounded-xl text-sm font-medium text-gray-800 outline-none transition-all"
          style={{ ...baseStyle, cursor: isPicker ? "pointer" : undefined }}
        />
      )}
    </div>
  );
}

const initialForm = {
  name: "",
  dob: "",
  gender: "",
  phone: "",
  email: "",
  address: "",
  pincode: "",
  course: "",
  qualification: "",
};

export default function Schedule() {
  const [form, setForm] = useState(initialForm);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  // This is Nawjan Institute of Nursing's PUBLIC admission page. It tells the
  // backend which tenant the application belongs to via tenant_slug, so the entry
  // is saved with that tenant_id and only shows in Nawjan's Schedule Leads.
  // (Other clients get their own page/route — not this one.)
  const TENANT_SLUG = "nawjan";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api-backend/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, tenant_slug: TENANT_SLUG }),
      });
      if (!res.ok) throw new Error("Failed to save");
      setSubmitted(true);
      setForm(initialForm);
      setTimeout(() => setSubmitted(false), 4000);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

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
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, ${BRAND} 0%, transparent 70%)`, opacity: 0.1 }}
      />
      <div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full blur-3xl pointer-events-none"
        style={{ background: `radial-gradient(circle, ${ACCENT_BLUE} 0%, transparent 70%)`, opacity: 0.1 }}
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
          <Stethoscope className="w-3.5 h-3.5" />
          Admissions Open 2026
        </div>

        {/* Heading */}
        <div className="text-center">
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight select-none">
            <span style={{ color: "#ffffff" }}>Nawjan Institute of </span>
            <span
              style={{
                background: `linear-gradient(90deg, ${BRAND}, ${BRAND_LIGHT}, ${BRAND})`,
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              Nursing
            </span>
          </h1>
          <p className="mt-3 text-sm sm:text-lg font-light tracking-wide" style={{ color: "rgba(255,255,255,0.5)" }}>
            Begin your journey in healthcare with us
          </p>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-[24px] sm:gap-[32px]">
          {[["1000+", "Alumni"], ["100%", "Clinical Training"], ["15+", "Years"]].map(([val, label]) => (
            <div key={label} className="flex flex-col items-center gap-0.5">
              <span className="text-base sm:text-lg font-bold" style={{ color: BRAND }}>{val}</span>
              <span className="text-[11px] sm:text-xs text-center" style={{ color: "rgba(255,255,255,0.35)" }}>{label}</span>
            </div>
          ))}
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
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">Admission Application</h2>
              <p className="text-sm mt-0.5 text-gray-500">
                Fill the form &amp; our admissions team will reach out shortly.
              </p>
            </div>
          </div>

          {submitted ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <CheckCircle className="w-14 h-14" style={{ color: BRAND }} />
              <p className="text-lg font-semibold text-gray-800">Application Received!</p>
              <p className="text-sm text-gray-400 text-center">Our admissions team will contact you shortly.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-[14px]">
              {/* Full name */}
              <Field icon={User} type="text" placeholder="Full Name" value={form.name} onChange={set("name")} />

              {/* DOB + Gender */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
                <Field icon={Calendar} type="date" placeholder="Date of Birth" value={form.dob} onChange={set("dob")} />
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
              </div>

              {/* Mobile + Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
                <Field icon={Phone} type="tel" placeholder="Mobile Number" value={form.phone} onChange={set("phone")} />
                <Field icon={Mail} type="email" placeholder="Email Address" value={form.email} onChange={set("email")} />
              </div>

              {/* Residential address */}
              <Field icon={MapPin} type="textarea" placeholder="Residential Address" value={form.address} onChange={set("address")} />

              {/* Pincode + Course */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[12px]">
                <Field icon={Hash} type="number" placeholder="Pincode" value={form.pincode} onChange={set("pincode")} />
                <Field
                  icon={GraduationCap}
                  type="select"
                  placeholder="Course / Program"
                  value={form.course}
                  onChange={set("course")}
                  options={[
                    { value: "ANM (Auxiliary Nurse Midwifery)", label: "ANM (Auxiliary Nurse Midwifery)" },
                    { value: "GNM (General Nursing & Midwifery)", label: "GNM (General Nursing & Midwifery)" },
                    { value: "B.Sc Nursing", label: "B.Sc Nursing" },
                    { value: "Post Basic B.Sc Nursing", label: "Post Basic B.Sc Nursing" },
                    { value: "M.Sc Nursing", label: "M.Sc Nursing" },
                  ]}
                />
              </div>

              {/* Last qualification */}
              <Field
                icon={Award}
                type="select"
                placeholder="Last Qualification"
                value={form.qualification}
                onChange={set("qualification")}
                options={[
                  { value: "10th", label: "10th" },
                  { value: "12th", label: "12th" },
                  { value: "Undergraduate", label: "Undergraduate" },
                ]}
              />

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
                {loading ? "Submitting…" : (<>Submit Application <ArrowRight className="w-4 h-4" /></>)}
              </button>
            </form>
          )}

          {/* Trust badges */}
          <div className="mt-[20px] pt-[18px] border-t border-gray-100 flex items-center justify-center gap-x-[16px] gap-y-[8px] flex-wrap">
            {["Accredited Programs", "Experienced Faculty", "Clinical Training"].map((t) => (
              <span key={t} className="flex items-center gap-[6px] text-xs font-medium text-gray-400">
                <CheckCircle className="w-3.5 h-3.5" style={{ color: BRAND }} />
                {t}
              </span>
            ))}
          </div>
        </div>

        <p className="text-xs text-center" style={{ color: "rgba(255,255,255,0.2)" }}>
          © 2026 Nawjan Institute of Nursing. All rights reserved.
        </p>
      </div>
    </div>
  );
}
