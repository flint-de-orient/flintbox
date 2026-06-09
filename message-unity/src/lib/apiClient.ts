// Global API auth wrapper.
//
// The app calls the backend with native fetch in ~20 places. Rather than edit each
// one, we wrap window.fetch ONCE: every request to the backend proxy (/api-backend)
// automatically carries the logged-in user's bearer token and tenant id. Requests
// to anything else (e.g. external n8n webhooks) are left untouched.
//
// Imported for its side effect in main.tsx, before <App/> renders.

const API_PREFIX = "/api-backend";

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return (input as Request).url ?? "";
}

const originalFetch = window.fetch.bind(window);

window.fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = urlOf(input);

  if (url.startsWith(API_PREFIX)) {
    const token    = localStorage.getItem("token");
    const tenantId = localStorage.getItem("tenantId");

    const headers = new Headers(
      init.headers ?? (input instanceof Request ? input.headers : undefined)
    );
    if (token)    headers.set("Authorization", `Bearer ${token}`);
    if (tenantId) headers.set("x-tenant-id", tenantId);

    init = { ...init, headers };
  }

  return originalFetch(input as RequestInfo, init);
};

export {};
