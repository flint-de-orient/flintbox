# Onboarding a New Tenant — Checklist

Estimated time: 4-6 hours (will reduce to 30 min once automated).

## Pre-requisites from Client
- Business name + full contact details
- WhatsApp Business number ready (or new one to register)
- Meta Business Manager access (or create under our BM)
- Logo + brand colors (hex codes)
- Data: products/services/courses for AI knowledge
- Decision on subdomain name

## Step 1 — MongoDB Setup
- Create tenant document in flintbox.tenants collection
- Copy the new _id ObjectId
- Create initial admin user in flintbox.users with tenant_id set
- Generate temp password, save for handover

## Step 2 — Repository
- cp -r tenants/_template tenants/<slug>
- Fill in config.json with real values
- Write system-prompt.md
- Update README.md and client-info.md
- Commit + push

## Step 3 — n8n Container
- SSH to VPS
- Pick next free port (5680, 5681, ...)
- Create new docker-compose entry for n8n-<slug>
- docker compose up -d to start
- Access at https://n8n-<slug>.flintdeorient.in
- Import workflow JSON from existing tenant (modify webhook + IDs)
- Set credentials (Meta token, MongoDB, Gemini API)
- Activate workflow

## Step 4 — Meta WhatsApp
- Register WABA + phone number in Meta Business Manager
- Get phone_number_id, waba_id — paste into config.json
- Set webhook URL: https://<n8n-url>/webhook/wp
- Subscribe to messages, message_status events
- Generate System User token, paste into n8n credentials

## Step 5 — Apache + DNS + SSL
- Add A record: <slug>.flintdeorient.in → 72.61.250.91 (Hostinger DNS)
- Wait for DNS propagation (~5-30 min)
- Create Apache vhost in /etc/apache2/sites-available/<slug>.flintdeorient.in.conf
- Enable: a2ensite <slug>.flintdeorient.in && systemctl reload apache2
- SSL: certbot --apache -d <slug>.flintdeorient.in

## Step 6 — Test End-to-End
- Send test WhatsApp to business number → AI responds correctly
- Login to flintbox.io as new tenant admin → see inbox
- Test outbound message (agent reply from UI)
- Verify lead capture works
- Test multilingual responses if applicable

## Step 7 — Handover
- Send admin credentials to client (secure channel)
- Schedule 30-min onboarding call
- Walk through inbox, leads, AI replies
- Provide help docs link
- Set up monthly billing in Razorpay
