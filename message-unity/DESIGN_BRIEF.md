# FlintBox — Complete Design Brief for Designer

> **App Name:** FlintBox (also referred to as "Message Unity")
> **Purpose:** A unified lead management & messaging platform for real estate businesses. Aggregates leads from WhatsApp, Facebook, Instagram, and Email into one dashboard.
> **Tech Stack (for context):** React + TypeScript frontend, Node.js/Express backend, MongoDB, Socket.IO for real-time messaging.

---

## App-Wide Layout

### Sidebar (Desktop — always visible, 256px wide)
- **Logo** at the top
- **Main Navigation links** (with icon + label):
  - Dashboard
  - Leads Box
  - Unified Inbox
  - Contacts
  - Settings
  - Schedule Leads
  - Schedule *(opens in a new browser tab)*
- **Channels section** (sub-nav below main nav, with section label "CHANNELS"):
  - WhatsApp — shows unread badge count (e.g. `3`)
  - Facebook — shows unread badge count (e.g. `1`)
  - Instagram — shows unread badge count (e.g. `3`)
  - Email — no badge if count is 0
- **Bottom user profile strip:**
  - Avatar (gradient colored circle with initials)
  - User full name + email
  - Logout icon button (right side) — navigates to `/login`
  - Clicking the profile area navigates to Settings

### Top Header Bar (always visible)
- **Mobile only:** Hamburger menu button (opens sidebar drawer)
- **Search bar** (hidden on mobile, visible on sm+): placeholder "Search leads, messages, tags…"
- **Right side:** Notification bell icon + Theme toggle (light/dark)

### Mobile Sidebar Drawer
- Slides in from the left as an overlay
- Has a backdrop blur overlay behind it
- Same content as desktop sidebar
- Closes when a nav link is clicked or backdrop is tapped

### Active Nav State
- Active link gets a gradient primary background with white text and a subtle shadow
- Inactive links are muted text, highlight on hover

---

## Page 1 — Login (`/login`)

### Layout
- Full-screen centered card (max-width: 448px)
- Aurora/gradient background
- Theme toggle in top-right corner

### Elements
1. **Logo** (top-left of card area, links to `/`)
2. **Card** (rounded, bordered, elevated shadow):
   - Heading: "Sign in to FlintBox"
   - Subtext: "Manage every lead from one beautiful inbox."
   - **Email field** (label + input, pre-filled with `alex@flintbox.app`)
   - **Password field** (label + input, pre-filled with `demo1234`) + "Forgot?" link (right-aligned)
   - **Sign in button** (full width, gradient primary, loading state shows "Signing in…")
3. **Footer text:** "New to FlintBox? Create an account" (link to `/register`)
4. **Demo note** below card: "Demo build — any credentials will work."

### Workflow
1. User lands on `/login`
2. Fills email + password (any value works in demo)
3. Clicks "Sign in" → button shows loading state for 600ms
4. Toast notification: "Welcome back, Alex!"
5. Redirects to `/dashboard`

---

## Page 2 — Register (`/register`)

### Layout
- Same full-screen centered card layout as Login
- Aurora background + theme toggle

### Elements
1. **Logo** (links to `/`)
2. **Card:**
   - Heading: "Create your workspace"
   - Subtext: "Free 14-day trial. No credit card required."
   - **First name + Last name** (2-column grid)
   - **Work email** field
   - **Password** field
   - **Create account button** (full width, gradient, loading state: "Creating…")
3. **Footer:** "Already have an account? Sign in" (link to `/login`)

### Workflow
1. User fills all fields
2. Clicks "Create account" → loading for 700ms
3. Toast: "Account created — welcome aboard!"
4. Redirects to `/dashboard`

---

## Page 3 — Dashboard (`/dashboard`)

### Layout
- Max-width 1280px, centered, padded
- Scrollable content area

### Sections (top to bottom)

#### 1. Header
- Greeting: "Good morning, Alex 👋"
- Subtext: "Here's what's happening across your channels today."

