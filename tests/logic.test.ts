import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, guessHour, rumourSignals, similarity, looksAggregate } from "../lib/text.ts";
import { matchPlace } from "../lib/places.ts";
import { distanceToLine, bdHour, type LngLat } from "../lib/geo.ts";
import { scoreRoute, finalRisk, timeMatch, vigilanceScore } from "../lib/route/score.ts";
import { computeStatus, independentSocial } from "../lib/authenticity.ts";
import { parseTelegram } from "../lib/ingest/social.ts";
import type { Incident } from "../lib/types.ts";

test("classifies Bangla and English incident text", () => {
  assert.equal(classify("মিরপুরে ছিনতাইকারীর ছুরিকাঘাতে যুবক আহত"), "snatching");
  assert.equal(classify("বাসচাপায় মোটরসাইকেল আরোহী নিহত"), "road_accident");
  assert.equal(classify("Robbers looted a shop in Savar"), "robbery");
  assert.equal(classify("Cabinet approves new budget"), null);
  assert.ok(looksAggregate("নভেম্বরে সড়ক দুর্ঘটনায় ৫০০ জন নিহত: প্রতিবেদন"));
});

test("matches places: area beats district, handles both Unicode forms of য়", () => {
  assert.equal(matchPlace("ঢাকার মিরপুর ১০ নম্বরে ছিনতাই")?.place.name, "Mirpur 10");
  assert.equal(matchPlace("মিরপুর-১০ এ দুর্ঘটনা")?.place.name, "Mirpur 10");
  const precomposed = "নারায়ণগঞ্জে ডাকাতি"; // নারায়ণগঞ্জে ডাকাতি with U+09DF
  assert.equal(matchPlace(precomposed)?.place.name, "Narayanganj");
  assert.equal(matchPlace("ফেনীতে ঢাকা-চট্টগ্রাম মহাসড়কে বাস উল্টে নিহত ৩")?.place.name, "Feni");
  assert.equal(matchPlace("Snatching reported near Farmgate last night")?.place.name, "Farmgate");
  assert.equal(matchPlace("Fenix Tower opened"), null);
});

test("guesses hour from clock times and parts of day", () => {
  assert.equal(guessHour("রাত ১১টার দিকে"), 22); // Bangla digits fall back to part of day
  assert.equal(guessHour("at 10:30 pm near Kuril"), 22);
  assert.equal(guessHour("ভোরে ট্রাকচাপা"), 5);
  assert.equal(guessHour("no time given"), null);
  assert.equal(bdHour("2026-12-10T18:00:00Z"), 0);
});

test("rumour markers and similarity", () => {
  assert.equal(rumourSignals("সবাই সাবধান!!! শেয়ার করুন").length, 2);
  assert.ok(similarity("মিরপুরে ছিনতাই যুবক আহত", "মিরপুরে ছিনতাইকারীর হামলায় যুবক আহত") > 0.4);
  assert.ok(similarity("budget approved", "snatching in Mirpur") === 0);
});

const src = (kind: string, outlet: string, text: string, post_score: number | null = null) => ({ kind: kind as "news", outlet, title: text, text, post_score });

test("incident status follows the concept §5 table", () => {
  assert.equal(computeStatus([src("news", "Prothom Alo", "a")], null).status, "verified");
  assert.equal(computeStatus([src("telegram", "a", "post one about mirpur")], null).status, "unverified");
  assert.equal(computeStatus([src("telegram", "a", "first post mirpur snatching"), src("youtube", "b", "a different video about kuril crash")], null).status, "likely");
  assert.equal(computeStatus([src("news", "x", "a")], { url: "u", outlet: "Rumor Scanner" }).status, "debunked");
  // copy-pasted forwards from different accounts count once
  assert.equal(independentSocial([src("telegram", "a", "same exact text here"), src("telegram", "b", "same exact text here")]), 1);
});

const inc = (o: Partial<Incident>): Incident => ({
  id: crypto.randomUUID(), type: "snatching", severity: 3, lat: 23.75, lng: 90.39, geo_conf: 0.8, place_text: "", district: "",
  occurred_at: new Date().toISOString(), hour: 22, summary_bn: "", summary_en: "", source_count: 1, news_count: 1, social_count: 0,
  authenticity_score: 90, status: "verified", reasons: [], debunk_url: null, created_at: "", updated_at: "", ...o,
});

