# Wayward Path · সত্যপথ

> **AI reads Bangladesh's news and social media every few minutes, checks whether each post is real, maps every crime and road accident it can verify, and plans you a route that stays safe — not just now, but at the hour you travel. And if something does happen, one button sends an SOS — even with no internet.**

TechArenaX Vibe Coding Challenge — Season 01
**Theme 2: Connect Communities** → Civic Services & Local Solutions + Community Support & Collaboration

---

## 1. The problem

- **7,359 people died in road crashes in Bangladesh in 2025** (Road Safety Foundation). Motorcycles ≈ 36% of deaths, pedestrians ≈ 21%.
- Snatching (ছিনতাই), mugging and robbery are a daily fear in Dhaka — a recent study reported nearly half of Dhaka residents fear attack or snatching.
- This information **already exists** — it is published in the news every day. But it is scattered across dozens of outlets, buried in articles, and never reaches the person deciding *which road to take home at 11 PM*.
- Even the Road Safety Foundation builds its statistics by **reading newspapers by hand**. Wayward Path · সত্যপথ does that automatically, in near-realtime, and turns it into routes.

## 2. Target users

| User | Need |
|---|---|
| Students & office commuters (walking / rickshaw / bus) | Avoid snatching hotspots, especially at night |
| Women travelling alone | Know which stretch is risky *at this hour* |
| Motorbike riders & ride-share drivers | Avoid crash-prone roads and intersections |
| Parents | See how safe their child's daily route is |
| Journalists / researchers / city officials | Live, searchable incident map and trends |

## 3. Data source — news channels (verified working, 11 Dec 2026)

| Source | Feed | Items |
|---|---|---|
| Google News search (Bangla) | `https://news.google.com/rss/search?q=ছিনতাই+ঢাকা&hl=bn&gl=BD&ceid=BD:bn` | ~94 per query |
| Prothom Alo (Bangla) | `https://www.prothomalo.com/feed/` | ~51 |
| Dhaka Tribune | `https://www.dhakatribune.com/feed/` | ~100 |
| The Business Standard | `https://www.tbsnews.net/top-news/rss.xml` | ~20 |
| The Daily Star | `https://www.thedailystar.net/frontpage/rss.xml` | ~10 |
| Prothom Alo English | `https://en.prothomalo.com/feed/` | ~6 |

**Google News keyword queries** are the main source — targeted and multi-outlet. Run one per keyword:
`ছিনতাই` (snatching), `ডাকাতি` (robbery), `সড়ক দুর্ঘটনা` (road accident), `হত্যা` (murder), `ইভটিজিং/হয়রানি` (harassment), `মোটরসাইকেল দুর্ঘটনা`, plus English equivalents.

> bdnews24's RSS endpoint returned HTML, not a feed — skip it.

### 3b. Social media sources (tested 11 Dec 2026)

Incidents often appear on social media **hours before** the news — but so do rumours. Social posts are pulled in, then **must pass the AI authenticity check (§5)** before they affect routes.

| Source | How | Status | Notes |
|---|---|---|---|
| **Facebook** (posts, groups, pages) | **"Report a post"**: user pastes a link + text, or uploads a **screenshot** → AI reads it (vision) | ✅ buildable | Meta's API doesn't allow reading other people's pages/groups without app review — not possible by the deadline, so Facebook comes in through user submissions. Most BD incident posts are on Facebook, so this is the main social input. |
| **Telegram public channels** | Scrape the public preview page `https://t.me/s/<channel>` every 10 min | ✅ tested, works without login | Follow a configured list of Bangla news/alert channels |
| **YouTube** | YouTube Data API search (`ছিনতাই`, `দুর্ঘটনা` + area) → titles, descriptions, top comments | ✅ free API key needed | Good for accident videos from local news channels |
| **Reddit** (r/dhaka, r/bangladesh) | Reddit API with a free registered app (OAuth) | ⚠️ unauthenticated requests got 403 | Register an app; small but English-speaking, detailed posts |
| **Bluesky** | `app.bsky.feed.searchPosts` with an app password | ⚠️ unauthenticated got 403 | Low BD volume — stretch only |
| X / Twitter | — | ❌ skip | API is paid |

### 3c. Fact-check sources (used by the authenticity check)

| Source | Feed | Status |
|---|---|---|
| **Rumor Scanner Bangladesh** | `https://rumorscanner.com/feed` | ✅ tested, Bangla debunks |
| **Dismislab** | `https://dismislab.com/feed/` | ✅ tested, Bangla debunks |