#### 2. Stats Cards (2-col on mobile, 4-col on desktop)
Four metric cards, each with:
- Icon in a rounded square (primary/10 background)
- Delta badge (green, top-right, e.g. "+12%")
- Large number value
- Label below

| Metric | Value | Delta |
|---|---|---|
| Total leads | (dynamic) | +12% |
| Open conversations | 24 | +8% |
| Qualified this week | 9 | +3 |
| Response rate | 94% | +2.1% |

#### 3. Channels Section
- Section header: "Channels" + "View all" link (→ `/inbox`)
- 4 channel cards (1-col mobile, 2-col sm, 4-col lg), each card:
  - Channel icon in colored rounded square
  - Arrow icon (top-right, animates on hover)
  - Channel label (muted)
  - Lead count (large bold number, e.g. "3 leads")
  - Badge: "X active" (primary) or "All caught up" (secondary)
  - Entire card is a link to `/inbox/{channel}`
  - Hover: slight lift + elevated shadow

| Channel | Icon Color | Background |
|---|---|---|
| WhatsApp | Green | Green tint |
| Facebook | Blue | Blue tint |
| Instagram | Pink/Purple gradient | Pink tint |
| Email | Orange | Orange tint |

#### 4. Recent Leads Section
- Section header: "Recent leads" + "Open inbox" link (→ `/inbox`)
- Card with a list of up to 6 most recent leads, sorted by last message time
- Each row:
  - Avatar (gradient circle with initials)
  - Lead name + channel badge (colored pill with icon)
  - Last message preview (truncated)
  - Relative timestamp (right side, hidden on mobile)
  - Entire row links to `/inbox/{channel}`

---

## Page 4 — Leads Box (`/leads`)

### Layout
- Max-width 1024px, centered, padded

### Elements
1. **Header:** "Leads Box" + subtext "All your leads across every channel in one place."
2. **4 channel cards** (1-col mobile, 2-col sm, 4-col lg):

Each card:
- Gradient background (channel-specific color)
- Large channel icon in colored rounded square
- Channel label (small, muted)
- Lead count (large bold number)
- "conversation" / "conversations" label
- Arrow icon (top-right, animates on hover)
- Hover: lifts up slightly

| Card | Route on Click | Color Theme |
|---|---|---|
| Facebook Leads | `/leads/facebook` | Blue gradient |
| Instagram Leads | `/inbox/instagram` | Pink/Purple gradient |
| WhatsApp Leads | `/inbox/whatsapp` | Green gradient |
| Email Leads | `/inbox/email` | Orange/Amber gradient |

### Workflow
- Clicking a card navigates to that channel's inbox/leads page
- Lead counts are fetched live from the backend API

---

## Page 5 — Facebook Leads (`/leads/facebook`)

### Layout
- Max-width 896px, centered, padded

### Elements
1. **Header:** Facebook icon (blue) + "Facebook Leads" title + dynamic count subtext
2. **Search bar** (full width, rounded, with search icon)
3. **Loading state:** centered "Loading leads…" text
4. **Error state:** red bordered card with error message
5. **Leads grid** (1-col mobile, 2-col sm, 3-col lg):
   - Each card: gradient avatar circle (initials) + Name + Phone number (with phone icon)
   - Hover: elevated shadow

### Data Source
- Fetched from a public Google Sheet (CSV export URL)
- Parses CSV with `name` and `phone` columns

### Workflow
1. Page loads → fetches Google Sheet CSV
2. Parses and displays leads as cards
3. Search filters by name or phone in real-time

---

## Page 6 — Unified Inbox (`/inbox` and `/inbox/:channel`)

### Layout
- Full height, 3-panel layout:
  - **Left panel** (max 384px): Conversation list
  - **Center panel** (flex-1): Chat view
  - **Right panel** (320px, optional): Lead details