test("route scoring: nearby, time-matched, trusted incidents raise risk", () => {
  const a: LngLat[] = [[90.38, 23.75], [90.40, 23.75]]; // passes the incident
  const b: LngLat[] = [[90.38, 23.76], [90.40, 23.76]]; // ~1.1 km north
  assert.ok(distanceToLine(23.75, 90.39, a) < 1);
  const incidents = [inc({}), inc({ status: "debunked" }), inc({ geo_conf: 0.4 })];
  const ra = scoreRoute(a, incidents, "walk");
  const rb = scoreRoute(b, incidents, "walk");
  assert.equal(ra.contributors.length, 1); // debunked and district-level ignored
  assert.equal(scoreRoute(a, [inc({ lat: 23.75, lng: 90.3801 })], "walk").contributors.length, 0); // at the start point: shared by every route
  assert.equal(rb.contributors.length, 0);
  assert.ok(ra.riskByHour[22] > ra.riskByHour[14]); // night incident matters more at night
  assert.ok(scoreRoute(a, incidents, "car").riskByHour[22] < ra.riskByHour[22]); // snatching matters less by car
  assert.equal(timeMatch(23, 0), 1);
  const fa = finalRisk({ ...ra, duration: 600 }, 22, 600);
  const fb = finalRisk({ ...rb, duration: 720 }, 22, 600);
  assert.ok(fb < fa && vigilanceScore(fb) > vigilanceScore(fa));
});

test("parses Telegram public preview HTML", () => {
  const html = `<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message" data-post="prothomalo/123">
  <div class="tgme_widget_message_text js-message_text" dir="auto">মিরপুরে <b>ছিনতাই</b><br/>বিস্তারিত</div>
  <time datetime="2026-12-11T10:00:00+00:00" class="time">10:00</time></div></div>`;
  const [p] = parseTelegram(html, "prothomalo");
  assert.equal(p.url, "https://t.me/prothomalo/123");
  assert.match(p.text, /মিরপুরে ছিনতাই/);
});

import { encodeRelayPayload, parseRelayPayload } from "../lib/relay.ts";
import { templateArea, templateRoute } from "../lib/explain.ts";

test("sound-relay payload round-trips and fits ggwave's 140-byte limit", () => {
  const p = { user_id: "0f8fad5b-d9cb-469f-a165-70867728950e", lat: 23.78061, lng: 90.40739, battery: 18 };
  const s = encodeRelayPayload(p);
  assert.ok(new TextEncoder().encode(s).length <= 140);
  assert.deepEqual(parseRelayPayload(s), p);
  assert.deepEqual(parseRelayPayload(encodeRelayPayload({ ...p, lat: null, lng: null, battery: null })), { ...p, lat: null, lng: null, battery: null });
  assert.equal(parseRelayPayload("VSOS1|x|999|0|1")?.lat, null); // out-of-range latitude dropped
  assert.equal(parseRelayPayload("hello"), null);
});

test("community votes: 'saw' adds corroboration, 'false' can flag a news-less report", () => {
  const post = [src("telegram", "a", "single post about kuril snatching", 40)];
  assert.equal(computeStatus(post, null).status, "unverified");
  assert.equal(computeStatus(post, null, { saw: 1, false: 0 }).status, "likely");
  assert.equal(computeStatus(post, null, { saw: 0, false: 3 }).status, "debunked");
  assert.equal(computeStatus([src("news", "Prothom Alo", "x")], null, { saw: 0, false: 5 }).status, "verified"); // news outweighs votes
});

test("explanation templates name what was avoided", () => {
  const r = templateRoute([], [{ type: "snatching", place_text: "Kuril", hour: 22, status: "verified" }], 22);
  assert.match(r.en, /Kuril/);
  assert.match(r.en, /10 PM/);
  assert.match(r.bn, /কুড়িল|Kuril/);
  const a = templateArea({ place: "Farmgate", total: 3, previous: 1, byType: [["snatching", 2], ["road_accident", 1]], hours: new Array(24).fill(0), worst: 21, verified: 3 });
  assert.match(a.en, /3 incidents around Farmgate/);
});

import { parseCommand } from "../lib/voice.ts";
import { instruction, hazardWarning } from "../lib/navigator.ts";

