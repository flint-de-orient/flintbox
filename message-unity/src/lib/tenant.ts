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
  /** Public booking form for this tenant, opened from the sidebar. */
  bookingPath?: string;
  /** Projects offered on the booking form. Empty means free-text entry. */
  projects: string[];
  /**
   * Outbound WhatsApp webhook. Absent means this tenant cannot send yet —
   * sending is disabled rather than falling back to ANOTHER tenant's number.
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
};

export const DEFAULT_TENANT = "nawjan";

/** Slug of the logged-in tenant, as stored at login. */
export function currentTenantSlug(): string {
  return localStorage.getItem("tenantSlug") || DEFAULT_TENANT;
}

/**
 * Config for a tenant. An unknown slug falls back to a plain tenant with the
 * default interface and no per-tenant endpoints — never another tenant's.
 */
export function tenantConfig(slug: string = currentTenantSlug()): TenantConfig {
  return TENANTS[slug] ?? {
    slug, name: slug, siteVisit: false, projects: [],
    conversion: { label: "Conversions", description: "Leads that converted", column: "Converted" },
  };
}

/** Does this tenant get the property / site-visit interface? */
export function isSiteVisitTenant(slug?: string): boolean {
  return tenantConfig(slug).siteVisit;
}
