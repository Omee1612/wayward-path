# Submission kit — TechArenaX Vibe Coding Challenge S01

Everything for the Google Form, the demo video and the last checks. Fill the `[ ]` placeholders.
**Deadline 12 Dec 2026, 11:59 PM BST — aim to submit by 8:00 PM.**

---

## 1. Form answers

| # | Field | Answer |
|---|---|---|
| 01 | Team name and Team ID | capy_buni (Nazifa Jahan, Sajid Alam Chowdhury Omi) · [Team ID from the confirmation email] |
| 02 | Team leader's email | [the email used at registration] |
| 03 | Project title | **Wayward Path · সত্যপথ** |
| 03 | Short description | see below |
| 04 | Live web app URL | https://wayward-path.vercel.app |
| 05 | GitHub repository URL | [https://github.com/…/vigilance] |
| 06 | Final commit URL | [https://github.com/…/vigilance/commit/<sha>] — copy after the last push |
| 07 | Demo video URL | [YouTube unlisted / Google Drive link — set to "anyone with the link"] |
| 08 | Demo login credentials | Not required — the app has no login |
| 09 | AI tools used | Claude Code (Claude Opus 5.5) to build the app; Claude API (`claude-opus-5-5`) inside the app for incident extraction from news, post authenticity analysis, screenshot reading, and Bangla/English route and area explanations |
| 10 | Theme and categories | **Theme 2: Connect Communities** → Civic Services & Local Solutions + Community Support & Collaboration |

**Short description (≈60 words):**
> Wayward Path reads Bangladesh's news and social media every 10 minutes, uses AI to map crimes and road accidents and to check whether each post is real, and plans routes that stay safe at the hour you travel. If something happens anyway, one button sends an SOS — by Telegram with live location, by SMS without data, or by sound to a nearby phone with no network at all.

**Problem, users and solution (if the form or judges ask):**
> - **Problem:** Road crashes killed 7,359 people in Bangladesh in 2025 (Road Safety Foundation), and snatching is a daily fear in Dhaka. The information is published every day but scattered across outlets and Facebook posts — where rumours spread as fast as facts — and never reaches the person choosing a road home at night.
> - **Users:** students and commuters who walk or take rickshaws, women travelling alone, motorbike riders, parents, and journalists/city officials who want a live view.
> - **Solution:** an AI pipeline turns news and posts into verified, deduplicated map pins with sources; an authenticity engine labels every post (verified / likely / unverified / likely false) with reasons; routing scores alternatives by verified risk at the chosen hour and prefers routes that are consistently safe; and an offline-first SOS covers the moment prevention fails.

**Working vs planned (rulebook requires this):**
> Working: news + Telegram/YouTube ingestion, AI extraction (keyword fallback), live map, safe routing with time slider, AI explanations, area card, "Is this real?" checker with fact-check matching, community votes, SOS (Telegram + live location, SMS, 999, siren, QR, offline queue, sound relay), safe-walk timer, offline police/hospital list, installable PWA, Bangla/English UI.
> Planned: Bluetooth mesh SOS (needs a native app), evidence audio recorder, recycled-image hash check, Web Push. Facebook is read through user submissions only (Meta's API doesn't allow reading others' pages).

---

## 2. Before recording — set up once

- [ ] `.env.local` with `ANTHROPIC_API_KEY` (or `GEMINI_API_KEY`) → run `npm run backfill` so incidents get AI summaries, times and precise places. Check a few pins.
- [ ] Telegram: create a bot with @BotFather, set `TELEGRAM_BOT_TOKEN` and `NEXT_PUBLIC_TELEGRAM_BOT`. On phone B, open the link from SOS → Trusted contacts and press **Start**.
- [ ] Deploy (README → Deploy) so the video shows the live URL and phones can reach it.
- [ ] Phone A: open the live URL → **Install** (Add to Home screen) → add a trusted contact number in SOS → Trusted contacts.
- [ ] Pick a demo route that changes with the time slider (try a few A→B pairs in Dhaka with incidents along them).
- [ ] Find one real recent Bangla news headline and one rumour (e.g. a recent Rumor Scanner debunk) to paste into "Is this real?".
- [ ] Quiet room for the sound-relay shot; both phones' volume up.

## 3. Demo video script (~4 minutes)

| Time | Shot | Say |
|---|---|---|
| 0:00–0:15 | Title card → map of Dhaka | "7,359 people died on Bangladesh's roads last year. Every one was reported somewhere. None of it helped anyone choose a safer road — and much of what spreads on Facebook isn't true." |
| 0:15–0:55 | **Live feed**: headline → "AI reading…" → "Checking authenticity…" → card; pin drops with a ripple. Open a merged incident: "3 sources", reasons, links | "Every 10 minutes Wayward Path reads the news and Telegram. AI pulls out what happened, where and when, and merges the same story from different outlets into one verified pin — with its sources." |
| 0:55–1:40 | **Is this real?** Paste the rumour → 🔴 likely false + "debunked by Rumor Scanner". Paste the real headline → ✅ verified + matching news | "Anyone can check a scary post before sharing it. The AI checks news, other posts, fact-checkers, the wording and the image — and always shows why." |
| 1:40–2:40 | **Safe route** A→B walking: 3 routes, Shottopoth Scores, Bangla explanation. **Drag the slider to 11 PM** → route switches. Switch to motorbike → changes again | "It doesn't just avoid danger now — it scores every route across all 24 hours and the last four weeks, and explains the choice in plain Bangla." |
| 2:40–2:55 | Tap the map → **area card** with trend and riskiest hours | "Tap anywhere for a neighbourhood safety brief." |
| 2:55–3:40 | **SOS on phone A**: hold → countdown → phone B gets the Telegram alert, opens the live map. Turn **mobile data off**: SOS → SMS app opens pre-filled. Two phones, no network: A chirps, B (listen mode) shows "Someone nearby sent an SOS" | "When prevention fails: one button. Internet — live location to your contacts. No data — a ready SMS. No network at all — the phone sends the SOS as sound to a nearby phone, which forwards it." |
| 3:40–3:55 | Safe-walk timer + "I'm safe" | "Set 'home by 11:30' — if you don't check in, your contacts are alerted even if your phone was snatched." |
| 3:55–4:10 | About page | "Honest by design: near-realtime from public news, AI-estimated locations, every pin links its source; browsers can't send SMS silently, and Bluetooth mesh is planned for a native app." |
| 4:10–4:20 | Closing card | Theme 2, categories, AI tools, team name. |

## 4. Final checks (in order)

- [ ] `npm test` and `npm run build` pass.
- [ ] Push to GitHub; copy the **final commit URL**.
- [ ] Open the live URL, GitHub repo and video link in a **private window** — all must open without logging in.
- [ ] Submit the Google Form **before 8 PM**.
