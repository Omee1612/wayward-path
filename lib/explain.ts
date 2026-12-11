import { aiEnabled, jsonCall } from "./ai.ts";
import { findPlaceByName } from "./places.ts";
import { TYPE_LABEL, type IncidentType, type Mode, type Reason, type Status } from "./types.ts";

/** Bangla spelling of a known place ("Kuril" → "কুড়িল"), else the name as is. */
const bnPlace = (name: string) => findPlaceByName(name)?.aliases.find((a) => /[ঀ-৿]/.test(a)) ?? name;

export interface ExplainItem {
  type: IncidentType;
  place_text: string;
  hour: number | null;
  status: Status;
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnNum = (n: number) => String(n).replace(/\d/g, (d) => BN_DIGITS[+d]);
const hourBn = (h: number) => `${h < 5 ? "রাত" : h < 12 ? "সকাল" : h < 16 ? "দুপুর" : h < 18 ? "বিকেল" : h < 20 ? "সন্ধ্যা" : "রাত"} ${bnNum(h % 12 || 12)}টা`;
const hourEn = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

const BRIEF_SCHEMA = { type: "object", additionalProperties: false, required: ["bn", "en"], properties: { bn: { type: "string" }, en: { type: "string" } } };

function summarise(items: ExplainItem[]) {
  const byType = new Map<IncidentType, number>();
  for (const i of items) byType.set(i.type, (byType.get(i.type) ?? 0) + 1);
  const places = [...new Set(items.map((i) => i.place_text).filter(Boolean))].slice(0, 3);
  return { byType: [...byType.entries()].sort((a, b) => b[1] - a[1]), places };
}

/** Template used without AI (or if the call fails). */
export function templateRoute(best: ExplainItem[], avoided: ExplainItem[], hour: number): Reason {
  if (!avoided.length && !best.length) return { bn: `${hourBn(hour)}য় কোনো পথেই রিপোর্ট করা ঘটনা নেই — সবচেয়ে দ্রুত পথটি দেখানো হচ্ছে।`, en: `No reported incidents on any route at ${hourEn(hour)} — showing the quickest one.` };
  if (!avoided.length) return { bn: `সব পথেই কিছু ঘটনা আছে; এই পথে ঝুঁকি সবচেয়ে কম ও স্থিতিশীল।`, en: `Every route has some incidents; this one has the lowest and steadiest risk.` };
  const { byType, places } = summarise(avoided);
  const verified = avoided.filter((i) => i.status === "verified").length;
  const typesBn = byType.map(([t, n]) => `${bnNum(n)}টি ${TYPE_LABEL[t].bn}`).join(", ");
  const typesEn = byType.map(([t, n]) => `${n} ${TYPE_LABEL[t].en.toLowerCase()}`).join(", ");
  return {
    bn: `${places.map(bnPlace).join(", ")} এলাকা এড়ানো হয়েছে — অন্য পথে ${typesBn}${verified ? ` (${bnNum(verified)}টি যাচাইকৃত)` : ""}। ${hourBn(hour)}য় এই পথ সবচেয়ে নিরাপদ।`,
    en: `Avoids ${places.join(", ")} — the other routes pass ${typesEn}${verified ? ` (${verified} verified)` : ""}. Safest option at ${hourEn(hour)}.`,
  };
}

const cache = new Map<string, Reason>();

export async function explainRoute(best: ExplainItem[], avoided: ExplainItem[], hour: number, mode: Mode): Promise<Reason> {
  const fallback = templateRoute(best, avoided, hour);
  if (!aiEnabled() || (!best.length && !avoided.length)) return fallback;
  const key = JSON.stringify([best, avoided, hour, mode]);
  if (cache.has(key)) return cache.get(key)!;
  try {
    const out = await jsonCall<Reason>({
      system:
        "You explain safe-route choices for a Bangladeshi public-safety app. Write ONE short sentence in each language (bn: natural Bangla, en: English), max 30 words, specific: name the places and incident types avoided and the hour. Say 'verified' only for verified incidents. No alarmism, no victim details.",
      content: JSON.stringify({ departure_hour_local: hour, travel_mode: mode, incidents_on_chosen_route: best, incidents_avoided_on_other_routes: avoided }),
      schema: BRIEF_SCHEMA,
      effort: "low",
      maxTokens: 4000,
    });
    const r = out?.bn && out.en ? out : fallback;
    cache.set(key, r);
    return r;
  } catch {
    return fallback;
  }
}

export interface AreaStats {
  place: string;
  total: number;
  previous: number;
  byType: [IncidentType, number][];
  hours: number[];
  worst: number | null; // start hour of the riskiest 3-hour window
  verified: number;
}

export function templateArea(s: AreaStats): Reason {
  if (!s.total) return { bn: `${bnPlace(s.place)} এলাকায় গত ৩০ দিনে কোনো রিপোর্ট করা ঘটনা নেই।`, en: `No reported incidents around ${s.place} in the last 30 days.` };
  const top = s.byType[0];
  const trendBn = s.total > s.previous ? "আগের মাসের চেয়ে বেশি" : s.total < s.previous ? "আগের মাসের চেয়ে কম" : "আগের মাসের মতোই";
  const trendEn = s.total > s.previous ? "up from" : s.total < s.previous ? "down from" : "same as";
  return {
    bn: `${bnPlace(s.place)} এলাকায় গত ৩০ দিনে ${bnNum(s.total)}টি ঘটনা (${trendBn}), সবচেয়ে বেশি ${TYPE_LABEL[top[0]].bn}।${s.worst !== null ? ` ${hourBn(s.worst)} থেকে ${hourBn((s.worst + 3) % 24)} সবচেয়ে ঝুঁকির সময়।` : ""}`,
    en: `${s.total} incidents around ${s.place} in the last 30 days (${trendEn} ${s.previous} the month before), mostly ${TYPE_LABEL[top[0]].en.toLowerCase()}.${s.worst !== null ? ` Riskiest between ${hourEn(s.worst)} and ${hourEn((s.worst + 3) % 24)}.` : ""}`,
  };
}

const areaCache = new Map<string, { at: number; brief: Reason }>();

export async function areaBrief(key: string, s: AreaStats): Promise<Reason> {
  const fallback = templateArea(s);
  if (!aiEnabled() || !s.total) return fallback;
  const hit = areaCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60000) return hit.brief;
  try {
    const out = await jsonCall<Reason>({
      system:
        "You write a short safety brief about one Dhaka-area neighbourhood for residents, from incident statistics. 2 sentences per language (bn: natural Bangla, en: English), max 45 words each: what happens most, when it's riskiest, the trend, and one practical tip. Calm and factual, no alarmism.",
      content: JSON.stringify(s),
      schema: BRIEF_SCHEMA,
      effort: "low",
      maxTokens: 4000,
    });
    const brief = out?.bn && out.en ? out : fallback;
    areaCache.set(key, { at: Date.now(), brief });
    return brief;
  } catch {
    return fallback;
  }
}
