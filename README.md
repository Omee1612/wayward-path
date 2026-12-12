# Wayward Path · সত্যপথ

AI reads Bangladesh's news and public channels every 10 minutes, checks whether social posts are real, maps verified crimes and road accidents, and plans routes that stay safe at the hour you travel — with multi-channel SOS that still works offline.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-wayward--path.vercel.app-55602F?style=flat-square)](https://wayward-path.vercel.app)
[![Demo Video](https://img.shields.io/badge/Demo%20Video-Placeholder-D5A181?style=flat-square)](#hackathon-details)
[![Hackathon](https://img.shields.io/badge/TechArenaX-Theme%2002%20Connect%20Communities-2B2F26?style=flat-square)](#hackathon-details)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Leaflet](https://img.shields.io/badge/Leaflet-OpenStreetMap-199900?style=flat-square&logo=leaflet&logoColor=white)](https://leafletjs.com/)

![Wayward Path · সত্যপথ desktop home screen showing live Dhaka incident map and Farmgate to Gulistan safest route preview](docs/media/home-desktop.png)

---

## Hackathon Details

| Field | Details |
|---|---|
| **Hackathon** | TechArenaX Vibe Coding Challenge (Season 01) |
| **Team** | `capy_buni` — Nazifa Jahan, Sajid Alam Chowdhury Omi |
| **Theme** | Theme 02: Connect Communities |
| **Categories** | Category 04: Civic Services & Local Solutions · Category 06: Community Support & Collaboration |
| **Live Demo** | [https://wayward-path.vercel.app](https://wayward-path.vercel.app) |
| **Demo Video** | `[Demo video link placeholder — add YouTube / Google Drive URL]` |

---

## The Problem

- **7,359 people died in road crashes in Bangladesh in 2025**, according to the Road Safety Foundation annual report (motorcycles accounted for roughly 36% of fatalities and pedestrians roughly 21%).
- **Snatching (ছিনতাই), mugging, and street harassment** are everyday risks in Dhaka — a recent local survey cited in our [concept doc](VIGILANCE_CONCEPT.md) reported nearly half of Dhaka residents fear attack or snatching.
- **Information is fragmented and unverified.** Crime and crash reports are published daily across Bangla and English newspapers and Telegram channels (even the Road Safety Foundation compiles its figures manually from newspapers), while viral rumours spread on family chat groups without verification. None of it helps someone standing at Farmgate at 11 PM decide which road is safer right now.

Wayward Path · সত্যপথ automates collection, merges duplicate reports into source-backed pins, scores alternatives by time of day and four-week stability, and provides an offline-first SOS fallback when prevention isn't enough.

---

## Features

### 1. Live Incident Map, Deduplication & "Just Verified" Feed — **Working**

Ingests Google News RSS (Bangla and English queries), Prothom Alo, Dhaka Tribune, The Business Standard, The Daily Star, public Telegram channels, and optional YouTube search every 10 minutes. Duplicate reports of the same event (within 1 km and ±12 h at street level, or matching wording within ±48 h) merge into a single map pin with every source attached. Includes type/period/status/time-of-day filters, heatmap toggle, 24-hour replay, and neighbourhood area safety cards on map tap.

![Animated walkthrough of opening a verified incident pin on the live map to view its status and attached news sources](docs/media/map-pin.gif)
*Opening a verified incident pin on the live map displays its authenticity score, reasoning, and all merged news sources.*

<details>
<summary>Screenshots: Desktop & Mobile (Live Map Pin Detail & "Just Verified" Section)</summary>

| View | Desktop (1440x900) | Mobile (390x844) |
|---|---|---|
| **Live Map + Pin Detail** | ![Live map on desktop with verified Sutrapur robbery pin drawer showing 5 news sources](docs/media/map-pin-desktop.png) | ![Live map on mobile with verified Sutrapur robbery pin drawer showing sources](docs/media/map-pin-mobile.png) |
| **"Just Verified" Section** | ![Just verified section on desktop landing page listing recent news-confirmed incidents](docs/media/just-verified-desktop.png) | ![Just verified section on mobile landing page listing recent verified incidents](docs/media/just-verified-mobile.png) |

</details>

### 2. Time-Aware Safe Routing (`Shottopoth Score`) — **Working**

Fetches up to 3 alternative routes (Walk, Motorbike, Car/CNG) and compares **Safest vs Fastest** with real differences in minutes and reported incidents. Each route shows a 0–100 **Shottopoth Score**, a 24-hour risk sparkline, an AI/template explanation in Bangla or English, and a live departure-time slider. Moving the slider re-scores every alternative for that hour — on routes where morning/afternoon/night risk differs (such as Dhanmondi → Motijheel on foot), the recommended safest route switches automatically.

![Animated walkthrough of Dhanmondi to Motijheel walking routes showing Safest vs Fastest and the departure slider switching the safest route](docs/media/route-slider.gif)
*Route comparison (Safest vs Fastest) and the 24-hour departure slider switching the recommended walking route between 9 AM, 2 PM, and 11 PM.*

<details>
<summary>Screenshots: Desktop & Mobile Route Comparison (Safest vs Fastest)</summary>

| Desktop (1440x900) | Mobile (390x844) |
|---|---|
| ![Desktop route comparison between Dhanmondi and Motijheel at 2 PM showing Safest score 82 vs Fastest score 67](docs/media/route-compare-desktop.png) | ![Mobile route comparison between Dhanmondi and Motijheel at 2 PM showing Safest vs Fastest cards](docs/media/route-compare-mobile.png) |

</details>

### 3. "Is This Real?" Post & Screenshot Verifier — **Working**

Users paste suspicious post text, an article link, or a screenshot (supported when an AI key is configured). The checker cross-references recent fact-checks (Rumor Scanner, Dismislab), nearby news-confirmed or social incidents, specificity, alarmist wording, and image consistency, returning a 0–100 Authenticity Score with plain-language reasons. Non-debunked incident posts are added or merged onto the live map; debunked posts are never mapped. Community members can also confirm or dispute unverified pins (`"I saw this too"` / `"This is false"`, one vote per device).

![Animated walkthrough of pasting a Bangla forwarded rumour into Is this real and receiving a 14 out of 100 Likely false verdict with reasons](docs/media/check-real.gif)
*Checking a Bangla forwarded warning returns an Authenticity Score of 14 (`Likely false`) with specific reasons and recent Bangladesh fact-checks.*

<details>
<summary>Screenshots: Desktop & Mobile "Is This Real?" Result</summary>

| Desktop (1440x900) | Mobile (390x844) |
|---|---|
| ![Desktop Is this real result showing score 14 Likely false, reasons, and recently debunked feed](docs/media/check-result-desktop.png) | ![Mobile Is this real result showing score 14 Likely false and reasons](docs/media/check-result-mobile.png) |

</details>

### 4. Offline-First PWA & Cached Map — **Working**

A service worker (`public/sw.js`) precaches the app shell, static assets, OpenStreetMap tiles (up to 600 cached tiles), incident data, and 592 OpenStreetMap police station and hospital locations (`public/essentials.json`). When the device goes offline and reloads, the cached map and incidents still open, and the SOS drawer displays an offline banner indicating SMS and sound relay remain available.

![Mobile screen reloading offline from service worker cache and displaying cached incident pins plus the offline SOS banner](docs/media/offline-mode.gif)
*Mobile browser set offline: reloading `/map` still loads cached incident pins and shows the offline banner inside Emergency SOS.*

### 5. Multi-Channel Emergency SOS & Safe-Walk Timer — **Working**

Hold the floating **SOS** button for 3 seconds (or shake on Android / say `"SOS"` to the mic) to start a 5-second cancelable countdown, with an optional **Silent SOS** mode that suppresses the siren and strobe:

- **With internet:** sends an alert to linked Telegram contacts with a live-tracking URL (`/sos/<id>`, GPS updated every 15+ s) and battery level.
- **Without data (mobile signal):** opens the phone's native SMS composer pre-filled with GPS coordinates and timestamp for the user to tap Send, plus a one-tap **Call 999** button.
- **No network at all:** triggers an offline siren + strobe, generates a scannable **Bystander QR**, queues the alert locally to auto-send when connectivity returns, and broadcasts the payload over audio (**Sound Relay** via `ggwave`).
- **Safe-walk timer:** server-tracked check-in timer (`/api/safewalk`) that alerts trusted Telegram contacts if the user does not mark themselves safe by the deadline.

![Mobile SOS flow holding the SOS button for 3 seconds to start the 5-second countdown and cancelling before sending](docs/media/sos-countdown.gif)
*Holding SOS for 3 seconds triggers the 5-second countdown (cancelled before zero; no alert or SMS is sent).*

<details>
<summary>Screenshots: Desktop & Mobile SOS Drawer, Home Mobile & About Page</summary>

| View | Desktop (1440x900) | Mobile (390x844) |
|---|---|---|
| **SOS Drawer** | ![Desktop SOS drawer showing 3-second hold button, silent mode, trusted contacts, safe-walk timer, and sound relay](docs/media/sos-desktop.png) | ![Mobile SOS drawer showing 3-second hold button and emergency tools](docs/media/sos-mobile.png) |
| **Home / Landing (Mobile)** | — | ![Mobile home screen showing bilingual Wayward Path landing hero and route search](docs/media/home-mobile.png) |
| **About / Transparency Page** | ![Desktop About page showing live incident counts, active AI/DB stack, sources, and formula](docs/media/about-desktop.png) | ![Mobile About page showing live incident counts and verification transparency](docs/media/about-mobile.png) |

</details>

### 6. Phone-Recorded Media Placeholders (Cannot Capture Headlessly)

Three hardware-dependent flows cannot be captured in a headless browser and have reserved paths in `docs/media/`:

- `docs/media/voice-navigation.gif` — **Voice Commands & Spoken Navigation** (**Working** via Web Speech API `SpeechRecognition` + `speechSynthesis`; browser-dependent).
- `docs/media/sms-composer.gif` — **Pre-filled Offline SMS Composer & 999 Dialer** (**Working** via native `sms:` and `tel:999` links).
- `docs/media/sound-relay.gif` — **Two-Phone Data-Over-Sound SOS Relay** (**Working** via `ggwave`; short acoustic range).

<details>
<summary>Checklist: What to record on your phone to replace these 3 placeholders</summary>

1. **`docs/media/voice-navigation.gif`** (phone with Chrome/Edge + mic permission):
   - Open `/map`, tap the green mic button, say `"route to Uttara"` (or `"উত্তরা যাব"`), then tap **Preview** on the safest route so the spoken navigation banner and turn-by-turn hazard warnings play.
2. **`docs/media/sms-composer.gif`** (phone with mobile data off, test contact saved):
   - Open **SOS**, enable Silent mode (optional), hold **SOS** for 3 s, let the 5 s countdown finish, tap **Send SMS** to show the pre-filled SMS message with coordinates in your phone's Messages app (do not tap Send unless testing with your own number).
3. **`docs/media/sound-relay.gif`** (two phones side-by-side within ~1–2 m):
   - Phone A (offline) triggers SOS → taps **Send over sound (relay)**. Phone B (online) opens **SOS → Listen for nearby SOS** → taps **Listen** and receives `"Someone nearby sent an SOS!"`.

</details>

### 7. Planned Features — **Planned (Not Built)**

- Bluetooth mesh SOS relay (requires a native mobile app)
- Evidence audio recorder attached to SOS events
- Perceptual-hash (`pHash`) recycled-image detection for uploaded screenshots
- Web Push notifications and automated Facebook page/group ingestion

---

## How It Works

### System Architecture

```mermaid
flowchart LR
  subgraph Sources["Public & User Sources"]
    RSS["News RSS\n(Google News, Prothom Alo,\nDhaka Tribune, TBS, Daily Star)"]
    SOC["Social & Fact-Checks\n(Telegram channels, YouTube API,\nRumor Scanner, Dismislab)"]
    USR["User Submissions\n(/check text, URL, screenshot)"]
  end

  subgraph Ingestion["Ingestion & AI Pipeline"]
    ING["/api/ingest · scripts/ingest.ts\n(10-min cron or CLI)"]
    EXT["lib/extract.ts\nAI batch extraction\n(keyword fallback)"]
    GEO["lib/geocode.ts\n190 districts + Dhaka areas\n(+ Nominatim)"]
    PIP["lib/pipeline.ts\nDedupe ≤1 km / ±12–48 h"]
    AUTH["lib/authenticity.ts\nVerify & score (0–100)"]
  end

  subgraph Storage["Storage"]
    DB["Supabase Postgres + Realtime\n(or data/local-db.json)"]
  end

  subgraph Routing["Routing & Explanations"]
    OSRM["OSRM / OpenRouteService\n(up to 3 alternatives)"]
    SCORE["lib/route/score.ts\n150 m radius · 24 h risk\n+ 4-wk stability"]
    EXP["lib/explain.ts\nBangla/English summary"]
  end

  subgraph Client["Frontend PWA (Next.js + Leaflet)"]
    UI["Map, Live Feed, /check,\nArea Cards, Voice UI"]
    SW["public/sw.js + essentials.json\n(Offline map, 592 police/hospitals)"]
  end

  subgraph SOS["Emergency SOS Channels"]
    TG["Telegram Bot\n+ Live /sos/[id] page"]
    SMS["Pre-filled SMS\n+ Call 999"]
    OFF["Siren/Strobe + Bystander QR\n+ ggwave Sound Relay + Queue"]
  end

  RSS & SOC --> ING --> EXT --> GEO --> PIP --> AUTH --> DB
  USR --> AUTH
  DB --> OSRM --> SCORE --> EXP --> UI
  DB --> UI
  UI --> SW
  UI --> TG & SMS & OFF
```

### "Is This Real?" Verification Sequence

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant UI as CheckForm (/check)
  participant API as POST /api/check
  participant Auth as lib/authenticity.ts
  participant AI as Gemini / Claude API
  participant DB as Supabase / local-db

  User->>UI: Paste text, URL, or screenshot
  UI->>API: POST { text, url, image }
  opt URL only without text/image
    API->>API: fetchLinkText(url)
  end
  API->>Auth: checkPost(input)
  Auth->>DB: listFactchecks(40)
  alt AI key configured
    Auth->>AI: analyse(post + image + factchecks)
    AI-->>Auth: JSON (extracted fields, specificity, rumour_signals, image_consistency, factcheck_match)
  else No AI key
    Auth->>Auth: heuristicExtract() + matchFactcheckHeuristic()
  end
  Auth->>Auth: geocode(place_text, district)
  Auth->>DB: findCorroboration() nearby same-type incidents
  Auth->>Auth: Score (0–100), status & bilingual reasons
  opt Valid incident & status != "debunked"
    API->>DB: insertSource() + merge/upsert incident on map
  end
  API-->>UI: { score, status, reasons, matches, location, mapped }
  UI-->>User: Render ScoreGauge, status badge & supporting reasons
```

---

## Verification Statuses & Route Scoring

### Verification Statuses

| Status | UI Label | Score | Rule (`lib/authenticity.ts`) | Map & Routing Weight |
|---|---|---|---|---|
| `verified` | **Verified** | 80–95 | Confirmed by **≥ 1 established news outlet**, or **≥ 3 independent social sources** (copy-pastes count once; community `"I saw this too"` votes add up to 2). | Shown on map · `trust = 1.0` |
| `likely` | **Likely** | 65–79 | **2 independent posts** agree, or a single specific, consistent post scores `≥ 65`. | Shown on map · `trust = 0.6` |
| `unverified` | **Unverified** | 21–64 | Single social post without independent corroboration yet. | Shown on map · `trust = 0.2` (20% weight) |
| `debunked` | **Likely false** | 0–20 | Debunked by Rumor Scanner/Dismislab (`≤ 10`), `≥ 3` community `"This is false"` votes outnumbering `"saw"` 2:1 (`15`), or strong rumour signals (`≤ 20`). | Hidden from map · `trust = 0` (excluded) |

### How Routes Are Scored (`lib/route/score.ts`)

For each candidate route `r` (up to 3 alternatives) and departure hour `h` (`0–23`), Wayward Path · সত্যপথ evaluates every non-debunked incident `i` with `geo_conf ≥ 0.5` lying within **150 m** of the route (excluding incidents within **250 m** of the shared start/end points):

```text
risk(r, h) = Σ [ severity_i × mode_weight(mode, type_i) × geo_conf_i × trust_i
                 × exp(-age_days_i / 14) × time_match(h, hour_i) ]

stability(r)     = std(riskByHour[0..23]) + std(weekly[0..3])
final(r, h)      = risk(r, h) + 0.5 × stability(r) + 0.08 × extra_minutes(r)
Shottopoth Score = round( 100 / (1 + final(r, h) / 4) )
```

- **Mode weights:** Walking weights snatching (`1.0`) and harassment (`1.0`) highest; motorbike weights road accidents (`1.0`) highest; car/CNG weights road accidents (`0.8`) and robbery (`0.5`).
- **24-hour + 4-week stability (`0.5 × stability`):** Prefers routes that stay consistently safe across all hours and the past 4 weeks rather than getting lucky for one hour.
- **District-level guesses excluded:** Incidents with `geo_conf < 0.5` render as faint district circles and never influence route scores.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework & Language** | Next.js 16 (App Router), React 19, TypeScript 5 |
| **Styling & Design** | Tailwind CSS 4, custom CSS variables (`app/globals.css`), Anek Bangla font, Lucide icons |
| **Maps & Heatmaps** | Leaflet (`1.9`), React-Leaflet (`5.0`), `leaflet.heat`, OpenStreetMap tiles |
| **Routing** | OSRM (default fallback) and OpenRouteService (`alternative_routes`, `avoid_polygons`) |
| **Database & Realtime** | Supabase Postgres + Realtime (`data/local-db.json` fallback when unconfigured) |
| **Runtime AI** | Google Gemini REST API (`gemini-3.8-flash` default; `gemini-3.5-flash-lite` on live demo) or Anthropic Claude (`@anthropic-ai/sdk`, `claude-opus-5-5` default), with keyword heuristics fallback |
| **Ingestion** | `fast-xml-parser` (RSS), Telegram public preview scraping, YouTube Data API |
| **Offline & Audio** | Custom Service Worker (`public/sw.js`), `ggwave` (`0.4.0` data-over-sound), `qrcode`, Web Speech API |
| **Testing & Tooling** | Node.js built-in test runner (`node --test tests/logic.test.ts`), ESLint 10 |
| **Hosting & Cron** | Vercel + Supabase `pg_cron` / `pg_net` |

---

## AI Tools Used

- **Runtime AI inside the app (`lib/ai.ts`):**
  - Supports **Google Gemini** (`GEMINI_API_KEY`, default `gemini-3.8-flash`; the live Vercel deployment is running `gemini-3.5-flash-lite`) or **Anthropic Claude** (`@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`, default `claude-opus-5-5`), plus browser-native Web Speech API (`speechSynthesis` / `SpeechRecognition`).
  - Powers structured news/social incident extraction (`lib/extract.ts`), multimodal `"Is this real?"` text and screenshot analysis (`lib/authenticity.ts`), and plain-language Bangla/English route and area briefs (`lib/explain.ts`). When neither API key is set, the pipeline falls back to keyword heuristics.
- **AI tools used to build the project:**
  - **Claude Code** (Claude Opus 5.5) was used to scaffold and implement the application and initial demo workflow.
  - **Antigravity** (Gemini 4 Hydrogen) was used for voiceover studio enhancement, timeline synchronization, HyperFrames video rendering, live media capture, and documentation.
- **Human oversight:** Authenticity scores are estimates, not proof — every rating displays the reasons, matching fact-checks, and attached news/social sources so people can verify claims for themselves.

---

## Getting Started

### Prerequisites

- **Node.js 20+** and **npm**
- All API keys are **optional** for local development: without Supabase, data persists to `data/local-db.json`; without an AI key, keyword heuristics run; without `ORS_API_KEY`, free OSRM routing is used; without a Telegram bot, SOS falls back to SMS/QR/sound.

### Environment Variables (`.env.example`)

Copy `.env.example` to `.env.local` and configure any optional services:

```env
# Copy to .env.local and fill in. Everything is optional — the app runs without any of it:
# no Supabase → local JSON file store (data/local-db.json); no AI key → keyword heuristics;
# no ORS key → free OSRM routing servers.

# Claude (AI extraction, authenticity, screenshots)
ANTHROPIC_API_KEY=
# VIGILANCE_MODEL=claude-opus-5-5

# …or Gemini instead (used only when ANTHROPIC_API_KEY is empty). Free key: https://aistudio.google.com/apikey
GEMINI_API_KEY=
# GEMINI_MODEL=gemini-3.8-flash

# Supabase (Phase 0) — server uses the service-role key; the browser uses the anon key for realtime only
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Routing (better alternatives than the OSRM fallback)
ORS_API_KEY=

# Social sources
TELEGRAM_CHANNELS=prothomalo:news,somoytv:news
YOUTUBE_API_KEY=

# SOS alerts (Phase 4): create a bot with @BotFather; contacts press Start on t.me/<bot>?start=<code>
TELEGRAM_BOT_TOKEN=
NEXT_PUBLIC_TELEGRAM_BOT=
# Public URL used in SOS live-location links (defaults to the request origin)
APP_URL=

# Protects /api/ingest and /api/safewalk checks when deployed (scheduler sends: Authorization: Bearer <secret>)
CRON_SECRET=
```

### Install, Seed, Test, and Run

```bash
# 1. Install dependencies
npm install

# 2. Seed local or Supabase DB with the last 30 days of news (optional, ~1 min)
npm run backfill

# 3. Start the development server
npm run dev
```

Open `http://localhost:3000` (map at `/map`, post checker at `/check`, transparency page at `/about`).

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js development server |
| `npm run build` / `npm start` | Production build and server (Service Worker registers only in production) |
| `npm test` | Run logic test suite (`tests/logic.test.ts`) |
| `npm run ingest` | Run one 2-day ingestion cycle (`-- --watch` polls every 10 min + checks safe-walks every 1 min) |
| `npm run backfill` | Backfill up to 400 items from the last 30 days |
| `npm run places` | Re-geocode `data/places.json` using `data/place-overrides.json` |

### Deploy (Vercel + Supabase)

1. Run [supabase/schema.sql](supabase/schema.sql) in your Supabase SQL editor.
2. Import the repository into Vercel and add your environment variables (`APP_URL` set to your Vercel domain).
3. Enable `pg_cron` and `pg_net` in Supabase, edit the URL and bearer token in [supabase/cron.sql](supabase/cron.sql), and execute it so `/api/ingest` runs every 10 minutes and `/api/safewalk` checks run every minute.
4. Run `npm run backfill` once locally with your Supabase keys in `.env.local` to populate initial incidents.

---

## Project Structure

```text
.
├── app/                      # Next.js App Router pages (/, /map, /check, /about, /sos/[id]) & API routes
│   └── api/                  # incidents, feed, route, check, area, sos, safewalk, contacts, ingest, status
├── components/               # MapView, RoutePanel, FeedPanel, IncidentDrawer, CheckForm, SosPanel, AboutContent
├── data/                     # Bangladesh place gazetteer (places.json, place-overrides.json)
├── docs/media/               # Captured desktop/mobile screenshots and feature GIFs
├── lib/                      # Core logic: ai.ts, authenticity.ts, pipeline.ts, extract.ts, geocode.ts
│   ├── ingest/               # RSS news, Telegram, YouTube, and fact-check ingestors
│   └── route/                # Routing clients (ORS/OSRM) and Shottopoth Score calculator
├── public/                   # Offline service worker (sw.js), 592 police/hospitals (essentials.json), ggwave.js
├── scripts/                  # CLI ingestion, backfill, and gazetteer scripts
├── supabase/                 # Database schema (schema.sql) and scheduler SQL (cron.sql)
└── tests/                    # Unit tests for scoring, verification, geocoding, and relay payloads
```

---

## Honest Limitations

- **Public news and posts, not police data:** Incidents come in near-realtime from public news outlets, Telegram channels, and user submissions rather than official police records.
- **Facebook only via user submissions:** Meta's API does not permit automated scraping of third-party pages or groups, so Facebook posts enter only when users paste text, a link, or a screenshot into `/check`.
- **Locations and times are approximate:** Places and incident hours are estimated from article text. Many Google News headlines omit the time of day, so the hour slider only changes routes where incident times are known; district-level location guesses (`geo_conf < 0.5`) never affect route scoring.
- **SMS requires the user to tap Send:** Web browsers cannot send SMS messages silently; the app pre-fills the SMS body and recipients for the user to confirm in their messaging app.
- **Sound relay is short range:** Data-over-sound (`ggwave`) works over a few metres in the same room, bus, or lift, and requires a nearby phone to have the app open in Listen mode.
- **Voice support depends on the browser:** Voice commands and spoken directions rely on the Web Speech API (supported in Chrome/Edge; unsupported browsers fall back to text and full touch controls). Shake-to-SOS is Android-only, and iOS does not support Background Sync (queued offline alerts send when the app is reopened online).

---

## Roadmap (Planned, Not Built)

- Native mobile wrapper enabling **Bluetooth / Wi-Fi mesh SOS** when neither internet nor cellular signal is available
- **Evidence audio recorder** captured locally during an SOS and uploaded once connectivity returns
- **Perceptual-hash (`pHash`) image checks** to flag recycled photos from older incidents
- **Web Push notifications** for trusted contacts alongside Telegram alerts
- Expanded street-level place gazetteer outside Dhaka

---

## Team & License

Built by **Team `capy_buni`** — **Nazifa Jahan** and **Sajid Alam Chowdhury Omi** — for the **TechArenaX Vibe Coding Challenge (Season 01)**.

*License: No `LICENSE` file is currently committed in the repository; submitted for hackathon evaluation.*
