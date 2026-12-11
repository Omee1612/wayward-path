import { aiEnabled, jsonCall } from "./ai.ts";
import { heuristicExtract } from "./extract.ts";
import { geocode, type GeoHit } from "./geocode.ts";
import { haversine } from "./geo.ts";
import { confirmationsFor, getIncident, getSourceByUrl, listFactchecks, listIncidents, sourcesForIncident } from "./db.ts";
import { claimsJustNow, mentionsTime, rumourSignals, similarity } from "./text.ts";
import { INCIDENT_TYPES, type AuthenticityResult, type Extracted, type Factcheck, type Incident, type Reason, type Source, type Status } from "./types.ts";

// ---------------------------------------------------------------------------
// Incident status from its sources (concept §5 table)
// ---------------------------------------------------------------------------

export function isNews(s: Pick<Source, "kind">) {
  return s.kind === "news";
}

/** Count social sources that are independent: different accounts AND not copy-pastes of each other. */
export function independentSocial(sources: Pick<Source, "kind" | "outlet" | "text" | "title">[]): number {
  const kept: { outlet: string; text: string }[] = [];
  for (const s of sources) {
    if (isNews(s)) continue;
    const text = `${s.title} ${s.text}`;
    if (kept.some((k) => k.outlet === s.outlet || similarity(k.text, text) >= 0.8)) continue;
    kept.push({ outlet: s.outlet, text });
  }
  return kept.length;
}

export interface Votes {
  saw: number;
  false: number;
}

/**
 * `votes` are community confirmations ("I saw this too" / "This is false"), one per device.
 * Up to 2 "saw" votes count as independent reports; 3+ "false" votes (outnumbering "saw" 2:1)
 * mark a news-less incident as likely false. News reports always outweigh votes.
 */
export function computeStatus(
  sources: Pick<Source, "kind" | "outlet" | "text" | "title" | "post_score">[],
  debunk: Pick<Factcheck, "url" | "outlet"> | null,
  votes: Votes = { saw: 0, false: 0 },
): { status: Status; score: number; reasons: Reason[]; news: number; social: number } {
  const news = sources.filter(isNews).length;
  const reports = independentSocial(sources);
  const social = reports + Math.min(2, votes.saw);
  const bestPost = Math.max(0, ...sources.filter((s) => !isNews(s)).map((s) => s.post_score ?? 0));

  if (debunk) {
    return { status: "debunked", score: 5, news, social: reports, reasons: [{ en: `Matches a claim debunked by ${debunk.outlet}`, bn: `${debunk.outlet} এই দাবিটি ভুয়া প্রমাণ করেছে` }] };
  }
  if (news === 0 && votes.false >= 3 && votes.false >= votes.saw * 2) {
    return { status: "debunked", score: 15, news, social: reports, reasons: [{ en: `${votes.false} people nearby say this is false`, bn: `কাছের ${votes.false} জন বলছেন এটি ভুল` }] };
  }
  if (news >= 1) {
    const extra = Math.min(10, (news - 1) * 3 + social * 2);
    return {
      status: "verified",
      score: 85 + extra,
      news,
      social,
      reasons: [{ en: `Reported by ${news} news source${news > 1 ? "s" : ""}`, bn: `${news}টি সংবাদমাধ্যমে প্রকাশিত` }, ...(reports ? [{ en: `${reports} independent social post(s) agree`, bn: `${reports}টি স্বতন্ত্র সোশ্যাল পোস্ট একই কথা বলছে` }] : [])],
    };
  }
  if (social >= 3) return { status: "verified", score: 80, news, social, reasons: [{ en: `${social} independent sources agree`, bn: `${social}টি স্বতন্ত্র উৎস একই কথা বলছে` }] };
  if (social === 2 || bestPost >= 65)
    return { status: "likely", score: Math.max(65, bestPost), news, social, reasons: [{ en: social === 2 ? "2 independent posts agree" : "Specific, consistent post", bn: social === 2 ? "২টি স্বতন্ত্র পোস্ট একই কথা বলছে" : "নির্দিষ্ট ও সামঞ্জস্যপূর্ণ পোস্ট" }] };
  return { status: "unverified", score: Math.min(50, bestPost || 30), news, social, reasons: [{ en: "Single social post, not yet corroborated", bn: "একটিমাত্র সোশ্যাল পোস্ট, এখনো যাচাই হয়নি" }] };
}

