# New Tenant Template

When onboarding a new client, copy this folder:

cp -r tenants/_template tenants/<new-client-slug>

Then fill in placeholder values in all files.

## Onboarding Steps Checklist
1. Get tenant_id from MongoDB after creating tenant doc
2. Fill config.json with all <placeholder> values
3. Write system-prompt.md for their use case
4. Set up n8n container on VPS
5. Configure Meta WhatsApp
6. Set up subdomain + Apache vhost + SSL
7. Test end-to-end
8. Hand over to client

See docs/onboarding-new-tenant.md for full details.
