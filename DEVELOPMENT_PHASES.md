# Vigilance — Development Phases

Companion to [VIGILANCE_CONCEPT.md](VIGILANCE_CONCEPT.md). "Vigilance" is the code name — swap in the final Bangla name (e.g. সজাগ / সত্যপথ) in Phase 6.

> **Status (11 Dec):** Phases 0–5 are built and Phase 6's written parts are done ([README.md](README.md), [SUBMISSION.md](SUBMISSION.md)). What's left needs your accounts and phones: add the API keys, deploy, link a Telegram contact, test the sound relay on two real phones, record the video, push, and submit. The cut-list items not built: evidence recorder, recycled-image hash, Web Push.

**Deadline:** 12 Dec 2026, 11:59 PM BST. **Our target: submitted by 8:00 PM.** Feature freeze at **4:00 PM on 12 Dec**.

---

## How we work

- **Two tracks in parallel** (duo):
  - **A — Data & AI** (backend): ingestion, extraction, authenticity, SOS server side.
  - **B — App & Map** (frontend): map, routing, live UI, SOS on the phone.
- **One phase = one Claude session.** Paste the phase's prompt, let Claude build it, check the "Done when" list, commit, move on.
- **Commit and deploy after every phase.** The live URL must always work — if we run out of time, whatever is deployed is what we submit.
- **Shared contract first** (Phase 0): the database schema and the `Incident` type are fixed early so A and B never block each other.
- If a phase overruns by more than 50%, stop and take the cut-list item (bottom of this file) instead of pushing through.

## Timeline at a glance

| When | Track A — Data & AI | Track B — App & Map |
|---|---|---|
| **11 Dec — block 1** (1 h) | **Phase 0 — Setup & contracts** (together) | ← |
| **11 Dec — block 2** (3 h) | Phase 1A — News → incidents | Phase 1B — Live map |
| **11 Dec — block 3** (3 h) | Phase 2A — Authenticity engine | Phase 2B — Safe routing |
| ✅ **Checkpoint, end of 11 Dec** | 300+ real incidents, "Is this real?" API works | Map + safe route + time slider work |
| **12 Dec — block 4** (3 h) | Phase 3A — Live ingestion + social | Phase 3B — Live UI + "Is this real?" screen |
| **12 Dec — block 5** (3 h) | Phase 4A — SOS server side | Phase 4B — Offline SOS (PWA) |
| **12 Dec — block 6** (2 h, until 4 PM freeze) | Phase 5 — AI route explanation, Bangla polish, bug fixes (together) | ← |
| **12 Dec — 4 PM → 8 PM** | **Phase 6 — Ship**: README, demo video, submit (together) | ← |

---

## Phase 0 — Setup & contracts (together, ~1 h)

**Goal:** an empty app deployed to Vercel that can read from Supabase, with every key and the full schema in place.

**Do**
- Create accounts / keys: Supabase project, Vercel, LLM provider (one with vision + JSON output — use whichever you have credits for), OpenRouteService key, Telegram bot (BotFather), YouTube Data API key.
- Next.js (App Router, TypeScript) + Tailwind; push to GitHub; connect to Vercel.
- Run the schema SQL (tables from concept §10: `sources`, `factchecks`, `incidents`, `incident_sources`, `confirmations`, `contacts`, `sos_events`, `sos_locations`, `safewalks`); enable `pgvector` and Realtime on `incidents` and `sos_events`.
- Shared types in `lib/types.ts`: `Incident`, `IncidentType`, `Status`, `AuthenticityResult`.
- Seed `data/places.json`: Bangladesh districts/thanas + ~150 well-known Dhaka spots with lat/lng.
- `.env.example` listing every key (no real values committed).

**Done when**
- [ ] Live Vercel URL shows a page that reads the incident count from Supabase (0 is fine).
- [ ] Both teammates can run it locally with their own `.env.local`.

**Prompt for Claude**
> Read `VIGILANCE_CONCEPT.md` and `DEVELOPMENT_PHASES.md`. Do Phase 0: scaffold Next.js + TypeScript + Tailwind, write the Supabase schema SQL from §10 (with pgvector + Realtime), shared types in `lib/types.ts`, a seeded `data/places.json`, `.env.example`, and a home page that shows the incident count. Keep it minimal.

