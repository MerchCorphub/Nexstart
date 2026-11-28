# NexStart™ — Phase 1

**Your Next Level Starts Here.** An athlete-first, multi-sport platform. **NexFit™** (Player-Program Match Reports) is the first fully operational service. Basketball assessments are active; the other sports are ready for profiles.

React + TypeScript + Tailwind + Supabase (Postgres, Auth, Storage, Row Level Security). It's a responsive progressive web app (PWA) for iPhone, Android, tablet and desktop.

---

## Live site

**https://merchcorphub.github.io/Nexstart/** is served by GitHub Pages from the top of this repository, and it's connected to the NexStart Supabase database.

Repository layout:
- `app/` holds the source code (React + Supabase migrations + tests).
- The repository root holds the built website that GitHub Pages serves. Don't edit it by hand.

To update the live site after changing code:
```bash
cd app
npm install
npm run publish:site   # builds and copies the site to the repo root
cd .. && git add -A && git commit -m "Update site" && git push
```

## Run it locally

```bash
cd app
npm install
npm run dev          # http://localhost:5173
```

When no Supabase keys are set (no `app/.env.local`), the app runs in **demo mode**. It uses fictional data stored only in your browser, and payments are simulated. On the Log in page you can sign in with one click as any role. The password for every demo account is `demo1234`.

| Role | Email |
|---|---|
| Athlete (adult, has a published report) | jordan@demo.nexstart.app |
| Athlete (paid case, not yet assigned) | tyler@demo.nexstart.app |
| Minor athlete (waiting for guardian consent) | maya@demo.nexstart.app |
| Parent / guardian | parent@demo.nexstart.app |
| Analyst (has assigned cases) | analyst@demo.nexstart.app |
| Analyst (no assignments, used to test access isolation) | analyst2@demo.nexstart.app |
| Administrator | admin@demo.nexstart.app |
| Super administrator | super@demo.nexstart.app |

---

## Connect Supabase (production data)

1. Create a Supabase project.
2. Apply the migrations in `app/supabase/migrations/` in order. Either use the Supabase CLI (`supabase db push`) or paste each file into the SQL editor:
   - `app/supabase/migrations/20261128000001_schema.sql`: tables, relationships, indexes and the private `films` storage bucket
   - `app/supabase/migrations/20261128000002_security_and_workflow.sql`: Row Level Security, the signup trigger and every workflow function
   - `app/supabase/migrations/20261128000003_seed.sql`: sports, packages, the basketball questionnaire, criteria, weights, system library and feature flags
3. For local development, copy `app/.env.example` to `app/.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Sign up in the app, then make yourself super administrator in the SQL editor:
   ```sql
   insert into public.user_roles (user_id, role)
   select id, r from public.profiles, unnest(array['admin','super_admin']::app_role[]) r
   where email = 'you@example.com';
   ```
5. Under Authentication → URL configuration, add your site URL. Keep **email confirmation ON**, because guardian consent requires a confirmed email.

### Deploy (GitHub → Vercel or Netlify)
Run `npm run build` and serve the `dist/` folder. Single-page-app rewrites are already included (`vercel.json`, `public/_redirects`). Set the two `VITE_` environment variables in your host. The service-role key must **never** go in the client.

---

## What is built (Phase 1)

- **Public site**: landing page (hero, NexFit introduction, how it works, player-journey graphic, supported sports, pricing, FAQ), About, Contact & support, Privacy, Terms, Youth safety policy, and a public system library.
- **Registration**: guided 4-step signup. Age is checked first. Under-13s are blocked, and under-18 accounts stay inactive until a guardian approves.
- **Guardian consent**: the guardian creates an account with the invited email. Approval requires a confirmed email. Guardians can revoke consent, which deactivates the minor's account.
- **Athlete dashboard**: profile completion, latest NexFit status and published score, goals, notifications, upcoming tasks and service cards. Mobile uses a fixed bottom navigation bar plus a More menu; desktop uses a sidebar.
- **NexID**: permanent profile with a NexID number, photo and cover, team history, achievements, stats and highlights. Every item is labelled *self-reported* or *verified*, and only admins can verify. Per-field visibility controls and a member preview are included. Minors are private by default.
- **NexFit**: choose sport → package → review → questionnaire (6 sections, autosave, resume later, "Not sure" answers) → 1–2 authorized game videos (upload to private storage, or a link) → simulated checkout → professional review → quality review → published report → private PDF download.
- **Discovery ($49)**: an immediate self-assessment playing-style profile with educational system suggestions. It is clearly labelled as not analyst-reviewed and gives no score or recommendation.
- **Analyst portal**: assigned-case queue (new, in progress, pending information, in QA), questionnaire viewer, video and evidence workspace (timestamps, observation vs. interpretation), scoring calculator, recommendation builder (STAY / ADJUST / DEVELOP / REALIGN / EXPLORE), draft preview, request missing information, submit for quality review, conflict-of-interest declarations and completed history.
- **Admin portal**: operations metrics and a monthly chart, assessment management (assign analyst with conflict blocking, status history, quality review approve/revise, report versions), users and roles (only super admins manage admin roles), profile verification, guardians, analysts, sports and positions, questionnaire editor (versioned), criteria, weights and classifications (versioned, must total 100%), package pricing, payments and refunds, content library, privacy requests, audit logs and feature flags.
- **Compatibility Index**: configurable weighted engine. Categories marked "not assessed" are excluded and never counted as 0. No overall score is issued below the minimum evidence coverage. The engine exists in both `src/lib/scoring.ts` and SQL `compute_nexfit_overall`, and the server recalculates the score when a report is submitted.
- **Notifications**: in-app notifications for every workflow event. Notification text never includes findings.
- **NexLevel**: goals, progress updates, analyst recommendations and reassessment history.
- **NexConnect / NexCareer**: behind feature flags and shown as "coming soon", with no controls that look operational.

## Security model
All case, payment and report status changes go through `SECURITY DEFINER` functions that check `auth.uid()`. The client can't set statuses, payment states or verification flags directly. Row Level Security limits each table to the athlete, a verified guardian, the **assigned** analyst, or admins. Athletes only ever see **published** reports, and reviewer notes are staff-only. Films live in a private bucket and are served through 30-minute signed URLs.

## Tests
```bash
npm test             # scoring engine unit tests
npm run test:db      # 46 end-to-end database checks: runs the real migrations on PGlite under RLS
npm run build && npx vite preview &  npm run test:ui   # full role-by-role browser walkthrough (needs Chrome)
```
`test:db` covers the Phase 1 acceptance criteria: minors can't bypass consent, analysts only see assigned cases, scores calculate correctly, insufficient evidence is handled, admins approve or reject, private data stays private, and prices change without code.

## Before real customers (required)
- [ ] **Payments**: replace `simulate_payment` with Stripe Checkout and a server function that verifies Stripe **webhook signatures** before marking a case paid. Then turn off the `payments_simulated` flag. Wire refunds to Stripe's refund API.
- [ ] **Email notifications**: add an Edge Function (e.g. Resend) that sends rows from `notifications` where `email_status = 'queued'`. In-app notifications already work.
- [ ] **Account deletion**: execute deletion requests with a service-role server function after confirming identity.
- [ ] **Legal & security review** of the Privacy, Terms and Youth safety drafts (marked as drafts in the app), plus a security review, before accepting real payments or minor athlete data.
- [ ] Replace the sample hero imagery with licensed photography if needed.
