# Spinly Pilot: Architecture and Scope (v1)

> **Update:** superseded where different by what was built (see `app/README.md`). Changes: login is email and password
> (Google optional); QC is folded into the rider's collect step; insurance is option B (customer declares each
> garment's value, Rs 500 cap per piece, flat Rs 5 per order).

Status: proposed, awaiting owner go-ahead.
Audience: real pilot users (friends and family), one hostel or building, small batch.

---

## 1. Pilot goal

Prove the operating loop works end to end with real people, not just that the screens look good:

> Customer books, rider picks up and counts, dhobi washes and irons on time, rider delivers, customer pays and rates.

What the pilot must answer:

| Question | Measured by |
|---|---|
| Do people book and rebook? | repeat order rate over 4 weeks |
| Do dhobis hit the deadline? | % orders ready before due time (target above 95%) |
| Is quality acceptable? | rewash rate (target below 2%), rating |
| Is count mismatch manageable? | estimated vs verified item count gap |
| Is anything lost or damaged? | issues per 100 orders |
| Does the margin hold? | revenue, dhobi payout, cost per order |

Pilot size: about 20 to 50 customers, 2 to 3 dhobis, 1 to 2 riders, 1 admin (the owner).

---

## 2. Decisions locked in

| Topic | Decision |
|---|---|
| Platform | One installable web app (PWA). Works on Android and iPhone, no app store. |
| Dhobi choice | Platform assigns. Customer does not pick. Rating is given on the order. |
| Services at launch | Wash and Iron, Iron only. Dry cleaning and sneaker care are in the catalog but switched off. |
| Insurance | Optional, flat Rs 5 per order. Claims capped at Rs 500 per piece. Reviewed by a human (no AI). |
| Prices | From the pitch deck price table (section 6). Stored as data, editable by admin. |
| Pickup | Fixed daily slots, not on-demand. |
| Payment | Pay on delivery (cash or UPI), marked as collected by the rider. No payment gateway in the pilot. |
| Tracking | Status timeline, not live GPS. |
| Hosting | Free tier (section 4). |

Assumptions to confirm:
1. Rs 5 insurance is per order, not per item. Your deck said Rs 0.50 per item on one slide and Rs 5 on another.
2. Default turnaround is 48 hours from pickup. This is configurable per service.
3. Pickup and delivery are free (matches the deck).

---

## 3. Architecture

```
 Phones (Android / iPhone)                Laptop (admin)
   Installed PWA                              Browser
        |                                       |
        +----------------- HTTPS ---------------+
                            |
              Static React app (Cloudflare Pages)
                            |
                 Supabase (free tier)
          +-----------+-----------+-----------+
          | Postgres  |   Auth    |  Storage  |
          | + RLS     | (email /  | (photos,  |
          | + RPC fns | Google)   |  private) |
          +-----------+-----------+-----------+
                     Realtime (order status)
```

**One app, four role-based experiences.** After login the user's role decides the home screen:

| Role | Route | Device | Notes |
|---|---|---|---|
| customer | `/` | phone | bottom tab bar |
| rider | `/rider` | phone | one task at a time, large buttons |
| dhobi | `/dhobi` | phone or tablet | queue with due timers |
| admin | `/admin` | laptop first | tables, filters, assignment |

**Stack**

| Layer | Choice | Why |
|---|---|---|
| UI | React, TypeScript, Vite | Fast, simple, static output |
| Styling | Tailwind CSS + shadcn/ui (Radix) | Accessible primitives, premium look with little effort |
| Icons | Lucide | Consistent line icons |
| PWA | vite-plugin-pwa | Installable, offline shell, caching |
| Data | Supabase Postgres | Free tier, relational, row-level security |
| Business rules | Postgres functions (RPC) and RLS | No server to host. Status changes are validated in the database. |
| Auth | Supabase Auth | Google sign-in and email for customers. Admin-created accounts for riders and dhobis. |
| Files | Supabase Storage (private bucket) | Pickup and handover photos, signed URLs |
| Realtime | Supabase Realtime | Live status without polling |
| Hosting | Cloudflare Pages | Free, unlimited bandwidth, commercial use allowed |

**Why no custom backend:** with RLS plus RPC functions, a static frontend is secure and there is nothing to run, patch or pay for. A server (for example Edge Functions) is added only when needed (payments, WhatsApp API).

### Key data model

```
profiles        id, role, name, phone, building_id
buildings       id, name, address, default_dhobi_id
dhobis          id, name, contact, active, user_id
services        id, name, active, tat_hours
items           id, name
prices          service_id, item_id, price
slots           id, label, start_time, end_time, cutoff_time
orders          id, customer_id, building_id, address_text, notes,
                pickup_date, pickup_slot_id, status, rider_id, dhobi_id,
                est_total, final_total, insurance_opted, insurance_fee,
                payment_status, payment_method, due_at, created_at
order_items     order_id, service_id, item_id, est_qty, verified_qty,
                unit_price
order_events    order_id, status, actor_id, note, created_at   (audit log)
order_photos    order_id, stage, path, uploaded_by, created_at
ratings         order_id, dhobi_stars, rider_stars, comment
issues          order_id, type, description, photo_paths, status,
                resolution, payout_amount
```

