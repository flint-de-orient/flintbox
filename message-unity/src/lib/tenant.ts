/**
 * Per-tenant front-end configuration.
 *
 * IMPORTANT: data is never selected by anything in here. Every request is
 * scoped to the logged-in tenant by tenant_id on the server (tenantPlugin), so
 * two tenants sharing an interface still see entirely separate records. This
 * file only decides WHICH interface a tenant sees and which per-tenant
 * endpoints exist for it.
 *
 * To onboard a tenant: add an entry here, and a matching one in the backend's
 * config/seedTenants.js + ADMIN_SEED.
 */

export type TenantConfig = {
  slug: string;
  name: string;
  /**
   * The property interface — Listings instead of Leads Box, Schedule Booking
   * instead of Schedule Leads, and a public site-visit booking form.
   * Everything else keeps the original multi-channel lead interface.
   */
  siteVisit: boolean;
  /**
   * The clinic interface — Appointment Setting instead of Leads Box, Register
   * Appointment instead of Register Leads, an appointments dashboard, and a
   * public patient booking form that picks a chamber and a time slot.
   * Mutually exclusive with siteVisit in practice; everything else keeps the
   * original multi-channel lead interface.
   */
  medical?: boolean;
  /**
   * FlintBox's own tenant, not a client. It owns no leads or messages, so it
   * gets the platform panel — a cross-tenant view of every client — instead of
   * the inbox/leads interface, which would render empty for it.
   */
  platform?: boolean;
  /** Public booking form for this tenant, opened from the sidebar. */
  bookingPath?: string;
  /** Projects offered on the booking form. Empty means free-text entry. */
  projects: string[];
  /**
   * Outbound WhatsApp webhook. Normally it comes from the client's own record,
   * set in the admin panel and handed over at login; the entries below are the
   * founding clients, kept so nothing changes for them. Absent means this
   * tenant cannot send yet — sending is disabled rather than falling back to
   * ANOTHER tenant's number.
   */
  whatsappWebhook?: string;
  /**
   * What a converted lead is called here. Nawjan registers students; the
   * property tenants book site visits. Same measurement either way — a lead
   * that reached the tenant's own goal — so only the wording differs.
   */
  conversion: { label: string; description: string; column: string };
  /**
   * Branding for the PUBLIC booking page. Nothing here is shared between
   * tenants: a claim like "500+ Properties" belongs to the company that can
   * make it, so anything not configured is simply not rendered.
   */
  booking?: {
    /** Wordmark, split in two: the first half plain, the second in brand colour. */
    wordmark: [string, string];
    tagline: string;
    /** Small pill above the wordmark. Omitted when absent. */
    badge?: string;
    /** Headline figures. The whole row is omitted when absent. */
    stats?: [string, string][];
  };
};

const TENANTS: Record<string, TenantConfig> = {
  nawjan: {
    slug: "nawjan",
    name: "Nawjan",
    siteVisit: false,
    bookingPath: "/schedule",
    projects: [],
    whatsappWebhook: "https://nawjan.flintdeorient.in/webhook/wp",
    conversion: {
      label: "Register Leads",
      description: "Admission applications received",
      column: "Registered",
    },
  },
  easymakan: {
    slug: "easymakan",
    name: "Easymakan",
    siteVisit: true,
    bookingPath: "/easymakan-schedule",
    projects: ["4th Avenue", "Aponjon", "Green Vista", "Vivid Vista"],
    whatsappWebhook: "https://n8n.flintdeorient.in/webhook/whatsapp",
    conversion: {
      label: "Site visits booked",
      description: "Site visit bookings received",
      column: "Booked",
    },
    booking: {
      wordmark: ["EASY ", "MAKAN"],
      tagline: "Find Your Dream Property With Ease",
      badge: "Premium Real Estate",
      stats: [["500+", "Properties"], ["98%", "Satisfaction"], ["10+", "Years"]],
    },
  },
  ledgerit: {
    slug: "ledgerit",
    name: "Ledgerit",
    siteVisit: true,
    bookingPath: "/ledgerit-schedule",
    // No projects configured yet, so the project field accepts free text.
    projects: [],
    whatsappWebhook: "https://ledgeritn8n.flintdeorient.in/webhook/ledgerit",
    conversion: {
      label: "Site visits booked",
      description: "Site visit bookings received",
      column: "Booked",
    },
    booking: {
      wordmark: ["LEDGER", "IT"],
      tagline: "Book Your Site Visit With Ease",
      // No badge or stats until Ledgerit provides its own — another tenant's
      // claims are not reusable copy.
    },
  },
  admin: {
    slug: "admin",
    name: "FlintBox Admin",
    siteVisit: false,
    platform: true,
    projects: [],
    conversion: {
      label: "Clients",
      description: "Client accounts on FlintBox",
      column: "Active",
    },
  },
  doctor: {
    slug: "doctor",
    name: "Doctor",
    siteVisit: false,
    medical: true,
    bookingPath: "/doctor-schedule",
    // Chambers come from the doctor's own Appointment Setting page, not from a
    // fixed list here, so nothing needs configuring per clinic.
    projects: [],
    conversion: {
      label: "Appointments booked",
      description: "Patient appointments received",
      column: "Booked",
    },
    booking: {
      wordmark: ["Dr. John ", "Doe"],
      tagline: "MBBS, MD – Medicine",
      badge: "Trusted Healthcare",
    },
  },
};

export const DEFAULT_TENANT = "nawjan";

/**
 * The three interfaces a client can be sold, keyed by the `category` stored on
 * the tenant record. Clients created from the admin panel are NOT listed in
 * TENANTS above — they aren't known at build time — so their whole interface
 * comes from here. The entries above act as per-client overrides on top.
 */