/** Fact-check match without AI: strong word overlap with a recent debunk. */
export function matchFactcheckHeuristic(text: string, factchecks: Factcheck[]): Factcheck | null {
  let best: Factcheck | null = null;
  let bestSim = 0;
  for (const f of factchecks) {
    const s = similarity(text, `${f.title} ${f.summary}`);
    if (s > bestSim) [best, bestSim] = [f, s];
  }
  return bestSim >= 0.5 ? best : null;
}

export async function voteCounts(incidentId: string): Promise<Votes> {
  const all = await confirmationsFor(incidentId);
  return { saw: all.filter((c) => c.vote === "saw").length, false: all.filter((c) => c.vote === "false").length };
}

export async function recomputeIncident(incident: Incident, factchecks: Factcheck[]) {
  const sources = await sourcesForIncident(incident.id);
  const debunk = incident.news_count > 0 ? null : matchFactcheckHeuristic(`${incident.summary_bn} ${incident.summary_en}`, factchecks);
  const votes = await voteCounts(incident.id);
  const r = computeStatus(sources, debunk, votes);
  if (votes.saw && r.status !== "debunked") r.reasons.push({ en: `${votes.saw} ${votes.saw === 1 ? "person" : "people"} nearby saw it too`, bn: `কাছের ${votes.saw} জনও দেখেছেন` });
  return {
    status: r.status,
    authenticity_score: r.score,
    reasons: r.reasons,
    news_count: r.news,
    social_count: sources.length - r.news,
    source_count: sources.length,
    debunk_url: debunk?.url ?? null,
  };
}

// ---------------------------------------------------------------------------
// Single-post check ("Is this real?" and social ingestion)
// ---------------------------------------------------------------------------

export interface PostInput {
  text: string;
  url?: string;
  published_at?: string; // when the post was made, if known
  image?: { data: string; media_type: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
}

interface AiAnalysis extends Extracted {
  post_text: string;
  specificity: number;
  first_hand: boolean;
  rumour_signals: string[];
  image_consistency: "consistent" | "inconsistent" | "unclear" | "no_image";
  image_notes: string;
  factcheck_match: number;
  reasons_en: string[];
  reasons_bn: string[];
}

const ANALYSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "post_text", "is_incident", "type", "severity", "place_text", "district", "occurred_at", "summary_bn", "summary_en",
    "specificity", "first_hand", "rumour_signals", "image_consistency", "image_notes", "factcheck_match", "reasons_en", "reasons_bn",
  ],
  properties: {
    post_text: { type: "string" },
    is_incident: { type: "boolean" },
    type: { type: "string", enum: INCIDENT_TYPES },
    severity: { type: "integer" },
    place_text: { type: "string" },
    district: { type: "string" },
    occurred_at: { type: "string" },
    summary_bn: { type: "string" },
    summary_en: { type: "string" },
    specificity: { type: "integer" },
    first_hand: { type: "boolean" },
    rumour_signals: { type: "array", items: { type: "string" } },
    image_consistency: { type: "string", enum: ["consistent", "inconsistent", "unclear", "no_image"] },
    image_notes: { type: "string" },
    factcheck_match: { type: "integer" },
    reasons_en: { type: "array", items: { type: "string" } },
    reasons_bn: { type: "array", items: { type: "string" } },
  },
};

const ANALYSIS_SYSTEM = `You assess whether a Bangladeshi social-media post about a crime or road accident is credible, for a public-safety map.
You do not decide truth alone — you report signals; the app combines them with news corroboration.
- post_text: the post's text (if a screenshot is given, transcribe the post text from it).
- is_incident / type / severity / place_text / district / occurred_at / summaries: as for a news item (type: snatching, robbery, assault, harassment, road_accident; severity 1-5; occurred_at ISO with +06:00 or "").
- specificity 0-10: concrete place, time, details vs vague claims.
- first_hand: the author appears to have witnessed or experienced it.
- rumour_signals: short phrases for sensational wording, calls to share/forward, fear appeals, political framing, unverifiable claims.
- image_consistency: if an image is attached, do visible signboards, number plates, vehicles, landscape, weather and any visible date fit the claimed place and time? "no_image" if none.
- factcheck_match: index of the fact-check below that debunks the SAME claim, or -1. Only match the same claim, not the same topic.
- reasons_en / reasons_bn: 2-4 short, plain reasons for your signals (Bangla in reasons_bn). Never include names of victims.`;

