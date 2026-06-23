import { SiteShell } from "@/components/site/SiteShell";
import { Mail, MessageCircle, MapPin } from "lucide-react";
import { useState } from "react";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    const fd = new FormData(e.currentTarget);
    const payload = {
      firstName: String(fd.get("first") ?? "").trim(),
      lastName: String(fd.get("last") ?? "").trim(),
      workEmail: String(fd.get("email") ?? "").trim(),
      company: String(fd.get("company") ?? "").trim(),
      mobile: String(fd.get("mobile") ?? "").trim(),
      helpMessage: String(fd.get("message") ?? "").trim(),
    };

    if (!payload.firstName || !payload.workEmail) {
      setError("Please enter your first name and work email.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api-backend/demo-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Request failed.");
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SiteShell>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-aurora opacity-70" aria-hidden />
        <div className="container-page py-20">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-medium uppercase tracking-wider text-green-600">Contact</p>
            <h1 className="mt-3 text-balance text-5xl font-bold tracking-tight md:text-6xl">Let's talk about your team.</h1>
            <p className="mt-5 text-lg text-muted-foreground">
              Tell us a little about how you work today — we'll send a tailored walkthrough within one business day.
            </p>
          </div>
        </div>
      </section>

      <section className="container-page pb-24">
        <div className="grid gap-10 md:grid-cols-5">
          <div className="md:col-span-2">
            <div className="space-y-5">
              {[
                { i: Mail, t: "Email", d: "support@flintbox.io" },
                { i: MessageCircle, t: "Live chat", d: "24×7" },
                { i: MapPin, t: "Studios", d: "P S ABACUS . NH12, Action Area IIE, Reckjoani, New Town, West Bengal 700161" },
              ].map((c) => (
                <div key={c.t} className="flex items-start gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-green-50 text-green-600">
                    <c.i className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold">{c.t}</div>
                    <div className="mt-0.5 text-sm text-muted-foreground">{c.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-3">
            <form
              className="rounded-2xl border border-border bg-card p-8 shadow-md"
              onSubmit={handleSubmit}
            >
              {submitted ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-green-50 text-green-600 text-xl">✓</span>
                  <h3 className="mt-4 text-2xl font-bold tracking-tight">Thanks — we got it.</h3>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    A product specialist will reach out within one business day with next steps and a tailored demo link.
                  </p>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="First name" name="first" />
                  <Field label="Last name" name="last" />
                  <Field label="Work email" name="email" type="email" className="sm:col-span-2" />
                  <Field label="Company" name="company" />
                  <Field label="Mobile number" name="mobile" type="tel" placeholder="e.g. +91 98765 43210" numericOnly />
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-medium">How can we help?</label>
                    <textarea
                      name="message"
                      rows={4}
                      className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm shadow-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20"
                      placeholder="Tell us about your channels, tools and goals…"
                    />
                  </div>
                  {error && (
                    <p className="sm:col-span-2 -mb-1 text-sm text-red-600">{error}</p>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="sm:col-span-2 inline-flex h-12 items-center justify-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                  >
                    {loading ? "Sending…" : "Request a demo"}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}

function Field({ label, name, type = "text", placeholder, className = "", numericOnly = false }: { label: string; name: string; type?: string; placeholder?: string; className?: string; numericOnly?: boolean }) {
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1.5 block text-xs font-medium">{label}</label>
      <input
        id={name} name={name} type={type} placeholder={placeholder}
        inputMode={numericOnly ? "tel" : undefined}
        onInput={numericOnly ? (e) => {
          const el = e.currentTarget;
          // Allow only digits and common phone characters — strip everything else (e.g. letters).
          el.value = el.value.replace(/[^0-9+\-\s()]/g, "");
        } : undefined}
        className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm shadow-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/20"
      />
    </div>
  );
}