Every new fact-check article is stored and embedded, so a social post can be matched against **claims already debunked**.

## 4. The AI pipeline (the core)

```
News feeds + social sources (every 10 min, cron)  +  user-submitted Facebook posts/screenshots (instant)
   │
   ▼
0. READ        — screenshots/images → vision model extracts post text, visible place names, signboards, timestamps
   ▼
1. FILTER      — cheap keyword + LLM yes/no: "Is this a specific crime/accident incident in Bangladesh?"
   ▼
2. EXTRACT     — LLM → strict JSON:
                 { type, sub_type, severity(1-5), place_text, district, thana,
                   occurred_at, time_of_day, victims, vehicle_types, summary_bn, summary_en }
   ▼
3. GEOCODE     — match place_text to a seeded Bangladesh area table (district/thana/known spots + lat/lng);
                 fallback: Nominatim (1 req/s). Store a confidence score.
   ▼
4. DEDUPE      — same type + within ~1 km + within ~12 h + similar summary (embedding/LLM check)
                 → merge into ONE incident with "reported by 3 outlets + 7 posts" badge + all source links
   ▼
5. VERIFY      — AI authenticity check (§5) → Authenticity Score 0–100 + status + reasons
                 (news articles from established outlets start high; social posts start "Unverified")
   ▼
6. PUBLISH     — insert into DB → Supabase Realtime → pin drops live on every open map
   ▼
7. RE-CHECK    — every new article/post/fact-check re-scores matching incidents
                 → a grey "unverified" pin can turn green when news confirms it, or red when it's debunked
```

Every pin keeps its **source links** — nothing is invented, everything is traceable.

## 5. AI authenticity check (social posts)

Each social post gets an **Authenticity Score (0–100)**, a status, and a short list of **reasons in Bangla/English** — the AI shows its work.

| Signal | What the AI checks | Effect |
|---|---|---|
| **News corroboration** | Does an article from an established outlet describe the same type of incident, place and time? | Strong ↑ |
| **Independent reports** | Do other posts from *different* accounts/sources describe it, with different wording and photos (not copy-pastes)? | ↑ per independent source; copy-paste forwards count once |
| **Fact-check match** | Does it match a claim Rumor Scanner / Dismislab already debunked? (embedding search over fact-check articles) | → 🔴 Debunked |
| **Specificity** | Concrete place, time, details vs vague "শুনলাম…", "সবাই সাবধান!!" | ↑ / ↓ |
| **Rumour language** | Sensational wording, "share before it's deleted", fear appeals, political framing, no first-hand account | ↓ |
| **Recycled image** | Perceptual hash vs every image seen before (old photo reused?) + vision check: do signboards, number plates, vehicles, weather match the claimed place and time? | Old/mismatched image → strong ↓ |
| **Time consistency** | Claims "just now" but the post is old, or the image metadata is older than the claim | ↓ |
| **Source signals** | Account age / history where the platform exposes it (Reddit, YouTube channel) | small ↑ / ↓ |
| **Community confirmation** | Users nearby tap "I saw this too" / "This is false" | ↑ / ↓ |

**Statuses shown on the map**

| Status | Meaning | Pin | Counts in route risk |
|---|---|---|---|
| ✅ Verified | Corroborated by established news, or 3+ independent sources | solid | 100% |
| 🟡 Likely | Specific, consistent, 2 independent sources | solid, lighter | 60% |
| ⚪ Unverified | Single social post, no corroboration yet | hollow, dashed | 20% |
| 🔴 Likely false / Debunked | Matches a fact-check, recycled image, or contradicted | crossed out, hidden by default | 0% |

A single unverified post **can never** turn a road red on its own — this prevents rumours or deliberate fake reports from moving traffic or branding a neighbourhood.

**Privacy:** store only the post link, extracted incident fields and the score. Never republish victims' names, faces or the original images on the map.

## 6. Features

### Must-have (MVP — ship by 12 Dec)

1. **Live Incident Map of Bangladesh**
   - Pins + heatmap by type: 🔴 crime, 🟠 road accident, 🟣 harassment.
   - New incidents drop in live with a ripple animation.
   - Filters: type, severity, last 24 h / 7 d / 30 d, time of day.
   - Click a pin → AI summary (Bangla/English), time, severity, source links.