export type TenantCategory = "doctor" | "realestate" | "college" | "it" | "platform";

const CATEGORY_PRESETS: Record<TenantCategory, Omit<TenantConfig, "slug" | "name">> = {
  doctor: {
    siteVisit: false,
    medical: true,
    bookingPath: "/doctor-schedule",
    projects: [],
    conversion: {
      label: "Appointments booked",
      description: "Patient appointments received",
      column: "Booked",
    },
  },
  realestate: {
    siteVisit: true,
    bookingPath: "/easymakan-schedule",
    // Free-text project entry until the client supplies its own list.
    projects: [],
    conversion: {
      label: "Site visits booked",
      description: "Site visit bookings received",
      column: "Booked",
    },
  },
  college: {
    siteVisit: false,
    bookingPath: "/schedule",
    projects: [],
    conversion: {
      label: "Register Leads",
      description: "Admission applications received",
      column: "Registered",
    },
  },
  // Software and services: the plain multi-channel lead interface, with
  // enquiries rather than admissions or site visits.
  it: {
    siteVisit: false,
    bookingPath: "/schedule",
    projects: [],
    conversion: {
      label: "Enquiries",
      description: "Project enquiries received",
      column: "Enquired",
    },
  },
  platform: {
    siteVisit: false,
    platform: true,
    projects: [],
    conversion: {
      label: "Clients",
      description: "Client accounts on FlintBox",
      column: "Active",
    },
  },
};

const isCategory = (v: string): v is TenantCategory =>
  v === "doctor" || v === "realestate" || v === "college" || v === "it" || v === "platform";

/**
 * The send webhook stored for the logged-in client at login. Read only for the
 * tenant that is actually logged in: asking about another tenant must never
 * hand back this one's number.
 */
function storedWebhook(slug: string): string {
  if (slug !== currentTenantSlug()) return "";
  try {
    return localStorage.getItem("tenantWebhook") || "";
  } catch {
    return "";     // private mode, blocked storage
  }
}

/** Fired when the stored tenant settings change under a running session. */
export const TENANT_UPDATED = "flintbox:tenant-updated";

/**
 * Re-reads this session's tenant settings from the server and stores them.
 *
 * Login is not the only moment these can change: a webhook added from the
 * admin panel, or set in the server's .env, must reach someone who is already
 * signed in — otherwise sending stays switched off until they log out, which
 * nobody would think to do.
 */
export async function refreshTenantSettings(): Promise<void> {
  try {
    const res = await fetch("/api-backend/profile/tenant");
    if (!res.ok) return;
    const data = await res.json();
    if (!data || typeof data !== "object") return;

    let changed = false;
    const put = (key: string, value: unknown) => {
      const next = String(value ?? "");
      if (localStorage.getItem(key) === next) return;
      localStorage.setItem(key, next);
      changed = true;
    };
    put("tenantSlug", data.tenant_slug);
    put("tenantCategory", data.tenant_category || "college");
    put("tenantWebhook", data.tenant_webhook || "");

    if (changed) window.dispatchEvent(new Event(TENANT_UPDATED));
  } catch {
    // Offline or logged out: keep whatever login left behind.
  }
}

/** Slug of the logged-in tenant, as stored at login. */
export function currentTenantSlug(): string {
  return localStorage.getItem("tenantSlug") || DEFAULT_TENANT;
}

/** Category of the logged-in tenant, as stored at login. */
export function currentTenantCategory(): TenantCategory {
  const v = localStorage.getItem("tenantCategory") || "";
  return isCategory(v) ? v : "college";
}

/**
 * Config for a tenant.
 *
 * A slug listed in TENANTS wins outright, so the founding clients keep exactly
 * the interface they already had. Anything else — every client created from the
 * admin panel — is built from its category preset. An unrecognised category
 * lands on the plain lead interface, never another tenant's.
 */
export function tenantConfig(
  slug: string = currentTenantSlug(),
  category: TenantCategory = currentTenantCategory(),
): TenantConfig {
  // What the client record says wins: the admin panel can point a client at a
  // new flow without a rebuild. The built-in entry is the fallback.
  const fromRecord = storedWebhook(slug);
  const known = TENANTS[slug];
  if (known) return fromRecord ? { ...known, whatsappWebhook: fromRecord } : known;
  return {
    slug,
    name: slug,
    ...CATEGORY_PRESETS[isCategory(category) ? category : "college"],
    ...(fromRecord ? { whatsappWebhook: fromRecord } : {}),
  };
}

/** Does this tenant get the property / site-visit interface? */
export function isSiteVisitTenant(slug?: string): boolean {
  return tenantConfig(slug).siteVisit;
}

/** Does this tenant get the clinic / appointment interface? */
export function isMedicalTenant(slug?: string): boolean {
  return !!tenantConfig(slug).medical;
}

/** Is this FlintBox's own tenant, which manages every other client? */
export function isPlatformTenant(slug?: string): boolean {
  return !!tenantConfig(slug).platform;
}

/**
 * Public booking link for a tenant.
 *
 * The founding clients each have a route that already fixes which tenant a
 * booking is filed under, so their links carry no parameter and keep working
 * exactly as before. Every client created from the admin panel SHARES a route
 * with the others in its category, so its link must name the tenant.
 */
export function bookingUrl(
  slug: string = currentTenantSlug(),
  category: TenantCategory = currentTenantCategory(),
): string {
  const path = tenantConfig(slug, category).bookingPath ?? "/schedule";
  return TENANTS[slug] ? path : `${path}?tenant=${encodeURIComponent(slug)}`;
}