### Left Panel — Conversation List
- **Header:**
  - Title: "{Channel} Inbox" or "Unified Inbox"
  - Lead count subtext
  - Filter dropdown button (funnel icon):
    - Filter by channel options (All, WhatsApp, Facebook, Instagram, Email)
    - Export CSV option
- **Search bar** (rounded, with search icon)
- **Lead list** (scrollable):
  - Each row:
    - Avatar with channel icon badge (bottom-right of avatar)
    - Lead name + relative timestamp
    - Handle/phone/email (muted, truncated)
    - Last message preview
    - Unread count badge (if > 0)
    - Active state: highlighted background
  - On mobile: list hides when a conversation is selected

### Center Panel — Chat View
**Empty state:** "Select a conversation to start."

**Active conversation:**
- **Chat header:**
  - Back button (mobile only)
  - Avatar + name + channel label + handle
  - Call icon button (hidden on mobile)
  - Video icon button (hidden on mobile)
  - More/Details toggle button (⋮)
- **Message area** (scrollable, aurora background):
  - Agent messages: right-aligned, gradient primary bubble, rounded bottom-right flat
  - User messages: left-aligned, card background bubble, rounded bottom-left flat
  - Each bubble: message text + timestamp (small, muted)
- **Input footer:**
  - Paperclip (attach) button
  - Emoji button (hidden on mobile)
  - Textarea (auto-resize, max 128px height, rounded-2xl)
  - Send button (circular, gradient primary, disabled when empty)
  - Enter key sends (Shift+Enter = new line)

### Right Panel — Lead Details (toggled by ⋮ button)
- **Header:** "Lead details" + close (X) button
- **Profile section:** Large avatar + name + handle + status badge
- **Assigned to:** Dropdown to assign to team member
- **Tags section:**
  - Existing tags as removable badges
  - Add tag input + "Add" button
- **Notes section:**
  - Existing notes as cards (text + author + relative time)
  - Textarea + "Add note" button

### Workflow
1. User opens `/inbox` → sees all leads sorted by latest activity
2. User clicks a lead → chat panel opens
3. User types message → Enter or Send button sends it
4. Message appears in chat immediately (optimistic update)
5. User can click ⋮ → details panel slides in from right
6. User can add tags, notes, assign to team member
7. Filter dropdown lets user switch channels or export CSV

---

## Page 7 — WhatsApp Inbox (`/inbox/whatsapp`)

### Layout
- Full height, 2-panel layout styled like WhatsApp Web
- Left: conversation list (white bg, `#f0f2f5` header)
- Right: chat panel (WhatsApp wallpaper pattern, `#ECE5DD` bg)

### Left Panel
- **Header bar** (`#f0f2f5`): WhatsApp logo + "WhatsApp" label
- **Search bar** (`#f0f2f5`): rounded, white input
- **Conversation list:**
  - Each row: avatar + name/number + last message + relative time
  - Active: `#f0f2f5` background
  - Hover: `#f5f6f6`

### Right Panel — Chat
**Empty state:** Large WhatsApp logo (faded) + "Select a conversation to start"

**Active chat:**
- **Header** (`#f0f2f5`): Back button (mobile) + avatar + name + phone number
- **Message area** (WhatsApp wallpaper pattern):
  - User messages: left-aligned, white bubble, flat top-left corner
  - Agent (AI) messages: right-aligned, `#DCF8C6` (green) bubble, flat top-right corner
  - Each bubble: text + timestamp + double-tick (blue) for agent messages
  - Images: displayed inline, clickable to open full size
- **Input bar** (`#f0f2f5`):
  - Paperclip button → opens attachment menu (Image / Document options)
  - File preview strip (shown above input when file selected): thumbnail + filename + size + remove button
  - White rounded textarea
  - Green circular send button (`#25D366`)

### Real-time
- Uses Socket.IO — new messages appear instantly without refresh
- Sends messages via n8n webhook (external automation)

