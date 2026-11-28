# SalvageLens

**SalvageLens** turns e-waste into reclaimable parts. Snap a device photo, let Gemini classify it and flag hazards, then keep it in your personal inventory—or list it to the Greater Sudbury catalog so another maker can claim it, meet up, and salvage what they need. High-voltage lockouts never hit the public feed; they route to certified depots instead.

Built as a Turborepo monorepo: **Next.js PWA** (Netlify) · **NestJS API** (Railway) · **Supabase** (auth, Postgres/PostGIS, Storage, Realtime).

---

## Features

### Vision scan → inventory first
- Camera / photo upload on **Scan**; Gemini vision identifies the device, estimates salvageable parts, and runs the hazard gate.
- Every new scan lands as **`UNLISTED` in your Inventory**—nothing auto-publishes to the catalog.
- You can leave Scan while the model runs; an in-app toast fires when the result is ready (with a deep link to the device).

### Personal inventory & listing
- **Inventory** holds your devices: unlisted scans, live listings, lockouts, and in-flight claims.
- **List / publish** moves a safe device `UNLISTED` → `AVAILABLE` after you drop a **Leaflet meetup pin** (optional landmark label).
- **Unlist** returns a live listing to inventory without deleting it.
- Wishlist matching runs on publish, not on scan.

### Public catalog & claims
- **Catalog** shows others’ listed, non-lockout devices (`AVAILABLE` / `CLAIMED`) around Sudbury.
- Claiming is a **request**: status starts `PENDING_APPROVAL`; the owner must **approve** or **reject**.
- Approve → device `CLAIMED`, handoff PIN shown once to the owner; reject → `CANCELLED`.
- Owners cannot claim or report their own listings.
- Completed handoffs **archive** off live catalog/inventory feeds.

### Meetup pin & hide-until-approved
- Publishing requires a meetup pin on the map.
- **Hide-until-approved** defaults **on**: the catalog shows a fuzzed (~2 km) location; exact coords are revealed only to the **owner** and the **approved claimer**.
- Turn it off if you want the exact pin public.

### Claim chat
- Owner ↔ requester messaging from `PENDING_APPROVAL` onward (through `ACTIVE`).
- Stored in Supabase `claim_messages` with RLS; server-side word-list + spam/length checks (no AI moderation in v1).

### High-voltage lockouts
- Devices flagged `HIGH_VOLTAGE_LOCKOUT` stay **inventory-only**—never the public catalog.
- Route them to a **Sudbury certified depot** (`DROPOFF_ROUTED`) instead of peer meetup.

### Depots (Greater Sudbury)
- **Depots** lists real municipal / known disposal centers for lockouts and responsible drop-off.
- Seed geography and pins are Greater Sudbury, Ontario—not a generic demo city.

### Impact
- **Impact** tracks community salvage progress (community totals + leaderboard) so donors and harvesters can see what they’ve kept out of landfill.

### Notifications
- **In-app HeroUI toasts** while the tab is visible: scan finished, claim chat, list/unlist, claim request/approve/reject, handoff/drop-off complete, depot routed.
- **Web Push** (VAPID + service worker) for the **same lifecycle events when away** (tab hidden / no live client), plus background-only kinds: wishlist match on publish, claim expiry, depot reminder.

### Account, auth & PWA
- **Email/password** auth via Supabase (sign up / sign in).
- **Account** (via the AuthMenu username): profile, theme, **Install app**, and push subscription—no separate Settings nav item.
- Installable **PWA**, fully **mobile-responsive** across Scan, Catalog, Inventory, Impact, Depots, Claims, and Account.

### Navigation

| Primary | Secondary | Account |
|---------|-----------|---------|
| Scan · Catalog · Inventory · Impact | Depots · Claims | AuthMenu → Account (theme, install, push, sign out) |

---

## Tutorial / How to use

A short happy-path walkthrough (donor + harvester). Seeded demo users (after seed) sign in with password **`demo-seed-only`**:

| Email | Role |
|-------|------|
| `donor@example.com` | Donor |
| `harvester@example.com` | Harvester |
| `robotics@example.edu` | Org / wishlist style |

### 1. Sign up or sign in
Open the app → **Sign up** with email/password, or sign in with a seed account. Use the AuthMenu username for **Account**.

### 2. Scan a device
Go to **Scan**, capture or upload a photo, and submit. Wait for the toast (or stay on the page). The device appears in **Inventory** as unlisted—not in Catalog yet.

### 3. Review inventory
Open **Inventory**. Check the classification, parts, hazard banner, and photo. Lockouts stay here and offer depot routing; safe devices can be listed.