2. **Live Feed — "AI is reading the news and social media"**
   - Side panel showing headlines and posts arriving → *AI reading…* → *Checking authenticity…* → extracted card with score → pin flies onto map.
   - This is the demo's wow moment: you watch the AI turn journalism and social chatter into verified data.

3. **"Is this real?" — Report / check a Facebook post**
   - Paste a Facebook link + text, or upload a screenshot.
   - AI reads it, finds matching news and other posts, checks fact-check sites and the image, and returns: **Authenticity Score, status, and the reasons** — e.g. *"⚠️ This photo appeared in 2023 in a different district"* or *"✅ Confirmed by Prothom Alo and Dhaka Tribune, 2 hours ago."*
   - Useful even on its own: anyone can check a scary post before sharing it.

4. **Verification badges + live upgrades** — every pin shows ✅ / 🟡 / ⚪ / 🔴 with its sources. Pins change status live as evidence arrives.

5. **Safe Route A → B**
   - Search/click start and destination.
   - Fetch up to 3 alternative routes (OpenRouteService), score each, highlight the safest.
   - Mode toggle: 🚶 Walk · 🏍️ Motorbike · 🚗 Car/CNG — changes what counts as risk
     (walk weights snatching/harassment; motorbike weights crash hotspots).

6. **Stable & Consistent Route Score** (what makes this different from every "safety map")
   - Score each route not just for *right now*, but across **every hour of the day** and **the last 4 weeks**.
   - Prefer the route that is **reliably** safe over one that is only safe at this moment.
   - Shown as a **Shottopoth Score 0–100** + a small 24-hour risk sparkline per route.

7. **Time Slider** — drag departure time 4 PM → 11 PM and watch the heatmap shift and the recommended route **morph onto different roads**.

8. **AI Route Explanation (Bangla)**
   - *"কুড়িল ফ্লাইওভার এড়ানো হয়েছে — গত ২ সপ্তাহে রাত ১০টার পর ৩টি যাচাইকৃত ছিনতাই।"* ("3 verified snatchings")
   - Short, specific, cites the incidents and their verification status.

9. **Emergency SOS — works offline** (core flow; full design in §7)
   - Hold the SOS button for 3 seconds → contacts get your location, by internet if available, by SMS if not.
   - One-tap call to 999, siren + strobe, and a queue that sends automatically when the network returns.

### Should-have (if time allows)

10. **Sound relay SOS + Safe-walk timer** (see §7)
11. **Area Safety Card** — tap any area/thana: incident counts, worst hours, trend vs last month, AI one-paragraph brief.
12. **Rumour Radar** — a panel of posts the AI flagged as likely false right now, with why ("old photo", "debunked by Rumor Scanner"). Shows the authenticity engine working even when there's no real incident.
13. **Community confirmation** — "I saw this too" / "This is false" buttons feed the authenticity score.
14. **Pin decay** — older incidents fade, so one bad week doesn't brand a neighbourhood forever.

### Stretch

15. **Share my trip** — live link a parent/friend can watch.
16. **Weekly AI digest** — "Top 5 riskiest stretches in Dhaka this week".

## 7. Emergency SOS — works offline

The map and routes help you **avoid** danger. SOS is for when it happens anyway — a snatching, a crash, harassment — often exactly when your data is off, your balance is zero, or the signal is weak.

Wayward Path · সত্যপথ is a **PWA** (installable web app). A service worker caches the app, so it **opens and runs with no internet**. GPS works without internet too.

### How SOS gets out — falls back automatically, best channel first