`order_events` is the audit log, and it also drives the customer timeline.

### Order lifecycle (enforced in the database)

```
PLACED
  -> PICKUP_SCHEDULED     (admin assigns rider + dhobi)
  -> PICKED_UP            (rider verifies count, takes photos)
  -> AT_DHOBI             (dhobi confirms receipt and count)
  -> IN_PROCESS
  -> READY                (dhobi marks done)
  -> QC_PASSED            (admin or rider spot-check before delivery)
  -> OUT_FOR_DELIVERY
  -> DELIVERED            (payment collected)
  -> COMPLETED            (customer rated, or auto-complete after 48 hours)

Side exits: CANCELLED (before pickup), ISSUE_RAISED (any time after pickup)
```

Rules:
- Only the allowed role can make each transition.
- Customer can cancel only before pickup.
- Final bill is computed from `verified_qty`, and the customer confirms it at pickup.
- A count mismatch between the rider and the dhobi flags the order for the admin.

### Security

- RLS on every table. Customers see only their own orders. Riders see only assigned orders. Dhobis see only their orders (with no customer phone or address beyond what is needed). Admin sees all.
- Photos live in a private bucket and are served by signed URLs.
- No service-role key in the frontend. Ever.
- Riders and dhobis are created by the admin, with no public sign-up for those roles.

---

## 4. Free-tier hosting

| Piece | Service | Free limit | Watch out for |
|---|---|---|---|
| Frontend | **Cloudflare Pages** (recommended) | Unlimited bandwidth, 500 builds a month | None for this app |
| Database, auth, storage | **Supabase Free** | 500 MB DB, 1 GB storage, 50k MAU | **Pauses after 7 days of inactivity** (fine during a pilot, resume with one click). No automatic backups, so export weekly. |

Alternatives for the frontend:
- **Netlify Free**: also easy and allows commercial use. Limited to 100 GB bandwidth a month.
- **Vercel Hobby**: easiest of all, but its terms are for non-commercial use. Once real money changes hands it is a grey area. I avoid it for this reason.
- **Firebase** (Spark plan): works, but its NoSQL model is a poor fit for relational orders and billing.

Mitigations:
- Compress photos in the browser to about 200 KB before upload. That is roughly 5,000 photos in 1 GB, plenty for a pilot.
- Weekly database export to protect against free-tier limits.
- Total cost: Rs 0 a month. Optional later: custom domain (about Rs 800 a year).

### Why not phone OTP login?
SMS OTP costs money and, in India, needs DLT registration. Free pilot login is Google sign-in or an email magic link for customers. Phone number is collected as a profile field (the rider needs it). Phone OTP comes in phase 2.

### Android and iPhone: what works
| Feature | Android | iPhone |
|---|---|---|
| Install to home screen | Yes (prompt) | Yes (Share, then Add to Home Screen). We will show a guided prompt. |
| Camera for photos | Yes | Yes |
| Push notifications | Yes | Only after install to home screen (iOS 16.4+) |
| Live background GPS | Limited | No (so we use status-based tracking) |
| Open Google Maps / WhatsApp | Yes | Yes |

For the pilot, notifications are in-app (realtime) plus admin-triggered WhatsApp: a "Send update" button opens WhatsApp with a prefilled message. Free, and it uses the channel Indian users already watch.

---

## 5. Pilot scope

### In scope (must build)

**Customer**
- Sign in (Google or email), profile with name, phone, building, flat or room
- Browse services, pick items and quantities, live estimated total
- Choose pickup date and slot, optional insurance toggle (Rs 5)
- Order confirmation, order list, order detail with status timeline
- Review final bill after rider count, confirm
- Rate the order (dhobi quality and rider experience, 1 to 5 stars, optional comment)
- Report an issue with photos
- Install-to-home-screen prompt

**Rider**
- Today's tasks grouped by slot: pickups and drops
- Open address in Google Maps, call customer
- Pickup flow: count per item, photo of the bag and items, confirm with customer
- Hand-over to the dhobi
- Delivery flow: mark delivered, collect payment (cash or UPI), photo optional
- Works on a weak connection (queue uploads and retry)

**Dhobi**
- Incoming queue with due-by timer (turns amber, then red when late)
- Accept, verify received count, flag mismatches
- Update status: In process, Ready
- History of completed orders

**Admin**
- Orders table with filters, search, and a live status board
- Assign rider and dhobi to an order (dhobi defaults from the building)
- Resolve mismatches and issues, approve or reject claims
- Edit price list and toggle services on or off
- Manage buildings, slots, users (create riders and dhobis)
- Dhobi payout summary (73% of revenue, per dhobi, per week)
- Dhobi scorecard: on-time %, rewash %, average rating
- "Send WhatsApp update" button on every order
- CSV export