test("voice commands parse in Bangla and English", () => {
  assert.equal(parseCommand("SOS").kind, "sos");
  assert.equal(parseCommand("বাঁচাও").kind, "sos");
  assert.equal(parseCommand("is this area safe").kind, "area");
  assert.equal(parseCommand("এই এলাকা কি নিরাপদ").kind, "area");
  assert.deepEqual(parseCommand("show accidents"), { kind: "filter", type: "road_accident" });
  assert.deepEqual(parseCommand("দুর্ঘটনা দেখাও"), { kind: "filter", type: "road_accident" });
  assert.deepEqual(parseCommand("ছিনতাই দেখাও"), { kind: "filter", type: "snatching" });
  const r1 = parseCommand("route to Uttara");
  assert.equal(r1.kind, "route");
  assert.equal(r1.kind === "route" && r1.place?.name, "Uttara");
  const r2 = parseCommand("উত্তরা যাব");
  assert.equal(r2.kind === "route" && r2.place?.name, "Uttara");
  const r3 = parseCommand("navigate to somewhere unknown");
  assert.equal(r3.kind === "route" && r3.place, null);
  assert.equal(parseCommand("what's the weather").kind, "unknown");
});

test("spoken navigation instructions", () => {
  const step = (type: string, modifier: string, name = "") => ({ lat: 0, lng: 0, type, modifier, name, distance: 0 });
  assert.equal(instruction(step("turn", "left", "Mirpur Road")).en, "Turn left onto Mirpur Road");
  assert.equal(instruction(step("turn", "right")).bn, "ডানে ঘুরুন");
  assert.equal(instruction(step("arrive", "")).en, "You have arrived");
  assert.match(instruction(step("roundabout", "", "Shapla Chattar")).en, /roundabout/);
  assert.match(hazardWarning({ id: "x", type: "snatching", place_text: "Kuril", lat: 0, lng: 0 }).en, /snatching reported ahead near Kuril/);
});

import { compareRoutes } from "../lib/route/score.ts";

test("safest vs fastest: real numbers, never claims fewer incidents it doesn't have", () => {
  const safe = { idx: 1, duration: 24 * 60, score: 82, nearCount: 1 };
  const fast = { idx: 0, duration: 20 * 60, score: 61, nearCount: 8 };
  assert.deepEqual(compareRoutes(safe, fast), { same: false, minutesLonger: 4, fewerIncidents: 7, scoreGain: 21 });
  assert.deepEqual(compareRoutes(safe, safe), { same: true });
  // Safest because the incidents are older or at other hours, not fewer: report 0 fewer.
  const r = compareRoutes({ ...safe, nearCount: 9 }, fast);
  assert.equal(!r.same && r.fewerIncidents, 0);
});

test("route voice commands: safest, fastest, start, stop", () => {
  assert.equal(parseCommand("safest route").kind, "safest");
  assert.equal(parseCommand("নিরাপদ পথ দেখাও").kind, "safest");
  assert.equal(parseCommand("fastest route").kind, "fastest");
  assert.equal(parseCommand("দ্রুততম পথ").kind, "fastest");
  assert.equal(parseCommand("start").kind, "start");
  assert.equal(parseCommand("Start navigation").kind, "start");
  assert.equal(parseCommand("শুরু করো").kind, "start");
  assert.equal(parseCommand("stop").kind, "stop");
  assert.equal(parseCommand("থামো").kind, "stop");
  // A named place still means "route there"
  const r = parseCommand("safest route to Uttara");
  assert.equal(r.kind === "route" && r.place?.name, "Uttara");
});

import { extractLinkText, isPrivateHost } from "../lib/link.ts";

test("link reader: blocks private hosts, extracts article text", () => {
  for (const h of ["localhost", "127.0.0.1", "10.2.3.4", "192.168.1.1", "172.20.0.5", "169.254.169.254", "::1", "printer.local"]) assert.equal(isPrivateHost(h), true, h);
  for (const h of ["www.prothomalo.com", "8.8.8.8", "172.32.0.1"]) assert.equal(isPrivateHost(h), false, h);
  const html = `<html><head><title>x</title><meta property="og:title" content="Two hurt in Mirpur crash"><meta name="description" content="A bus hit a rickshaw &amp; fled."></head>
    <body><script>var a = "<p>not this</p>";</script><p>Short.</p><p>Police said the bus hit the rickshaw near Mirpur 10 at around 11pm on Tuesday.</p></body></html>`;
  const t = extractLinkText(html);
  assert.match(t, /^Two hurt in Mirpur crash\nA bus hit a rickshaw & fled\.\nPolice said/);
  assert.doesNotMatch(t, /not this|Short\./);
});
