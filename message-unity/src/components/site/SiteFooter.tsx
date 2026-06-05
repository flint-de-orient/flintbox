import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";

const cols = [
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
    links: [
      { to: "/features", label: "WhatsApp" },
      { to: "/features", label: "Instagram" },
      { to: "/features", label: "Facebook" },
      { to: "/features", label: "Email" },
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

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 bg-muted/40">
      <div className="container-page grid gap-10 py-16 md:grid-cols-5">
        <div className="md:col-span-2">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: "#10B981" }}>
              <MessageCircle className="h-5 w-5 text-white" strokeWidth={2.5} />
            </div>
            <span className="text-base font-bold tracking-tight">FlintBox</span>
          </Link>
          <p className="mt-4 max-w-xs text-sm text-muted-foreground">
            One inbox for every conversation. Built for teams that close deals across WhatsApp, Instagram, Facebook and Email.
          </p>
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
                  <Link to={l.to} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {l.label}
                  </Link>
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
            <span>Privacy</span><span>Terms</span><span>Security</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