### Out of scope (pilot)
AI garment scan, AI damage detection, live GPS tracking, in-app maps, payment gateway, phone OTP, wallet, referrals, subscriptions, express pickup, dry cleaning and sneaker care (catalog entries exist but are disabled), multi-city, automated route optimisation, native app store apps, customer choosing a dhobi, in-app chat.

### Phase 2 (after the pilot proves the loop)
Phone OTP, payment gateway (UPI), WhatsApp Business API, recurring weekly pickups, hostel batch dashboards, dry cleaning and sneakers, push notifications, rider route batching.

---

## 6. Seed data

Services: **Wash and Iron**, **Iron**. Disabled for now: Dry Clean, Sneaker Care.

| Item | Iron | Wash and Iron | Dry clean (off) |
|---|---|---|---|
| T-shirt | 14 | 26 | 85 |
| Pant | 14 | 29 | 85 |
| Shirt | 14 | 26 | 85 |
| Shorts | 11 | 25 | 80 |
| Bed sheet | 40 | 80 | 130 |
| Pyjama | 14 | 32 | 95 |
| Kurta | 19 | 39 | 145 |
| Suit | 45 | 99 | 320 |

Sneaker care (off): Sneakers 350, Sports shoes 375, Loafers and heels 400, Boots 600.

Slots (editable): Morning 8 to 10, Afternoon 12 to 2, Evening 6 to 8. Booking cutoff for a slot is 2 hours before it starts.

---

## 7. UX and design principles

**Look and feel: clean and premium**
- Brand palette taken from the Spinly logo: deep navy for text and primary actions, bright blue accent, soft off-white backgrounds. Colour is used sparingly so the accent means something.
- One typeface family (Plus Jakarta Sans or Inter), clear scale, generous whitespace, 8-point spacing grid.
- Rounded corners (14 to 16 px), soft low-contrast shadows, no heavy borders.
- Line icons only (Lucide), no emoji in the interface.
- Subtle motion (150 to 250 ms) and a reduced-motion fallback.
- Light mode only for the pilot. Colour tokens are structured so dark mode can be added later.

**Mobile UX best practices**
- Design for thumbs: primary actions in the bottom third, bottom tab bar for customers, sticky bottom CTA showing the live total.
- Touch targets at least 48 px. Rider screens use even larger buttons.
- Progressive disclosure: booking is a short step flow (items, slot, review) rather than one long form.
- Quantity steppers (minus, number, plus) instead of typing.
- Always show system status: a timeline for orders, skeleton loaders instead of spinners, optimistic updates, clear success states.
- Forgiving: confirm before destructive actions (cancel), allow edits before pickup, plain-language errors with a next step.
- Empty states that explain what to do next.
- Trust cues at the right moments: insurance option explained in one line, photo proof, "you confirm the final bill".
- Accessibility: WCAG AA contrast, visible focus states, labelled inputs, text scales with system settings, status is never conveyed by colour alone.
- Fast: code-split by role, images compressed, app shell cached.

**Role-specific**
- Customer: calm, minimal, reassuring.
- Rider: high contrast, one task per screen, big buttons, works in sunlight and one-handed.
- Dhobi: glanceable queue, timers prominent.
- Admin: dense but tidy tables, keyboard-friendly, desktop first.

---

## 8. Build plan

| Milestone | Deliverable |
|---|---|
| M0 Setup | Repo, Supabase project, schema, RLS, seed data, design tokens, CI deploy to Cloudflare Pages |
| M1 Customer | Auth, booking flow, orders list, timeline |
| M2 Admin | Orders board, assignment, price and slot editor, users |
| M3 Rider | Task list, pickup count and photos, delivery and payment |
| M4 Dhobi | Queue, receive and verify, status updates, due timers |
| M5 Close the loop | Bill confirmation, ratings, issues and claims, payouts, scorecards, WhatsApp updates |
| M6 Polish and test | PWA install flow, offline handling, QA on a real Android and iPhone, seed pilot accounts |

Each milestone is usable on its own. After M3 you can run a manual pickup test.

---

## 9. Pilot risks and how the design handles them

| Risk | Handling |
|---|---|
| Garment loss or damage | Photos at pickup, count verified by the dhobi, audit log, Rs 5 insurance with admin-reviewed claims |
| Dhobi late | Due-by timer, red state, admin sees late orders first |
| Count disputes | Rider verifies at the door, customer confirms the final bill |
| Rider weak signal | Offline queue for actions and uploads |
| iPhone limitations | Status-based tracking, install guide, WhatsApp for alerts |
| Supabase free tier pauses | Weekly export, keep it active with regular use |
| Free-tier storage fills | Client-side photo compression |
| Real money handling | Cash and UPI collected by the rider, reconciled by the admin in M5 |