### 4. List to the catalog
On a safe unlisted device, choose **List / Publish**. Drop the **meetup pin**, optionally add a label, leave **hide-until-approved** on (recommended), and publish. The device shows up in **Catalog** for others.

### 5. Claim & approve
As another user, browse **Catalog**, open a listing, and **Request claim**. The owner gets a toast/push. Owner opens **Claims**, reviews the request, and **Approves** (or rejects). On approve, the owner sees the handoff PIN once.

### 6. Meetup chat
After the request exists, use **claim chat** to coordinate pickup. With hide-until-approved on, the claimer only sees the exact meetup pin once approved.

### 7. Handoff or depot drop-off
Meet, exchange the PIN / complete handoff in-app → claim archives. For lockouts, pick a **Depot**, route drop-off, and mark complete when done.

### 8. Check impact
Visit **Impact** to see community totals and how your salvage activity stacks up.

### 9. Install & stay notified
On **Account**, use **Install app** (supported browsers) and enable **Web Push** so scan/claim/chat/handoff and match alerts reach you when the tab isn’t open. Installed PWA relaunch opens **Catalog** when signed in (landing when signed out). In-app toasts cover the same events while the tab is visible (no duplicate push).

---

## Stack

| Layer | Choice |
|-------|--------|
| Monorepo | Turborepo + pnpm |
| Web | Next.js 15 App Router PWA → **Netlify** |
| API | NestJS + Fastify (always-on) → **Railway** |
| Data / auth | Hosted **Supabase** (Postgres, PostGIS, `vector`, Storage, Realtime, email/password) |
| Vision & embeddings | **Gemini** only (no OpenAI) |
| Maps | **Leaflet** meetup pin + catalog geography |
| UI | HeroUI · mobile-first · theme toggle |
| Alerts | HeroUI toasts + Web Push (VAPID) — no Discord / Twilio |

### Workspaces

| Path | Role |
|------|------|
| `apps/web` | Next.js PWA (`public/sw.js` + manifest; Account → Install app) |
| `apps/api` | NestJS API — vision, embeddings, iFixit teardown, matching, cron, push |
| `packages/shared` | Zod contracts + inferred types (no `any` / `as`) |
| `supabase/` | Migrations, seed, CLI config — see [`supabase/README.md`](./supabase/README.md) |

---

## Local development

1. Copy env from [`.env.example`](./.env.example) into `apps/api/.env` and `apps/web/.env.local` (or a root `.env` your tooling loads). Fill hosted Supabase URL + publishable/secret keys, Gemini API key, and VAPID keys—**never commit secrets**.
2. `pnpm install`
3. `pnpm typecheck` · shared tests: `pnpm --filter @salvagelens/shared test`
4. Dev servers:
   ```bash
   pnpm --filter @salvagelens/api dev   # http://localhost:3001
   pnpm --filter @salvagelens/web dev   # http://localhost:3000
   ```
5. Health: `curl -s localhost:3001/api/v1/health`

Optional embedding-dimension probe (defaults to **768** without a key):

```bash
node scripts/probe-embed-dims.mjs
# or: GOOGLE_GENERATIVE_AI_API_KEY=... node scripts/probe-embed-dims.mjs
```

Deeper hosted setup (Supabase Auth email/password, Gemini, VAPID, iFixit, seed refresh) lives in the project config docs (`docs/config-you-do.md`, `docs/external-services-setup.md`) and [`supabase/README.md`](./supabase/README.md). Prefer JWKS for API JWT validation; legacy `SUPABASE_JWT_SECRET` is optional.

**Seed password:** `demo-seed-only` (see emails in the tutorial above).

---

## Deploy pointers

| Service | Host | Notes |
|---------|------|-------|
| Web PWA | **Netlify** | Point `NEXT_PUBLIC_API_URL` at the Railway API |
| Nest API | **Railway** (always-on) | Cron expiry + Web Push need a persistent process—not serverless |
| DB / Auth / Storage | **Hosted Supabase** | Email+password provider; Site URL = prod web origin |

Do **not** deploy the API as Vercel/Netlify serverless functions. Mirror env names from `.env.example`; keep secret keys server-side only.

---

## Product notes

- Scans → **inventory first**; catalog only after explicit list/publish.
- **Lockouts** never appear in the public catalog; depot route only.
- Claims always need **owner approval** before handoff.
- Hide-until-approved fuzzes catalog coords; exact meetup via privileged RPC for owner + approved claimer.
- Realtime catalog reads: authenticated clients can `SELECT` non-lockout `AVAILABLE` / `CLAIMED` devices; `UNLISTED` stays owner-only.
- Hazard pipeline: `overrideHazardFromText` → `applyHazardGate`.
- AI, iFixit, embeddings, and cron live in NestJS—not Next.js Route Handlers.