### Workflow
1. Page loads → fetches conversation list from backend
2. First conversation auto-selected
3. User selects conversation → messages load
4. User types + sends → message sent via n8n webhook
5. Incoming messages appear in real-time via Socket.IO
6. Attachment: click paperclip → choose Image or Document → file preview shown → send with optional caption

---

## Page 8 — Facebook Inbox (`/inbox/facebook`)

### Layout
- Full height, 2-panel (+ optional 3rd details panel) layout styled like Facebook Messenger
- White background throughout

### Left Panel
- **Header:** "Chats" title + More (⋯) + Compose (✏) icon buttons
- **Search bar:** rounded, gray background
- **Conversation list:**
  - Each row: avatar (with green online dot) + name + last message preview + relative time
  - Active: blue-50 background
  - Hover: gray-100

### Right Panel — Chat
**Empty state:** Facebook icon (faded) + "Select a conversation to start chatting"

**Active chat:**
- **Header:** Back button (mobile) + avatar + name + More (⋯) button
- **Message area** (white):
  - User messages: left-aligned, gray-100 bubble, rounded bottom-left flat, with avatar
  - Agent messages: right-aligned, purple-600 bubble (white text), rounded bottom-right flat
  - Time group separators between message clusters (> 5 min apart)
  - Images displayed inline
- **Input bar:**
  - Rounded gray textarea ("Aa" placeholder)
  - Emoji button (right inside textarea)
  - Blue send button (circular, icon only)

### Lead Details Panel (toggled by ⋯ button)
- Same structure as Unified Inbox details panel
- Assign to, Tags, Notes sections
- Purple accent color for tags and buttons

### Real-time
- Socket.IO for live incoming messages

### Workflow
1. Page loads → fetches Facebook conversations
2. User selects conversation → messages load
3. Messages grouped by time (5-min clusters with timestamp separators)
4. User sends message → saved to backend + shown in chat
5. ⋯ button toggles lead details panel

---

## Page 9 — Email Inbox (`/inbox/email`)

### Layout
- Full height, 2-panel layout
- Left: conversation list
- Right: email/chat view

### Left Panel
- **Header:** Mail icon + "Email Inbox" title + conversation count
- **Search bar:** rounded, filters by name or email
- **Conversation list:**
  - Each row: avatar + name + email address (blue) + last message + relative time

### Right Panel — Chat
**Empty state:** "Select a conversation to start."

**Active conversation:**
- **Header:** Back button (mobile) + avatar + name + email address
- **Message area** (aurora background):
  - **AI/agent replies:** right-aligned, rendered as full HTML email template (white card with border, shadow) — sanitized HTML rendered inside
  - **User/incoming emails:** left-aligned, plain text bubble (card background)
  - Each message has a timestamp
- **Input footer:**
  - Textarea (auto-resize)
  - Send button (circular, gradient primary)
  - Enter sends, Shift+Enter = new line

### Workflow
1. Page loads → fetches email conversations from backend
2. User selects conversation → email thread loads
3. User types reply → sent via n8n webhook + saved to MongoDB
4. After send, messages re-fetched to show rendered email template
5. Incoming emails shown as plain text bubbles; outgoing shown as rendered HTML email cards

---

## Page 10 — Contacts (`/contacts`)

### Layout
- Max-width 1280px, centered, padded

### Elements
1. **Header:** "Contacts" title + "All leads across every channel." + Export CSV button
2. **Filter bar:**
   - Search input (rounded, full width on mobile)
   - Channel filter pills: All | WhatsApp | Facebook | Instagram | Email
   - Active pill: gradient primary background
3. **Contacts table (desktop):**
   - Columns: Name (avatar + name + handle), Channel (colored pill), Status (badge), Tags (badges), Assigned, Last activity
   - Hover: accent background
4. **Contacts list (mobile):**
   - Each row: avatar + name + handle + channel icon