async function analyse(input: PostInput, factchecks: Factcheck[]): Promise<AiAnalysis | null> {
  const fcList = factchecks.map((f, i) => `[${i}] ${f.outlet}: ${f.title}`).join("\n") || "(none)";
  const content: Parameters<typeof jsonCall>[0]["content"] = [];
  if (input.image) content.push({ type: "image", source: { type: "base64", media_type: input.image.media_type, data: input.image.data } });
  content.push({
    type: "text",
    text: `Post published: ${input.published_at ?? "unknown"}\nPost URL: ${input.url ?? "none"}\nPost text:\n${input.text || "(see screenshot)"}\n\nRecent fact-checks (Bangladesh):\n${fcList}`,
  });
  try {
    return await jsonCall<AiAnalysis>({ system: ANALYSIS_SYSTEM, content, schema: ANALYSIS_SCHEMA, effort: "medium" });
  } catch (e) {
    console.error("analyse failed, using heuristics:", (e as Error).message);
    return null;
  }
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Find already-mapped incidents describing the same event. */
/** `undated`: the post gives no date (e.g. a pasted screenshot), so look back two weeks instead of ±2 days. */
export async function findCorroboration(ex: Extracted, geo: GeoHit, whenIso: string, undated = false): Promise<Incident[]> {
  const t = Date.parse(whenIso);
  const radius = geo.geo_conf >= 0.5 ? 2000 : 6000;
  const d = 0.06;
  const near = await listIncidents({
    type: ex.type,
    from: new Date(t - (undated ? 14 * 24 : 48) * 3600000).toISOString(),
    to: new Date(t + 24 * 3600000).toISOString(),
    bbox: { s: geo.lat - d, n: geo.lat + d, w: geo.lng - d, e: geo.lng + d },
  });
  return near.filter((i) => haversine(i.lat, i.lng, geo.lat, geo.lng) <= radius);
}

export async function checkPost(input: PostInput): Promise<AuthenticityResult & { geo: GeoHit | null; post_text: string }> {
  const factchecks = await listFactchecks(40);
  const useAi = aiEnabled();
  const ai = useAi ? await analyse(input, factchecks) : null;
  const text = ai?.post_text || input.text;
  const reasons: Reason[] = [];
  const matches: AuthenticityResult["matches"] = [];

  if (!text.trim()) {
    return {
      score: 0, status: "unverified", extracted: null, matches, incident_id: null, geo: null, post_text: "",
      reasons: [{ en: "Couldn't read any text (screenshots need the AI key to be set)", bn: "কোনো লেখা পড়া যায়নি (স্ক্রিনশট পড়তে AI কী দরকার)" }],
    };
  }

  const ex: Extracted = ai ?? heuristicExtract({ title: text.slice(0, 200), text, published_at: input.published_at ?? "" });
  const when = (ex.occurred_at && !Number.isNaN(Date.parse(ex.occurred_at)) ? ex.occurred_at : input.published_at) || new Date().toISOString();
  const geo = ex.is_incident || ai === null ? await geocode(ex.place_text, ex.district, text, useAi) : null;

  let score = 40;

  // 1. Fact-check match
  const fc = ai ? (ai.factcheck_match >= 0 ? factchecks[ai.factcheck_match] ?? null : null) : matchFactcheckHeuristic(text, factchecks);
  if (fc) {
    matches.push({ kind: "factcheck", title: fc.title, url: fc.url });
    reasons.push({ en: `Matches a claim already debunked by ${fc.outlet}`, bn: `${fc.outlet} এই দাবিটি আগেই ভুয়া প্রমাণ করেছে` });
  }

  // 2. News corroboration + independent reports
  let corroborated: Incident | null = null;
  // The link itself may be a news article we already ingested: that is direct confirmation.
  const known = input.url ? await getSourceByUrl(input.url) : null;
  if (known && isNews(known) && known.incident_id && !fc) corroborated = await getIncident(known.incident_id);
  if ((geo || corroborated) && !fc) {
    const undated = !input.published_at && !(ex.occurred_at && !Number.isNaN(Date.parse(ex.occurred_at)));
    const near = corroborated || !geo ? [] : await findCorroboration(ex, geo, when, undated);
    corroborated ??= near.find((i) => i.news_count > 0) ?? null;
    const socialNear = near.filter((i) => i.news_count === 0).reduce((n, i) => n + i.social_count, 0);
    if (corroborated) {
      score += 40;
      const srcs = (await sourcesForIncident(corroborated.id)).filter(isNews).slice(0, 3);
      for (const s of srcs) matches.push({ kind: "news", title: `${s.outlet}: ${s.title}`, url: s.url });
      reasons.push({ en: `Confirmed by news: ${srcs.map((s) => s.outlet).join(", ") || "news report"}`, bn: `সংবাদে নিশ্চিত: ${srcs.map((s) => s.outlet).join(", ") || "সংবাদ"}` });
    } else if (socialNear > 0) {
      score += Math.min(20, socialNear * 10);
      reasons.push({ en: `${socialNear} other post(s) report the same nearby`, bn: `কাছাকাছি একই ঘটনা নিয়ে আরও ${socialNear}টি পোস্ট` });
    } else {
      reasons.push({ en: "No news report or other source found yet", bn: "এখনো কোনো সংবাদ বা অন্য উৎস পাওয়া যায়নি" });
    }
  }

  // 3. Specificity
  if (ai) score += Math.min(20, Math.max(0, ai.specificity) * 2) + (ai.first_hand ? 5 : 0);
  else {
    if (geo && geo.geo_conf >= 0.5) score += 10;
    if (mentionsTime(text)) score += 5;
  }
  if (!geo) reasons.push({ en: "No identifiable place", bn: "নির্দিষ্ট কোনো স্থানের উল্লেখ নেই" });

  // 4. Rumour language
  const rumours = rumourSignals(text);
  const rumourCount = Math.max(rumours.length, ai?.rumour_signals.length ?? 0);
  score -= Math.min(30, rumourCount * 10);
  for (const r of rumours) reasons.push(r);

  // 5. Time consistency
  if (input.published_at && claimsJustNow(text) && Date.now() - Date.parse(input.published_at) > 2 * 86400000) {
    score -= 15;
    reasons.push({ en: "Says 'just now' but the post is days old", bn: "'এইমাত্র' বলা হলেও পোস্টটি কয়েকদিন পুরোনো" });
  }

  // 6. Image consistency (AI only)
  if (ai?.image_consistency === "inconsistent") {
    score -= 30;
    reasons.push({ en: `Image doesn't fit the claim: ${ai.image_notes}`, bn: `ছবি দাবির সঙ্গে মেলে না: ${ai.image_notes}` });
  }

  if (ai) for (let i = 0; i < Math.min(ai.reasons_en.length, 3); i++) reasons.push({ en: ai.reasons_en[i], bn: ai.reasons_bn[i] ?? ai.reasons_en[i] });

  score = clamp(score);
  let status: Status;
  if (fc) [status, score] = ["debunked", Math.min(score, 10)];
  else if (corroborated) [status, score] = ["verified", Math.max(score, 80)];
  else if (score >= 65) status = "likely";
  else if (score <= 20) status = "debunked"; // "likely false": rumour signals outweigh everything else
  else status = "unverified";

  return { score, status, reasons: dedupeReasons(reasons), extracted: ex.is_incident ? ex : null, matches, incident_id: corroborated?.id ?? null, geo, post_text: text };
}

function dedupeReasons(rs: Reason[]): Reason[] {
  const seen = new Set<string>();
  return rs.filter((r) => r.en && !seen.has(r.en) && seen.add(r.en));
}