| Situation | What happens |
|---|---|
| 🟢 **Internet available** | SOS goes to the server → trusted contacts get a push notification / Telegram message with a **live location link** that updates every 15 s, plus battery level and nearest police station and hospital. |
| 🟡 **No internet, mobile signal** | The phone's SMS app opens with a pre-filled message to all trusted contacts: *"SOS! আমি বিপদে আছি। Location: 23.7806, 90.4074 maps.google.com/?q=23.7806,90.4074 · 22:41 · Battery 18%"* — the user taps **Send**. SMS works without data or a data pack. |
| 🔴 **No internet, no signal** | **Sound relay** (below), **siren + strobe**, and a **bystander QR code**. The SOS is saved on the phone and **sends automatically the moment any network returns** (Background Sync). |
| Any situation | **One-tap call to 999** (Bangladesh's emergency line is voice-only — no SMS option found). |

### Features

1. **Hold-to-SOS** — big red button, hold 3 seconds (prevents accidental triggers). Also **shake to SOS** on Android.
2. **Silent SOS** — sends everything without siren or screen change, for robbery or harassment where an alarm could make things worse.
3. **Siren + strobe** — maximum-volume alarm and flashing screen to draw attention. Works fully offline.
4. **Bystander QR** — full-screen QR code holding the SOS message, location and contact numbers. Anyone nearby scans it and sends it from *their* phone.
5. **Sound relay (data-over-sound)** — the phone broadcasts the SOS and coordinates as a short audio chirp (`ggwave` library). Any nearby phone with Wayward Path · সত্যপথ open **hears it, shows the alert, and relays it** to the server when it has network. Phone-to-phone, no internet, no signal, no pairing. Range is a few metres, so it's for a room, a bus or a stuck lift, not a whole street. **The demo wow moment for SOS.**
6. **Safe-walk timer (dead man's switch)** — "I'll be home by 11:30." Set while online; it runs **on the server**. If you don't check in, contacts get your last known location and route. **Works even if the phone is snatched or switched off** — directly relevant to snatching.
7. **Evidence recorder** — optional audio recording saved on the phone, uploaded when back online.
8. **Offline essentials** — cached map tiles for your area plus nearest police stations and hospitals, available with no connection.
9. **SOS → incident (optional)** — afterwards, the user can turn it into a report on the map. It goes through the same authenticity check (§5) like any other post.

### Privacy
Location is shared **only during an SOS or an active safe-walk timer**. Trusted contacts are chosen by the user. Live location links expire when the SOS is closed.

### What a browser cannot do (say this honestly)
- **Send an SMS silently** — the user must tap Send in their SMS app.
- **Bluetooth / Wi-Fi mesh between phones** — browsers can't do this; sound relay is the offline peer-to-peer channel. Bluetooth mesh is **planned for a native app**.
- **Text 999** — not supported by the 999 service; we call it instead.

## 8. Safe-route scoring (how "AI" picks the route)

For each candidate route `r` and departure hour `h`:

```
risk(r, h) = Σ over incidents i near r (≤150 m):
             severity_i × mode_weight(type_i) × recency_i × time_match(h, hour_i) × geo_conf_i × trust_i

trust_i        = 1.0 verified, 0.6 likely, 0.2 unverified, 0 debunked   (from §5)

recency_i      = exp(-age_days / 14)
time_match     = 1.0 same 2-h window, 0.5 adjacent, 0.2 otherwise
mode_weight    = per-mode table (walk: snatching 1.0, accident 0.4 … ; bike: accident 1.0 …)

stability(r)   = std-dev of risk(r, ·) across 24 hours and across the last 4 weekly buckets

final(r)       = risk(r, h) + λ·stability(r) + μ·extra_minutes(r)
Shottopoth Score = 100 / (1 + final / 4)
```

The LLM then writes the human explanation from the top contributing incidents.
Optional: pass the worst hotspot clusters as `avoid_polygons` to OpenRouteService to force a cleaner alternative.

## 9. Screens

1. **Map (home)** — full-screen Bangladesh map, heatmap, live feed panel, filter chips (incl. verification status).
2. **Route planner** — A/B inputs, mode toggle, time slider, 3 route cards (time, Shottopoth Score, sparkline, AI explanation).
3. **Incident detail** — summary, severity, time, **authenticity score + reasons**, all sources (news + posts).
4. **"Is this real?"** — paste link / upload screenshot → authenticity result.
5. **SOS** — always one tap away (floating red button on every screen): hold-to-SOS, silent mode, siren, QR, 999, safe-walk timer, trusted contacts.
6. **Area card** — stats + AI brief.
7. **About / Honesty page** — data sources, how verification works, limitations.

Bangla-first UI with English toggle · large tap targets · works on a cheap Android phone · road-sign paper theme (`#F7F6F3`) with dark olive accents and red reserved for SOS.

## 10. Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js + Tailwind, deployed on Vercel |
| Map | Leaflet + OpenStreetMap tiles (dark style), Leaflet.heat |
| Routing | OpenRouteService Directions (free key, ~2,000 req/day) — `alternative_routes`, `avoid_polygons`; fallback OSRM |
| Database + realtime | Supabase (Postgres + Realtime) |
| AI | One LLM API with vision — cheap/fast model for filter + extraction, stronger model for authenticity reasoning + explanations; embeddings for dedupe and fact-check matching (pgvector in Supabase) |
| Ingestion | Vercel Cron (or Supabase scheduled function) every 10 min → fetch RSS, Telegram previews, YouTube, Reddit, fact-check feeds → pipeline |
| Image checks | Perceptual hash (e.g. `sharp` + a pHash/blockhash library) stored per image |
| Geo lookup | Seeded JSON of Bangladesh districts/thanas + ~150 well-known Dhaka spots with coordinates |
| Offline / PWA | Service worker (Serwist / next-pwa), IndexedDB queue (`idb-keyval`), Background Sync, cached tiles + police/hospital JSON |
| SOS channels | Web Push + Telegram bot (online), `sms:` link (no data), `tel:999`, `ggwave` data-over-sound (last npm release 2022 — test on day 1), QR (`qrcode`) |
| Safe-walk timer | Server-side scheduled check (Supabase cron / Vercel Cron every minute) |

### Data model (minimal)

```
sources    (id, url UNIQUE, kind[news|telegram|youtube|reddit|facebook_submission],
            outlet_or_account, title, text, image_phash, published_at, processed)
factchecks (id, url UNIQUE, outlet, title, claim_summary, embedding, published_at)
incidents  (id, type, sub_type, severity, lat, lng, geo_conf, place_text, thana, district,
            occurred_at, hour, summary_bn, summary_en, source_count,
            authenticity_score, status[verified|likely|unverified|debunked], reasons_json,
            created_at, updated_at)
incident_sources (incident_id, source_id)
confirmations    (incident_id, vote[saw|false], created_at)        -- should-have
contacts   (id, user_id, name, phone, telegram_chat_id)
sos_events (id, user_id, lat, lng, battery, channel[online|sms|sound_relay|queued],
            relayed_by, status[active|resolved], created_at, resolved_at)
sos_locations (sos_id, lat, lng, at)                               -- live trail
safewalks  (id, user_id, due_at, route_json, last_lat, last_lng, status[active|checked_in|alerted])
```

## 11. Demo video script (~4 min)

1. **Hook (15 s)** — "7,359 people died on Bangladesh's roads last year. Every one was reported somewhere. None of it helped anyone choose a safer road — and much of what spreads on Facebook isn't true."
2. **Live ingestion (40 s)** — feed: a real Prothom Alo headline arrives → AI extracts → pin drops in Mohakhali. A Telegram post about the same crash merges in: "reported by 2 outlets + 3 posts".
3. **"Is this real?" (45 s)** — upload a screenshot of a scary Facebook post → AI: *"🔴 Likely false — this photo was used in 2023 in another district; matches a Rumor Scanner fact-check."* Then a real one → *"✅ Verified — confirmed by Dhaka Tribune 1 hour ago."*
4. **Live upgrade (15 s)** — a grey unverified pin turns green as a news article confirming it arrives.
5. **Safe route (60 s)** — Farmgate → Uttara, walking. Three routes, scores, AI Bangla explanation. **Drag the time slider to 11 PM — route jumps to a different road.** Switch to motorbike — route changes again.
6. **SOS offline (40 s)** — turn mobile data **off** on camera → app still opens → hold SOS → SMS app opens pre-filled with location. Then two phones on a table: phone A chirps → phone B shows *"SOS received from nearby — relaying"*. Turn data back on → queued SOS sends itself.
7. **Honesty (15 s)** — "Near-realtime from news and social media; every social post is AI-checked and labelled; locations are AI-estimated; every pin links its sources; SMS needs one tap to send."
8. **Close (20 s)** — Theme/categories, AI tools used, what's planned.

## 12. Honesty notes (required by the rulebook)

- Data is **near-realtime from public news and social posts**, not police data. Say exactly that.
- Authenticity scores are **AI estimates with reasons**, not proof — label them "AI-checked", never "confirmed true" unless news-corroborated.
- Facebook posts come in **through user submissions** (link/screenshot), not automatic scraping — say so.
- Locations are **AI-estimated** from article text — show a confidence level.
- SOS by SMS **opens the SMS app pre-filled; the user taps Send** — browsers can't send SMS silently. Sound relay range is a few metres. Bluetooth mesh is planned, not built.
- Clearly mark which features are functional vs planned in the README and video.
- Seed the DB with ~300 incidents extracted from real recent articles (Google News backfill) so the map is never empty.

## 13. Judging fit

| Criterion | Weight | How Wayward Path · সত্যপথ scores |
|---|---|---|
| Problem Solving & Relevance | 25% | Daily, national, personal pain (crime, crashes **and** viral rumours); avoid danger *and* get help when it happens; backed by RSF numbers |
| Functionality & Completeness | 25% | Real feeds, real social sources, real routing, real live pins, SOS that works with data off — nothing faked |
| UI/UX & Accessibility | 20% | Bangla-first, mobile, dark map, one-tap route, plain-language reasons, works offline and on a cheap phone |
| Innovation & Creativity | 20% | News + social → verified map pipeline, authenticity engine with live status upgrades, time-aware "stable route" scoring, phone-to-phone SOS over sound |
| Code Quality | 10% | Clean pipeline modules, typed JSON schema, README |

## 14. 36-hour build plan

**11 Dec (today)**
- [ ] Next.js + Supabase + Leaflet skeleton, deploy to Vercel early
- [ ] News RSS fetch → LLM extract → geocode → insert (backfill → ~300 incidents)
- [ ] Map with pins, heatmap, filters, incident popup
- [ ] ORS routing: 3 alternatives + risk scoring + best-route highlight
- [ ] Fact-check feeds (Rumor Scanner, Dismislab) → store + embed
- [ ] PWA setup (service worker, installable) + SOS core: hold button, `sms:` pre-fill, `tel:999`, siren + strobe, offline queue
- [ ] 15-minute `ggwave` test on two phones — decides whether sound relay stays in the plan

**12 Dec (submission day — submit by ~8 PM, deadline 11:59 PM)**
- [ ] "Is this real?" screenshot/link check + authenticity score + reasons  ← highest priority of the day
- [ ] Telegram channel ingestion (+ YouTube if time) through the same pipeline
- [ ] Cron ingestion + Realtime pin drop + live feed panel + status upgrades
- [ ] Time slider + stability score + mode toggle
- [ ] AI Bangla route explanation
- [ ] SOS online channel (push / Telegram + live location link), sound relay, safe-walk timer
- [ ] Bangla UI polish, mobile check
- [ ] README (features done vs planned, AI tools used), demo video, final commit URL, submit form

> If time runs short, cut in this order: Reddit/Bluesky → YouTube → evidence recorder → recycled-image hash → Area card → safe-walk timer → sound relay. Never cut: news map, "Is this real?", safe route, time slider, offline SOS core (button, SMS, 999, siren, queue).

## 15. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Geocoding wrong for vague places | Seeded area table + confidence score; low-confidence pins drawn as fuzzy circles |
| ORS quota / alternative routes limits | Cache routes; OSRM fallback; demo on pre-tested A→B pairs |
| Duplicate stories across outlets | Dedupe step (type + distance + time + summary similarity) |
| Stigmatising neighbourhoods | Recency decay, source links, "news-reported" wording, no permanent red zones |
| LLM cost | Keyword pre-filter before LLM; cheap model for extraction |
| Demo-day feed is quiet | Backfilled data + a "replay last 24 h" button for the feed |
| Fake reports / brigading | Unverified posts weigh 20% max in routing; status needs independent corroboration; copy-paste forwards count once |
| AI wrongly calls a real post fake (or vice versa) | Always show reasons + sources; label as "AI-checked"; community "this is wrong" feedback |
| Facebook can't be scraped | User submission flow (link/screenshot) — clearly stated |
| Telegram preview HTML changes | Small parser with a fallback; it's one source of several |
| Victim privacy | Store link + extracted fields only; no names/faces/original images on the map |
| Accidental SOS | 3-second hold + 5-second cancel countdown before sending |
| `ggwave` unmaintained / unreliable in noise | Test on day 1; it's a should-have; SMS + queue + QR still cover offline |
| iOS limits (no Background Sync, motion permission) | Queue retries whenever the app is opened; shake-to-SOS Android-only; button always works |
| SOS location stale without GPS fix | Show accuracy radius; send last known location with its timestamp |

---

*Sources: Road Safety Foundation 2025 report via [UNB](https://unb.com.bd/category/Bangladesh/7359-people-killed-in-road-accidents-in-2025-road-safety-foundations-count-almost-static/177075), [Financial Express](https://thefinancialexpress.com.bd/national/road-accidents-rise-60pc-deaths-36pc-in-five-years); [OpenRouteService plans](https://openrouteservice.org/plans/); [Meta – Page Public Content Access](https://developers.facebook.com/docs/features-reference/page-public-content-access). News, social and fact-check feeds tested 11 Dec 2026.*