### Workflow
1. Page loads → fetches contacts from all 3 backend APIs (email, Facebook, WhatsApp)
2. All contacts merged and sorted by last activity
3. Search filters by name, handle, or tag in real-time
4. Channel pills filter by specific channel
5. Export CSV button downloads all visible contacts as a `.csv` file

---

## Page 11 — Schedule Leads (`/schedule-leads`)

### Layout
- Max-width 1024px, centered, padded

### Elements
1. **Header:**
   - Calendar icon in primary-colored rounded square
   - "Schedule Leads" title
   - Dynamic subtext: "X site visits booked"
   - **Refresh button** (right side): spinning icon while loading
2. **Error state:** Red bordered card with error message
3. **Loading skeleton:** 4 animated pulse placeholder rows
4. **Empty state:** Inbox icon + "No visits scheduled yet" + helper text
5. **Desktop table** (hidden on mobile):
   - Columns: #, Name, Phone, Date (primary pill with calendar icon), Time (green pill with clock icon), Booked On
   - Hover: muted background
6. **Mobile cards:**
   - Each card: index + booked date (header row), name, phone, date pill, time pill

### Workflow
1. Page loads → fetches schedule entries from backend
2. Displays all booked site visits
3. Refresh button re-fetches data
4. Data comes from the public Schedule page form submissions

---

## Page 12 — Schedule (`/schedule`) — Public Page (opens in new tab)

### Layout
- Full-screen, dark luxury real estate theme
- Dark navy background (`#0a0f1e` → `#060d1a` gradient)
- Gold accent color (`#c9a227`)
- Decorative elements: building silhouettes (SVG), star particles, glow orbs

### Elements
1. **Gold badge:** "★ Premium Real Estate ★"
2. **Hero heading:**
   - "EASY" (white)
   - "MAKAN" (gold gradient)
   - Subtext: "Find Your Dream Property With Ease"
3. **Stats row:** 500+ Properties | 98% Satisfaction | 10+ Years
4. **White booking card:**
   - Header: Gold map-pin icon + "Book Your Site Visit" + subtext
   - **Form fields** (each with gold-focused border on focus):
     - Full Name (user icon)
     - Mobile Number (phone icon)
     - Date + Time (2-column grid, calendar + clock icons)
   - **Submit button:** Gold gradient, "Schedule Visit →", loading state "Saving…"
   - **Success state:** Gold checkmark icon + "Visit Scheduled!" + "Our expert will contact you shortly."
   - **Trust badges:** ✓ Verified Listings | ✓ Expert Agents | ✓ Free Consultation
5. **Footer:** "© 2025 Easy Makan. All rights reserved."

### Workflow
1. User fills Name, Mobile, Date, Time
2. Clicks "Schedule Visit"
3. Data sent to backend API (`POST /api/schedule`)
4. On success: form replaced with success message for 4 seconds, then form resets
5. On error: red error text shown below form
6. Submitted data appears in the internal "Schedule Leads" page

---

## Page 13 — Settings (`/settings`)

### Layout
- Max-width 768px, centered, padded
- 3 stacked sections (cards)

### Section 1 — Profile
- **Header:** "Profile"
- **Profile preview:** Avatar (64px) + name + role + email
- **Edit form (2-column grid):**
  - Full name input
  - Email input
  - "Save changes" button (gradient primary, loading state: "Saving…")

### Section 2 — Channel Integrations
- **Header:** "Channel integrations"
- **Subtext:** "Connect your business accounts to sync leads automatically."
- **List of 4 channels** (WhatsApp, Facebook, Instagram, Email):
  - Each row: channel icon in colored square + channel name + status text ("Connected and syncing" / "Not connected") + "Active" badge (if connected) + Toggle switch
  - Toggle: connects/disconnects channel, shows toast notification

### Section 3 — Notifications
- **Header:** "Notifications"
- **3 toggle rows:**
  - "Email me when a new lead arrives" (default: ON)
  - "Desktop push for assigned conversations" (default: ON)
  - "Weekly performance digest" (default: OFF)

