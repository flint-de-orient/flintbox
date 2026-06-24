# FlintBox Architecture

## What is FlintBox
Multi-tenant WhatsApp Business CRM + AI chatbot SaaS platform.
Built by Flint De Orient Marketing & Technology Pvt. Ltd.

## Active Tenants
- Nawjan Institute of Nursing — nursing college admissions chatbot
- Easymakan Dev Corp — real estate sales chatbot (4th Avenue, Aponjon, Green Vista)

## Stack
- Backend: Node.js + Express + MongoDB + Socket.IO (multi-tenant via AsyncLocalStorage)
- Frontend: React + Vite + TypeScript + Tailwind (folder: message-unity)
- Automation: n8n (one Docker container per tenant)
- AI: Gemini via n8n AI Agent node
- WhatsApp: Meta Cloud API (per-tenant WABA)
- Hosting: Hostinger KVM 4 VPS (72.61.250.91), Apache reverse proxy, Let's Encrypt SSL

## Multi-tenancy Model
- Single MongoDB database flintbox with tenant_id field on every document
- Tenant resolved from JWT or webhook tenant_slug
- Compound indexes: { tenant_id, <field> } on user_sessions, wp_messages, leads
- Each tenant gets its own n8n Docker container, its own WABA + phone number, its own subdomain, and its own AI system prompt.

## Inbound WhatsApp Request Flow
1. Customer sends WhatsApp message
2. Meta → n8n webhook (per tenant)
3. n8n: Filter → Save user msg to backend → AI Agent → Parser → Switch → Send WhatsApp
4. Send response also logs to backend wp_messages collection
5. FlintBox UI receives via Socket.IO and displays in inbox

## Outbound (agent reply) Flow
1. Agent types reply in FlintBox UI inbox
2. Frontend → backend → n8n webhook
3. n8n → WhatsApp Cloud API
4. Logged to wp_messages with sender: 'human'
