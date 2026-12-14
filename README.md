# Muhoroni Business, Services & Public Infrastructure Directory

Mobile-first Progressive Web App (PWA) for Muhoroni Sub-County (Kisumu County), built to
expand to Kisumu, Siaya, Migori and Homa Bay counties.

**Stack (all free tiers):** React + Vite, Tailwind CSS, Lucide icons, Leaflet + OpenStreetMap,
Supabase (database, auth, photo storage), Vercel (hosting).

## Modes
- **Demo mode** (no Supabase keys): placeholder data is stored on the device. A "DEMO" badge in the
  header opens `/demo`, where you can try every role in one tap.
- **Live mode**: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`).

## Roles
| Role | Where | Demo sign-in |
|---|---|---|
| Visitor | `/` overview, category counts, WhatsApp invite prompt | – |
| Resident | `/join?ref=AG-MIW01`, `/directory`, `/favorites`, `/me` | register yourself |
| Business owner | `/business` (profile, prices, GPS pin, 6-photo portfolio, references) | phone `0700000100`, PIN `123456` |
| Field agent | `/agent` (offline drafts, invite link, register businesses/facilities/residents) | `AG-MIW01`/`1111`, `AG-CHE01`/`2222`, `AG-MUH01`/`3333` |
| Super admin | `/admin` (1,000-member counter, approvals, moderation, regions, agents, members, monetization) | PIN `000000` |

## Key rules built in
- Max **6 photos** per business portfolio and per review (`src/lib/images.js`, enforced again in the database in Phase 2).
- Photos are compressed on the phone (~250 KB, 1280px, location tags removed) before upload.
- Kenya Data Protection Act 2019: purpose notices + unticked consent boxes on every form
  (`src/components/ConsentBox.jsx`), Privacy Policy at `/privacy`, self-service data download and account deletion.
- Monetization switch (KES 100/month) is OFF; paywall screen and `/api/payments/webhook` placeholder are pre-wired.

## Develop
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/ (includes service worker)
```

## Placeholder data
`src/data/seed.js`. All businesses, people and phone numbers are fictional and marked `sample: true`.
Public facility names are examples; verify details before launch. Sub-locations marked "(placeholder)"
and all coordinates must be checked on the ground (edit them in Admin → Regions).

## App stores later (Capacitor)
The web build in `dist/` is wrapped without code changes:
```bash
npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npm run cap:add:android     # creates android/ project (needs Android Studio)
npm run cap:sync
```
`capacitor.config.json` is already set (`appId: ke.muhoroni.directory`, `webDir: dist`). A 1024px store icon is in `public/icons/icon-1024.png`.