---

## Phase 1A — News → incidents (Track A, ~3 h)

**Goal:** real news articles become geocoded incidents in the database.

**Do**
- `lib/ingest/rss.ts`: fetch the feeds from concept §3 (Google News keyword queries + Prothom Alo, Dhaka Tribune, TBS, Daily Star); store in `sources` (skip duplicate URLs).
- `lib/ai/filter.ts` + `lib/ai/extract.ts`: keyword pre-filter → LLM yes/no → LLM strict-JSON extraction (schema in concept §4).
- `lib/geo/geocode.ts`: match `place_text` to `places.json`; Nominatim fallback (1 req/s); store `geo_conf`.
- `lib/ingest/dedupe.ts`: same type + ≤1 km + ≤12 h + similar summary → merge, bump `source_count`.
- `POST /api/ingest/news` route runs the pipeline; a one-off `scripts/backfill.ts` for the last few weeks.

**Done when**
- [ ] Backfill produces **300+ incidents** with coordinates, Bangla + English summaries, source links.
- [ ] Re-running doesn't create duplicates.
- [ ] Small self-check for dedupe and geocode matching passes.

**Prompt for Claude**
> Do Phase 1A from `DEVELOPMENT_PHASES.md`: RSS ingestion → filter → LLM extraction → geocode → dedupe → insert, plus a backfill script. Use the feeds and JSON schema in the concept. Add a small test for dedupe and geocoding.

## Phase 1B — Live map (Track B, ~3 h)

**Goal:** a good-looking dark map of Bangladesh showing incidents from Supabase.

**Do**
- `react-leaflet` + dark OSM tiles + `leaflet.heat`.
- Pins coloured by type (crime / accident / harassment), styled by status (✅ 🟡 ⚪ 🔴 — concept §5).
- Filter chips: type, time range (24 h / 7 d / 30 d), time of day, status.
- Pin popup: summary (Bangla/English), time, severity, source links.
- App shell: Bangla/English toggle, mobile layout, floating red SOS button (placeholder for Phase 4B).
- Until 1A lands, use 20 hand-written mock incidents matching `lib/types.ts`.

**Done when**
- [ ] Map loads on a phone in under ~3 s and shows real incidents once 1A has run.
- [ ] Filters and popups work; heatmap toggles.

**Prompt for Claude**
> Do Phase 1B from `DEVELOPMENT_PHASES.md`: dark Leaflet map with pins, heatmap, filters and popups reading `incidents` from Supabase, Bangla/English toggle, mobile layout, placeholder SOS button. Use mock data matching `lib/types.ts` if the table is empty.

---

## Phase 2A — Authenticity engine (Track A, ~3 h)

**Goal:** any post (text, link or screenshot) gets an Authenticity Score, status and reasons.

**Do**
- `lib/ingest/factchecks.ts`: ingest Rumor Scanner + Dismislab feeds → `factchecks` with embeddings.
- `lib/ai/authenticity.ts`: signals from concept §5 — news corroboration (search incidents/sources by type + place + time), independent reports, fact-check embedding match, specificity, rumour language, time consistency. (Recycled-image hash is optional — cut-list.)
- Screenshot input → vision model extracts text, place names, timestamps.
- `POST /api/check` → `{ score, status, reasons_bn, reasons_en, matches[] }`.
- Status thresholds and route `trust` weights exactly as concept §5.

**Done when**
- [ ] A real news-backed post returns ✅ with the matching article.
- [ ] A post matching a recent Rumor Scanner debunk returns 🔴 with the fact-check link.
- [ ] A vague single post returns ⚪.

**Prompt for Claude**
> Do Phase 2A from `DEVELOPMENT_PHASES.md`: fact-check feed ingestion with embeddings, and `/api/check` that scores text/link/screenshot posts using the signals and statuses in concept §5, returning reasons in Bangla and English.

## Phase 2B — Safe routing (Track B, ~3 h)

**Goal:** A → B gives 3 routes, scored, with the safest highlighted, a mode toggle and a time slider.

