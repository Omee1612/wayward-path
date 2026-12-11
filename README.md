# Wayward Path — সত্যপথ

AI reads Bangladesh's news and social media, checks whether each post is real, maps crimes and road accidents, plans routes that stay safe at the hour you travel — and if something happens anyway, one button sends an SOS, even with no internet.

TechArenaX Vibe Coding Challenge S01 · **Theme 2: Connect Communities** → Civic Services & Local Solutions + Community Support & Collaboration. Concept: [VIGILANCE_CONCEPT.md](VIGILANCE_CONCEPT.md) · plan: [DEVELOPMENT_PHASES.md](DEVELOPMENT_PHASES.md) · submission answers & demo script: [SUBMISSION.md](SUBMISSION.md).

## What works (Phases 0–6)

| Feature | State |
|---|---|
| **News ingestion** — Google News keyword queries + Prothom Alo, Dhaka Tribune, TBS, Daily Star feeds | ✅ |
| **AI extraction** — type, severity, place, time, Bangla/English summary, batches of 10 | ✅ with `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`; keyword fallback without |
| **Geocoding** — 190 districts + Dhaka areas with Bangla spellings; Nominatim fallback | ✅ |
| **Merging** the same incident across outlets ("reported by 3 sources") | ✅ |
| **Live map** — pins by type/status, heatmap, filters, older pins fade, incident detail with reasons + sources | ✅ |
| **Safe route A→B** — 3 routes, Shottopoth Score, 24-hour risk, time slider, walk/motorbike/car | ✅ |
| **AI route explanation** in Bangla/English | ✅ Claude when configured, template otherwise |
| **Area safety card** — tap the map: 30-day count, trend, types, riskiest hours, AI brief | ✅ |
| **"Is this real?"** — text, link or screenshot → Authenticity Score, status, reasons, matching sources | ✅ text everywhere; screenshots need the AI key |
| **Fact-check matching** (Rumor Scanner, Dismislab) + "recently debunked" list | ✅ |
| **Community confirmation** — "I saw this too" / "This is false", one vote per device | ✅ |
| **Social sources** — Telegram public channels, YouTube search | ✅ (YouTube needs `YOUTUBE_API_KEY`) |
| **Scheduled ingestion** every 10 min; live pin drops; live feed; 24 h replay | ✅ |
| **SOS** — hold 3 s → 5 s cancelable countdown → alert; silent mode; shake to SOS (Android) | ✅ |
| SOS online → **Telegram alert + live-location page** (`/sos/<id>`, updates every 15 s) | ✅ needs `TELEGRAM_BOT_TOKEN`; code tested without a real bot |
| SOS offline → **pre-filled SMS**, **999 call**, **siren + strobe**, **bystander QR**, **queue that auto-sends** when the network returns | ✅ |
| **Sound relay** — SOS sent as an audio chirp; a nearby phone in "listen" mode forwards it | ✅ encode/decode verified in the browser; over-the-air range not tested on real phones |
| **Safe-walk timer** — server alerts contacts if you don't check in, even if the phone is gone | ✅ |
| **Nearest police & hospitals** offline (592 places from OpenStreetMap) | ✅ |
| **Installable PWA**, app opens offline (service worker) | ✅ built; offline mode not verifiable in the Claude app's browser — test in Chrome |
| About / honesty page, Bangla-first UI with English toggle, phone layout | ✅ |
| **Voice commands** (mic button, Bangla bn-BD / English): "route to Uttara" / "উত্তরা যাব", "show accidents" / "দুর্ঘটনা দেখাও", "is this area safe" / "এই এলাকা কি নিরাপদ", "SOS" / "বাঁচাও" (opens the cancelable countdown) | ✅ Web Speech API; shows what it heard; unsupported browsers get a message and keep full touch use |
| **Spoken navigation** — turn-by-turn instructions and risk warnings on the safest route, plus a GPS-free "Preview" | ✅ speaks Bangla where the device has a Bangla voice, English otherwise |
| **Design system** — road-sign theme (sign green, signal yellow, concrete, ink, red for SOS only), Anek Bangla, all colours as CSS variables | ✅ `app/globals.css` |
| Facebook posts | Via user submission (link/text/screenshot) only — Meta's API doesn't allow reading others' pages |
| Planned, not built | Bluetooth mesh (native app), evidence audio recorder, recycled-image hash check, Web Push |

## Run it

```bash
npm install
```

```bash
npm run backfill
```

```bash
npm run dev
```

Open http://localhost:3000 for the landing page (the live map is at `/map`, the post checker at `/check`). **No keys are required**: without Supabase the data lives in `data/local-db.json`, without an AI key the pipeline uses keyword heuristics, without an ORS key routing uses the free OSRM servers, without a Telegram bot SOS uses SMS. `npm run backfill` pulls the last 30 days of news (~1 min). The service worker only registers in production (`npm run build` then `npm start`).

