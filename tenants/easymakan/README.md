# Easymakan Dev Corp

WhatsApp real estate sales chatbot for Easymakan (4th Avenue, Aponjon Housing, Green Vista).

## What's in this folder
- config.json — tenant settings (IDs, contacts, n8n)
- system-prompt.md — AI agent system prompt (source of truth, sync to n8n)
- n8n-workflow-export.json — exported workflow backup
- client-info.md — client contact, contract, billing details

## Quick info
- WhatsApp Business Number: <fill in>
- Office: Unit 320, PS Abacus, Action Area IIE, Newtown, Kolkata - 700161
- Phone: +91 8731807899 / +91 8777654651
- Email: easymakandev@gmail.com
- n8n container: <fill in container name>

## To update AI prompt
1. Edit system-prompt.md in this folder
2. Copy the content
3. Open n8n in browser → Easymakan workflow → AI Agent node → paste into System Message
4. Save n8n workflow
5. Commit changes to git