**Do**
- Search/click start and end points; call OpenRouteService directions with `alternative_routes` (fallback OSRM).
- `lib/route/score.ts`: the formula in concept §8 — incidents within 150 m × severity × mode weight × recency × time match × geo confidence × trust; stability across 24 h + 4 weeks; Vigilance Score 0–100.
- Route cards: duration, Vigilance Score, 24-hour risk sparkline.
- Mode toggle (walk / motorbike / car) and **time slider** (re-scores live, best route switches).
- Cache route responses; pre-test 3 demo A→B pairs (e.g. Farmgate → Uttara).

**Done when**
- [ ] Moving the time slider from 4 PM to 11 PM changes the recommended route on at least one demo pair.
- [ ] Switching mode changes scores.
- [ ] Unit test for `score.ts` passes (known incidents → expected ordering).

**Prompt for Claude**
> Do Phase 2B from `DEVELOPMENT_PHASES.md`: OpenRouteService alternatives, the scoring function from concept §8 with a unit test, route cards with sparklines, mode toggle and time slider that re-scores live.

---

## Phase 3A — Live ingestion + social (Track A, ~3 h)

**Goal:** new incidents arrive on their own every 10 minutes, from news and social sources, and statuses update.

**Do**
- Scheduler: **Supabase `pg_cron` + `pg_net`** (or cron-job.org) calling `/api/ingest/*` every 10 min. *(Vercel's free Hobby plan only allows daily cron jobs — check before relying on it.)*
- `lib/ingest/telegram.ts`: parse `https://t.me/s/<channel>` for a configured channel list.
- `lib/ingest/youtube.ts`: YouTube Data API keyword search (if time).
- All social posts go through Phase 2A scoring before insert; start as ⚪ unless corroborated.
- Re-check job: new sources/fact-checks re-score matching incidents (⚪ → ✅ or 🔴).

**Done when**
- [ ] Leaving the app open for 20 minutes shows new incidents appear without manual action.
- [ ] A Telegram post merges into an existing news incident ("2 outlets + 1 post").
- [ ] At least one incident visibly changes status after re-check.

**Prompt for Claude**
> Do Phase 3A from `DEVELOPMENT_PHASES.md`: scheduled ingestion via Supabase pg_cron, Telegram public channel parsing, optional YouTube search, authenticity scoring for social posts, and a re-check job that upgrades or downgrades incident status.

## Phase 3B — Live UI + "Is this real?" screen (Track B, ~3 h)

**Goal:** the app *feels* live, and anyone can check a post.

**Do**
- Supabase Realtime subscription: new pins drop in with a ripple; status changes animate.
- Live Feed panel: headline/post → "AI reading…" → "Checking authenticity…" → card → pin flies to map. Add a **"replay last 24 h"** button for quiet moments.
- "Is this real?" page: paste link/text or upload a screenshot → calls `/api/check` → score gauge, status badge, reasons, matching sources.
- Incident detail: authenticity score + reasons + all sources (news + posts).

**Done when**
- [ ] Inserting a row in Supabase makes a pin drop on an open phone within ~2 s.
- [ ] "Is this real?" works end-to-end with a screenshot.

**Prompt for Claude**
> Do Phase 3B from `DEVELOPMENT_PHASES.md`: Realtime pin drops and status animations, the Live Feed panel with replay, the "Is this real?" screen calling `/api/check`, and the incident detail view with reasons and sources.

---

## Phase 4A — SOS server side (Track A, ~3 h)

**Goal:** online SOS reaches trusted contacts with a live location link; safe-walk timer works even if the phone dies.

**Do**
- Contacts: save name, phone, and Telegram chat ID (contact presses Start on the bot once).
- `POST /api/sos` → create `sos_events`, notify contacts via Telegram bot (+ Web Push if time) with a live link `/sos/[id]`.
- `POST /api/sos/[id]/location` (every 15 s) → `sos_locations`; `/sos/[id]` page shows the live trail on a map, expires when resolved.
- `/api/sos/relay` — accepts SOS relayed by another phone (sound relay).
- Safe-walk: `POST /api/safewalk`, check-in endpoint, scheduled job every minute → alert contacts with last location + route if overdue.

**Done when**
- [ ] Pressing SOS online sends a Telegram message with a working live-location link.
- [ ] A safe-walk set for 2 minutes, not checked in, alerts the contact.

**Prompt for Claude**
> Do Phase 4A from `DEVELOPMENT_PHASES.md`: trusted contacts, `/api/sos` with Telegram notifications and a live location page, a relay endpoint, and the server-side safe-walk timer.

## Phase 4B — Offline SOS (PWA) (Track B, ~3 h)

**Goal:** SOS works with mobile data off.

**Do — first 15 minutes:** test `ggwave` between two phones. If it works reliably at 1–2 m, keep sound relay; if not, drop it (SMS + QR + queue still cover offline).
- PWA: service worker (Serwist / next-pwa), installable, app shell + map tiles for the user's area + police/hospital JSON cached.
- SOS screen: hold 3 s → 5 s cancel countdown → send.
- Fallback chain (concept §7): online → `/api/sos`; offline → `sms:` link pre-filled to all contacts (location, map link, time, battery); always show `tel:999`.
- Siren + strobe; silent mode; bystander QR (`qrcode`).
- Offline queue in IndexedDB (`idb-keyval`); Background Sync / retry on app open.
- Sound relay: broadcast SOS as a chirp; listening phones show the alert and POST to `/api/sos/relay`.

**Done when**
- [ ] With mobile data **off**, the installed app opens and SOS opens the SMS app pre-filled.
- [ ] Turning data back on sends the queued SOS automatically.
- [ ] (If kept) phone A's chirp shows an alert on phone B.

**Prompt for Claude**
> Do Phase 4B from `DEVELOPMENT_PHASES.md`: PWA with offline caching, hold-to-SOS with countdown, the online → SMS → queue fallback chain, `tel:999`, siren/strobe, silent mode, bystander QR, IndexedDB queue, and ggwave sound relay if the test passes.

---

## Phase 5 — AI explanation + polish (together, ~2 h, ends at 4 PM freeze)

**Do**
- Route explanation: top contributing incidents → LLM → one Bangla sentence (+ English), citing verification status.
- Area Safety Card (if time).
- Full Bangla pass on the UI; mobile check on a cheap Android phone; loading/empty/error states.
- About / Honesty page (concept §12 wording).
- Fix every bug found while rehearsing the demo script (concept §11).

**Done when**
- [ ] The whole demo script runs start to finish on the live URL with no errors.

**Prompt for Claude**
> Do Phase 5 from `DEVELOPMENT_PHASES.md`: Bangla AI route explanations, the About/Honesty page, Bangla UI pass, loading/empty/error states, and fix these bugs: <list>.

---

## Phase 6 — Ship (together, 4 PM → 8 PM, 12 Dec)

**Do**
- Final name + logo swap.
- README: problem, users, theme + categories, features (**working vs planned**, honestly), AI tools used, setup, architecture diagram, demo credentials if any.
- Record the demo video (concept §11): mobile data off for the SOS part, two phones for sound relay, real headlines in the feed.
- Final commit → copy the **final commit URL**.
- Fill the Google Form: team name/ID, leader email, title + description, live URL, GitHub URL, final commit URL, video URL, demo credentials, AI tools, theme + categories.
- Open every submitted link in a private window to confirm judges can access them.

**Done when**
- [ ] Form submitted **before 8 PM**, all links open without login.

**Prompt for Claude**
> Do Phase 6 from `DEVELOPMENT_PHASES.md`: write the README from the concept and what's actually built (mark working vs planned honestly), list AI tools used, and draft the submission form answers.

---

## Cut list (if a phase runs late — cut from the top)

1. Reddit / Bluesky ingestion
2. YouTube ingestion
3. Evidence recorder
4. Recycled-image hash check
5. Area Safety Card
6. Web Push (Telegram alone is enough)
7. Safe-walk timer
8. Sound relay

**Never cut:** news → map, "Is this real?", safe route + time slider, offline SOS core (hold button, SMS, 999, siren, queue), deployed live URL, demo video.