Copy `.env.example` to `.env.local` to enable more:

| Key | Enables |
|---|---|
| `ANTHROPIC_API_KEY` | AI extraction, authenticity analysis, screenshot reading, route/area explanations. Model `claude-opus-5-5` (`VIGILANCE_MODEL` to change). Server-side refusal fallback is on, so a crime article that trips a safety classifier is retried on a fallback model. |
| `GEMINI_API_KEY` | Alternative to the Claude key (used only when `ANTHROPIC_API_KEY` is empty). Model `gemini-3.8-flash` (`GEMINI_MODEL` to change); free tier available. Same features; Gemini replies blocked by its safety filter fall back to keyword heuristics. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Postgres instead of the local file — run `supabase/schema.sql` first |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Realtime pin drops (otherwise the map polls every 15 s) |
| `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT` | SOS and safe-walk alerts on Telegram. Create a bot with @BotFather; don't set a webhook (the app reads updates with `getUpdates`). |
| `APP_URL` | Public URL used in SOS live-location links |
| `ORS_API_KEY` | OpenRouteService routing (better alternatives) |
| `YOUTUBE_API_KEY` | YouTube ingestion |
| `TELEGRAM_CHANNELS` | Channels to follow; `name:news` marks an established outlet |
| `CRON_SECRET` | Protects `/api/ingest` and the safe-walk check once deployed |

## Deploy (Vercel + Supabase)

1. Supabase: run `supabase/schema.sql` in the SQL editor.
2. Vercel: import the repo, add the env vars above (`APP_URL` = your Vercel URL).
3. Supabase: enable `pg_cron` + `pg_net`, edit and run `supabase/cron.sql` — ingestion every 10 minutes and safe-walk checks every minute (Vercel's free plan only allows daily cron jobs).
4. Fill the database once: `npm run backfill` locally with the Supabase keys in `.env.local`.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm test` | Logic tests (classification, place matching, statuses, votes, route scoring, relay payload, explanations, Telegram parsing) |
| `npm run ingest` | One ingestion run (last 2 days); `-- --watch` repeats every 10 min and checks safe-walks every minute |
| `npm run backfill` | Last 30 days, up to 400 items |
| `npm run places` | Re-geocode `data/places.json` (≈4 min; hand-checked fixes in `data/place-overrides.json`) |

## How it fits together

```
lib/ingest/rss.ts, social.ts → sources (keyword pre-filter, no AI)
lib/pipeline.ts              → extract (lib/extract.ts) → geocode (lib/geocode.ts) → merge or create incident
lib/authenticity.ts          → incident status from sources + fact-checks + votes; single-post check
lib/route/                   → fetch.ts (ORS/OSRM + detours) · score.ts (risk per hour, stability, Shottopoth Score)
lib/explain.ts               → route explanation + area brief (Claude or template)
lib/sos.ts, relay.ts         → Telegram alerts, link codes, safe-walk checks · sound-relay payload
lib/device.ts, audio.ts      → phone side: device id, contacts, GPS, offline queue · siren, ggwave chirp/listen
lib/db.ts                    → Supabase, or data/local-db.json when not configured
app/api/*                    → incidents, feed, route, check, area, sos, safewalk, contacts, ingest, status
components/                  → map, feed, route panel, incident drawer, area card, SOS panel, live tracker
public/sw.js                 → offline service worker · public/essentials.json (police & hospitals) · public/ggwave.js
```

## Known limitations (say these in the demo)

- Data is **near-realtime from public news and social posts**, not police data. Locations are AI/keyword-estimated; district-level guesses are drawn as faint circles and never affect routes.
- Google News items carry only a headline, so many incidents have no time of day; the time slider changes routes only where incident times are known.
- Without the AI key, extraction is keyword-based: some follow-up stories slip through and district-level stories sometimes merge too eagerly.
- Authenticity scores are **AI-checked estimates with reasons**, not proof.
- Browsers can't send SMS silently (the user taps Send). The sound relay reaches a few metres and needs the listening phone to have the app open. Shake-to-SOS is Android-only. iOS has no Background Sync, so the queue sends when the app is next opened.
- Contacts are identified by a random device id stored on the phone (no accounts); clearing site data creates a new id and contacts must re-link on Telegram.
- Map tiles are standard OpenStreetMap tiles darkened with CSS — fine for a demo, not for heavy production traffic.

## AI tools used

Claude Code (Claude Opus 5.5) for building; Claude API (`claude-opus-5-5`) inside the app.
