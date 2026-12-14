# ANTIGRAVITY — Crowd Intelligence & Event Safety Platform

> **The force that counteracts the crushing gravity of crowds.**

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FGift-World%2Fantigravity)

ANTIGRAVITY is a real-time crowd intelligence, life-safety, anti-theft, and cashless ticketing platform purpose-built for high-density live events across Kenya and Africa.

On December 20, 2025, 20-year-old Kenyan university student **Karen Lojore** was crushed to death in a stampede at Nyayo National Stadium during a concert. There was no crowd monitoring, no density tracking, no automated alerts, and no accountability. ANTIGRAVITY was engineered to eliminate stampedes and crowd crushes forever.

---

## 🚀 One-Click Cloud Deployment (Vercel)

Click the button below to deploy your own instance of ANTIGRAVITY to Vercel in 60 seconds with automated SPA rewrites and edge performance:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FGift-World%2Fantigravity)

---

## 🚀 Key Modules & Capabilities

### 1. Live Event Command Center (NASA Mission Control)
- **Venue Heatmap**: Live density (people/m²) per zone from steward headcounts (and later cameras/sensors), plus venue occupancy from gate scans.
- **Automatic Safety Alerts**: The database raises a warning at 4.5/m² and a critical alert plus a crush-risk incident at 5.5/m²; gates refuse entry when the venue reaches safe capacity.
- **Gate Flow Radar**: Dual bar chart tracking ingress vs egress throughput per minute and highlighting bottlenecks.
- **Tactical Comms Broadcaster**: Push instantaneous notifications to Security Squads, Paramedics, or specific Stadium Sectors.
- **Web Audio Synthesizer**: Zero-dependency programmatic sound generator for scan chimes, warning pulses, and mission-control sirens.

### 2. Gate Scanner Mobile PWA (`/scanner`)
- Turnstile QR scanner with sub-second device-bound validation.
- Flags counterfeits, duplicates, and revoked passes with distinct audio chimes and red/green flash feedback.
- Offline sync queue for intermittent 3G stadium connectivity.

### 3. Attendee Mobile App (`/app`)
- **Smart Passes**: QR passes signed on the server and valid for one entry.
- **Guardian Mode**: Anti-theft BLE tethering with high-decibel alarm, tamper lock screen, and GPS location streaming.
- **Cashless Wristband Wallet**: M-Pesa STK push top-ups and instant 1-tap food/drink purchases.
- **Live Safety Exit Beacon**: Real-time crowd radar with dynamic directional compass pointing to nearest uncongested exit.

---

## 🛠️ Tech Stack
- **Frontend**: React 18+, Vite, TypeScript, Tailwind CSS, Framer Motion, Recharts, Lucide Icons, Zustand, QRCode.react.
- **Audio Engine**: Web Audio API Procedural Synthesizer.
- **Backend / Database**: Supabase (PostgreSQL, Realtime Pub/Sub, RLS Security Policies, Deno Edge Functions).
- **Payment Gateway**: Safaricom Daraja API (Lipa Na M-Pesa Online STK Push).
- **Deployment**: Vercel SPA with custom rewrites.

---

## 📦 Getting Started

### 1. Install Dependencies
```bash
npm install --legacy-peer-deps
```

### 2. Configure Environment Variables
Create a `.env.local` file in the root directory (see `.env.example`):
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```
*(Without Supabase credentials the app runs in demo mode with a realistic live event and a crowd simulation. The simulation never runs against a real database.)*

### 3. Database & Edge Functions (Supabase)

Apply every file in `supabase/migrations/` in order (Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`, or paste them into the SQL Editor in filename order). Key migrations:

| Migration | What it does |
|---|---|
| `20261214000000_security_lockdown.sql` | Identity-bound row level security on every table, server-signed ticket QR codes, atomic `scan_ticket()`, `wallet_purchase()`, `claim_free_ticket()` |
| `20261214000100_mpesa_settlement.sql` | Server-side ticket pricing and idempotent M-Pesa settlement |
| `20261214000200_real_crowd_density.sql` | `record_zone_headcount()`, `gate_flow()` and automatic capacity alerts |

`supabase/seed.sql` is demo data only. Do not load it into a production project.

Set the edge-function secrets, then deploy:

```bash
supabase secrets set APP_ORIGIN=https://your-app.vercel.app \
  MPESA_ENV=sandbox MPESA_SHORTCODE=174379 MPESA_PASSKEY=... \
  MPESA_CONSUMER_KEY=... MPESA_CONSUMER_SECRET=... \
  MPESA_CALLBACK_TOKEN=$(openssl rand -hex 32)

supabase functions deploy mpesa-stk-push
supabase functions deploy process-mpesa-callback --no-verify-jwt
supabase functions deploy process-gate-scan
supabase functions deploy send-attendee-alert
supabase functions deploy generate-post-event-report
supabase functions deploy calculate-zone-density   # retired stub; overwrites the old version
```

### Fresh Supabase project (fastest path)

1. In the SQL Editor run `supabase/setup/01_schema.sql` (all migrations, in order), then optionally `supabase/setup/02_seed_platform.sql` (realistic demo data: Pulse Events Kenya, 5 events, 1,580 tickets, density history).
2. Give yourself access: run
   `INSERT INTO public.org_invites (organization_id, email, full_name, role) VALUES ('a1111111-1111-1111-1111-111111111111', 'you@example.com', 'Your Name', 'org_admin');`
   then sign up in the app with that email and confirm it. You land in the organisation as admin. Invite staff the same way (`event_manager`, `security`, `medical`).
3. Deploy the edge functions. With the CLI use the commands below; in the dashboard editor paste the single-file builds from `supabase/dashboard-deploy/`. Turn "Verify JWT with legacy secret" off for all of them: each one authenticates the caller itself, and the M-Pesa callback checks its own token.
4. Auth → URL Configuration: set the Site URL to your app and allow `https://your-app/**` as a redirect.
5. Put the project URL and anon (or publishable) key in `.env.local` locally and in your Vercel project settings.

### Security model (short)

- The browser only ever holds the public anon key. The service-role key lives only in edge-function secrets.
- Row level security decides every read and write: organisation staff see their own organisation, field staff operate their live events, event workspaces get their slice, attendees see their own tickets and wallet.
- Ticket QR codes are HMAC-signed inside Postgres with a key the browser never sees. `scan_ticket()` checks signature, staff authority, venue capacity and single use in one transaction.
- Money is never written by the browser. Tickets and wallet credits come only from a verified M-Pesa callback (`complete_payment_intent`), priced from the database.

### 4. Start Development Server
```bash
npm run dev
```

---

## 🧭 Application Routes

| Route | Description |
|---|---|
| `/` | Cinematic Dark Landing Page & Karen Lojore Story |
| `/dashboard` | Organizer Dashboard Operations Center |
| `/dashboard/events` | Events List, Creation & Gate Safety Config |
| `/dashboard/events/:id/live` | **HERO: Live Command Center (NASA Mission Control)** |
| `/dashboard/venues` | Venue Topography & Spatial Sector Editor |
| `/dashboard/tickets` | Cryptographic QR Ticket Vault & Bulk Generator |
| `/dashboard/incidents` | Tactical Incident Triage & Responder Dispatch |
| `/dashboard/analytics` | Post-Event Safety Certification & PDF Export |
| `/scanner` | Mobile Gate Scanner PWA (Security Turnstiles) |
| `/app` | Attendee Mobile PWA (Passes, Guardian Mode, Wallet) |

---

## 🛡️ License
Built with ❤️ in Nairobi, Kenya. Dedicated to the memory of Karen Lojore.
