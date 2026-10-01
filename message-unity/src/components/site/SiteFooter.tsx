import { Link } from "react-router-dom";
import { Linkedin, Facebook, Instagram, Globe, Mail, Phone } from "lucide-react";

interface FooterLink { to: string; label: string }
interface FooterCol { title: string; external?: boolean; links: FooterLink[] }

const cols: FooterCol[] = [
  {
    title: "Product",
    links: [
      { to: "/product", label: "Overview" },
      { to: "/features", label: "Features" },
      { to: "/pricing", label: "Pricing" },
      { to: "/customers", label: "Customers" },
    ],
  },
  {
    title: "Channels",
    external: true,
    links: [
      { to: "https://wa.me/919230592841", label: "WhatsApp" },
      { to: "https://www.instagram.com/flint_de_orient?igsh=cm02NXJ5eHMzbjFr", label: "Instagram" },
      { to: "https://www.facebook.com/share/14jDUPNMwhX/", label: "Facebook" },
      { to: "mailto:support@flintbox.io", label: "Email" },
    ],
  },
  {
    title: "Company",
    links: [
      { to: "/about", label: "About" },
      { to: "/contact", label: "Contact" },
      { to: "/customers", label: "Case studies" },
    ],
  },
];

const socials = [
  { href: "https://www.linkedin.com/company/flint-de-orient/", Icon: Linkedin, label: "LinkedIn" },
  { href: "https://www.facebook.com/share/14jDUPNMwhX/", Icon: Facebook, label: "Facebook" },
  { href: "https://www.instagram.com/flint_de_orient?igsh=cm02NXJ5eHMzbjFr", Icon: Instagram, label: "Instagram" },
  { href: "https://flintdeorient.in/", Icon: Globe, label: "Website" },
];

const linkClass = "text-sm text-muted-foreground transition-colors hover:text-foreground";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-muted/40">
      <div className="container-page grid gap-10 py-16 md:grid-cols-5">
        <div className="md:col-span-2">
          <Link to="/" className="flex items-center gap-2">
            <img src="/image.jpg" alt="FlintBox logo" className="h-9 w-9 rounded-lg object-cover" />
            <span className="text-base font-bold tracking-tight">FlintBox</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">
            One inbox for every conversation. Built for teams that close deals across WhatsApp, Instagram, Facebook and Email.
          </p>

          {/* Contact */}
          <div className="mt-5 space-y-2">
            <a href="mailto:support@flintbox.io" className={`flex items-center gap-2 ${linkClass}`}>
              <Mail className="h-4 w-4 shrink-0" /> support@flintbox.io
            </a>
            <a href="tel:+919230592841" className={`flex items-center gap-2 ${linkClass}`}>
              <Phone className="h-4 w-4 shrink-0" /> +91 92305 92841
            </a>
          </div>

          {/* Social */}
          <div className="mt-5 flex items-center gap-2.5">
            {socials.map(({ href, Icon, label }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:border-primary hover:bg-primary/10 hover:text-primary"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex h-2 w-2 rounded-full bg-green-500" />
            All systems normal
          </div>
        </div>

        {cols.map((c) => (
          <div key={c.title}>
            <h4 className="text-xs font-semibold uppercase tracking-wider">{c.title}</h4>
            <ul className="mt-4 space-y-3">
              {c.links.map((l) => (
                <li key={l.label}>
                  {c.external ? (
                    <a
                      href={l.to}
                      target={l.to.startsWith("mailto:") ? undefined : "_blank"}
                      rel="noopener noreferrer"
                      className={linkClass}
                    >
                      {l.label}
                    </a>
                  ) : (
                    <Link to={l.to} className={linkClass}>{l.label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border/60">
        <div className="container-page flex flex-col items-start justify-between gap-3 py-6 text-xs text-muted-foreground md:flex-row md:items-center">
          <p>© {new Date().getFullYear()} FlintBox Labs Inc. All rights reserved.</p>
          <p className="flex items-center gap-4">
            <a href="https://flintdeorient.in/" target="_blank" rel="noopener noreferrer" className="hover:text-foreground">Website</a>
            <a href="mailto:support@flintbox.io" className="hover:text-foreground">Email</a>
            <a href="tel:+919230592841" className="hover:text-foreground">Call</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
