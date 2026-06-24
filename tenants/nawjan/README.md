# Nawjan Institute of Nursing

WhatsApp inquiry chatbot + lead management for Nawjan nursing college.

## What's in this folder
- config.json — tenant settings (IDs, contacts, n8n)
- system-prompt.md — AI agent system prompt (source of truth, sync to n8n)
- n8n-workflow-export.json — exported workflow backup
- client-info.md — client contact, contract, billing details

## Quick info
- WhatsApp Business Number: <fill in>
- Admin login: nawjaninstituteofnursing02@gmail.com
- Active since: <fill in date>
- n8n container: n8n-nawjan-n8n-nawjan-1

## To update AI prompt
1. Edit system-prompt.md in this folder
2. Copy the content
3. Open n8n in browser → Nawjan workflow → AI Agent node → paste into System Message
4. Save n8n workflow
5. Commit changes to git