### Workflow
1. Page loads → fetches current profile from backend
2. User edits name/email → clicks Save → PUT request to backend
3. On success: toast "Profile updated successfully" + sidebar profile refreshes
4. Channel toggles: instant UI update + toast notification
5. Notification toggles: local state only (no backend in current build)

---

## Navigation & Routing Summary

| Route | Page | Auth Required | Notes |
|---|---|---|---|
| `/login` | Login | No | Default entry point |
| `/register` | Register | No | |
| `/schedule` | Schedule (public) | No | Opens in new tab |
| `/` | → redirects to `/dashboard` | Yes | |
| `/dashboard` | Dashboard | Yes | |
| `/leads` | Leads Box | Yes | |
| `/leads/facebook` | Facebook Leads (Google Sheet) | Yes | |
| `/inbox` | Unified Inbox (all channels) | Yes | |
| `/inbox/whatsapp` | WhatsApp Inbox | Yes | Real-time |
| `/inbox/facebook` | Facebook Inbox | Yes | Real-time |
| `/inbox/email` | Email Inbox | Yes | |
| `/inbox/:channel` | Unified Inbox (filtered) | Yes | |
| `/contacts` | Contacts | Yes | |
| `/schedule-leads` | Schedule Leads (internal) | Yes | |
| `/settings` | Settings | Yes | |
| `*` | 404 Not Found | — | |

---

## Key UI Patterns & Design Tokens

### Colors
- **Primary:** Gradient (violet → fuchsia) — used for buttons, active nav, send buttons
- **WhatsApp green:** `#25D366`
- **Facebook blue:** `#1877F2` / blue-600
- **Instagram:** Pink → Purple gradient
- **Email:** Orange/Amber
- **Success:** Green
- **Destructive:** Red

### Typography
- Font: Inter (system)
- Headings: `font-bold tracking-tight`
- Body: `text-sm`
- Muted text: `text-muted-foreground`

### Spacing & Shape
- Cards: `rounded-2xl` with `border border-border shadow-elegant`
- Buttons: `rounded-full` (pill) or `rounded-lg`
- Avatars: circular gradient with initials

### Themes
- Light and Dark mode supported (toggle in header)
- Aurora background: subtle gradient used on auth pages and message areas

### Responsive Breakpoints
- Mobile: single column, sidebar hidden (drawer)
- `sm` (640px+): 2-column grids
- `md` (768px+): sidebar visible, dual-panel layouts
- `lg` (1024px+): 3-panel layouts (with details panel)

### Real-time Indicators
- WhatsApp & Facebook inboxes use Socket.IO
- New messages appear without page refresh
- Conversation list updates automatically when new messages arrive

### Toast Notifications
- Used throughout for: login success, profile saved, message sent errors, export success, channel connect/disconnect

---

## Backend API Endpoints (for context)

| Method | Endpoint | Used By |
|---|---|---|
| GET | `/profile` | Settings, Sidebar |
| PUT | `/profile` | Settings |
| GET | `/conversations` | Email Inbox, Dashboard, Contacts |
| GET | `/api/chat/:email` | Email Inbox |
| POST | `/messages` | Email Inbox (send) |
| GET | `/fb/conversations` | Facebook Inbox, Dashboard, Contacts |
| GET | `/fb/messages?senderId=` | Facebook Inbox |
| POST | `/fb/messages` | Facebook Inbox (send) |
| GET | `/wp/conversations` | WhatsApp Inbox, Dashboard, Contacts |
| GET | `/wp/messages?number=` | WhatsApp Inbox |
| GET | `/api/schedule` | Schedule Leads |
| POST | `/api/schedule` | Schedule (public form) |

### External Webhooks (n8n automation)
- WhatsApp send: `POST https://n8n.flintdeorient.in/webhook-test/whatsapp`
- Email reply: `POST https://n8n.flintdeorient.in/webhook-test/send-reply`
