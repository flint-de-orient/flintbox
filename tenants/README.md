# Tenants

Per-tenant configuration only — NOT code. Code stays shared in backend/ and message-unity/.

Each tenant folder contains:
- config.json — IDs, contact, WABA, n8n, branding
- system-prompt.md — AI agent prompt (source of truth)
- n8n-workflow-export.json — workflow backup
- client-info.md — client contact + billing
- README.md — tenant overview

## Active Tenants
- Nawjan Institute of Nursing — see nawjan/README.md
- Easymakan Dev Corp — see easymakan/README.md

## Adding a New Tenant
Copy _template/ and fill in the values. See ../docs/onboarding-new-tenant.md.
