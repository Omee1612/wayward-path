import type { IncidentType } from "./types.ts";

/** Bangla ড়/ঢ়/য় exist in two Unicode forms; NFC keeps them decomposed, so normalise both text and patterns. */
export const nfc = (s: string) => s.normalize("NFC");
const rx = (src: string) => new RegExp(nfc(src), "i");

// Keyword lists drive the cheap pre-filter (before any AI call) and the no-AI fallback classifier.
const TYPE_KEYWORDS: [IncidentType, RegExp][] = [
  ["road_accident", rx("সড়ক দুর্ঘটনা|দুর্ঘটনা|বাসচাপা|ট্রাকচাপা|চাপায়|সংঘর্ষে|মুখোমুখি|উল্টে|road accident|crash|collision|run over|accident")],
  ["snatching", rx("ছিনতাই|ছিনিয়ে|টানা পার্টি|মোবাইল ছিন|snatch|mugg")],
  ["robbery", rx("ডাকাতি|ডাকাত|লুট|robber|looted|dacoit")],
  ["harassment", rx("ইভটিজিং|উত্ত্যক্ত|যৌন হয়রানি|হয়রানি|ধর্ষণ|harass|sexual assault|rape|eve.?teas")],
  ["assault", rx("খুন|হত্যা|ছুরিকাঘাত|কুপিয়ে|ছুরি মেরে|গুলি করে|পিটিয়ে|মারধর|stabbed|stabbing|murder|killed in attack|hacked|beaten")],
];

/** Articles that talk about incidents in aggregate are not single incidents. */
const AGGREGATE = rx("পরিসংখ্যান|মাসে|বছরে|প্রতিবেদন|জরিপ|গবেষণা|statistics|annual|monthly report|survey|in 20\\d\\d\\b");

export function classify(text: string): IncidentType | null {
  const t = nfc(text);
  for (const [type, re] of TYPE_KEYWORDS) if (re.test(t)) return type;
  return null;
}

export function isCandidate(text: string): boolean {
  return classify(text) !== null;
}

export function looksAggregate(text: string): boolean {
  return AGGREGATE.test(nfc(text));
}

/** Follow-up stories (arrests, verdicts, compensation) are not new incidents. Heuristic mode only — AI decides otherwise. */
const FOLLOW_UP = rx("অনুদান|ক্ষতিপূরণ|রায়|জামিন|গ্রেপ্তার|গ্রেফতার|আটক|ধরা পড়|উদ্ধার|মামলা|তদন্ত|arrested|detained|verdict|sentenced|bail|compensation|recovered|probe");

export const looksFollowUp = (text: string) => FOLLOW_UP.test(nfc(text));

const DEAD = rx("নিহত|মৃত্যু|মারা গেছে|প্রাণ গেল|খুন|হত্যা|killed|dead|died|death");

export function guessSeverity(type: IncidentType, text: string): number {
  const dead = DEAD.test(nfc(text));
  if (type === "assault") return dead ? 5 : 3;
  if (type === "road_accident") return dead ? 4 : 3;
  if (type === "robbery") return 3;
  return 2;
}

// Rumour / low-credibility markers (Bangla + English).
const RUMOUR_MARKERS: [RegExp, string, string][] = [
  [rx("শেয়ার করুন|ছড়িয়ে দিন|share before|share this|forward this"), "asks people to share/forward", "শেয়ার/ছড়িয়ে দিতে বলা হয়েছে"],
  [rx("ডিলিট করার আগে|মুছে ফেলার আগে|before (it'?s )?deleted"), "'before it gets deleted' wording", "'ডিলিট হওয়ার আগে' ধরনের কথা"],
  [rx("শুনলাম|শুনেছি|নাকি|বলে শোনা যাচ্ছে|i heard|apparently|rumou?r"), "hearsay, not a first-hand account", "শোনা কথা, নিজে দেখা নয়"],
  [rx("সবাই সাবধান|সাবধান!+|বিপদ!+|urgent!+|alert!+|!!!"), "alarmist wording", "আতঙ্ক ছড়ানো ভাষা"],
  [rx("গুজব নয়|১০০% সত্য|100% true|not fake"), "insists it is true without evidence", "প্রমাণ ছাড়া 'সত্য' দাবি"],
];

export function rumourSignals(text: string): { en: string; bn: string }[] {
  const t = nfc(text);
  return RUMOUR_MARKERS.filter(([re]) => re.test(t)).map(([, en, bn]) => ({ en, bn }));
}

const TIME = rx("\\d{1,2}\\s*(টা|টায়|am|pm|:\\d\\d)|সকাল|দুপুর|বিকেল|সন্ধ্যা|রাত|ভোর|morning|evening|night|midnight|noon");
const JUST_NOW = rx("এইমাত্র|এই মাত্র|কিছুক্ষণ আগে|just now|minutes ago|happening now");

export const mentionsTime = (text: string) => TIME.test(nfc(text));

// Rough part-of-day → hour, used when no exact time is given.
const PART_OF_DAY: [RegExp, number][] = [
  [rx("গভীর রাত|মধ্যরাত|midnight|late night"), 1],
  [rx("ভোর|dawn"), 5],
  [rx("সকাল|morning"), 9],
  [rx("দুপুর|noon"), 13],
  [rx("বিকেল|afternoon"), 16],
  [rx("সন্ধ্যা|evening"), 19],
  [rx("রাত|night"), 22],
];

export function guessHour(text: string): number | null {
  const t = nfc(text);
  const clock = t.match(/(?:^|\D)(\d{1,2})\s*:\s*\d\d\s*(am|pm)?/i) ?? t.match(/(?:^|\D)(\d{1,2})\s*(am|pm)/i);
  if (clock) {
    let h = Number(clock[1]) % 12;
    if (clock[2]?.toLowerCase() === "pm") h += 12;
    else if (!clock[2]) h = Number(clock[1]) % 24;
    if (h >= 0 && h < 24) return h;
  }
  for (const [re, h] of PART_OF_DAY) if (re.test(t)) return h;
  return null;
}
export const claimsJustNow = (text: string) => JUST_NOW.test(nfc(text));

// ---- token similarity (used for dedupe and fact-check matching without AI) ----

const STOP = new Set(
  nfc(
    "the a an of in on at to for and or is was were be by with from this that it as are has have had will after over into near ও এ এই সেই থেকে করে হয় হয়েছে জন্য একটি এক না তার তিনি বলে বলেন করা করেন হবে আর কিন্তু যে সঙ্গে সাথে পর আগে মধ্যে",
  ).split(" "),
);

export function tokens(text: string): Set<string> {
  return new Set(
    nfc(text)
      .toLowerCase()
      .replace(/<[^>]+>/g, " ")
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter((w) => w.length > 1 && !STOP.has(w)),
  );
}

export function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.min(ta.size, tb.size);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .trim();
}
