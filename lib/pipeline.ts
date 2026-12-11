import { aiEnabled } from "./ai.ts";
import { checkPost, computeStatus, isNews, recomputeIncident } from "./authenticity.ts";
import { insertIncident, listFactchecks, listIncidents, pendingSources, updateIncident, updateSource } from "./db.ts";
import { extractBatch } from "./extract.ts";
import { geocode, type GeoHit } from "./geocode.ts";
import { bdHour, haversine } from "./geo.ts";
import { guessHour, similarity } from "./text.ts";
import type { Extracted, Incident, Source } from "./types.ts";

const validIso = (s: string) => !!s && !Number.isNaN(Date.parse(s));

function incidentTime(ex: Extracted, src: Source, text: string): { occurred_at: string; hour: number | null } {
  if (validIso(ex.occurred_at)) {
    const hasClock = /T\d\d:\d\d/.test(ex.occurred_at) && !/T00:00(:00)?/.test(ex.occurred_at);
    return { occurred_at: new Date(ex.occurred_at).toISOString(), hour: hasClock ? bdHour(ex.occurred_at) : guessHour(text) };
  }
  return { occurred_at: src.published_at, hour: guessHour(text) };
}

/**
 * Merge into an existing incident or create a new one. Same type and ≤1 km, plus either ±12 h at street level,
 * or matching wording within ±48 h (follow-up articles are often published a day later, and district-level
 * points stack every story in a district on one spot).
 */
export async function upsertIncident(src: Source, ex: Extracted, geo: GeoHit, postScore: number | null): Promise<{ incident: Incident; merged: boolean }> {
  const text = `${src.title}\n${src.text}`;
  const { occurred_at, hour } = incidentTime(ex, src, text);
  const t = Date.parse(occurred_at);
  const d = 0.02;
  const mine = `${ex.summary_bn} ${ex.summary_en} ${src.title}`;
  const candidates = (
    await listIncidents({
      type: ex.type,
      from: new Date(t - 48 * 3600000).toISOString(),
      to: new Date(t + 48 * 3600000).toISOString(),
      bbox: { s: geo.lat - d, n: geo.lat + d, w: geo.lng - d, e: geo.lng + d },
    })
  )
    .map((i) => ({ i, dist: haversine(i.lat, i.lng, geo.lat, geo.lng), dt: Math.abs(Date.parse(i.occurred_at) - t) }))
    .filter(({ i, dist, dt }) => {
      if (dist > 1000) return false;
      const sameWords = similarity(`${i.summary_bn} ${i.summary_en}`, mine) >= 0.5;
      const streetLevel = geo.geo_conf >= 0.5 && i.geo_conf >= 0.5;
      return sameWords || (streetLevel && dt <= 12 * 3600000);
    })
    .sort((a, b) => a.dist - b.dist);

  if (candidates.length) {
    const target = candidates[0].i;
    await updateSource(src.id, { incident_id: target.id, outcome: "merged", processed: true, post_score: postScore });
    const factchecks = await listFactchecks(40);
    const patch = await recomputeIncident(target, factchecks);
    // Prefer the more precise location and the richer summary.
    const better = geo.geo_conf > target.geo_conf ? { lat: geo.lat, lng: geo.lng, geo_conf: geo.geo_conf, place_text: geo.place_text } : {};
    const fill = { ...(target.summary_bn ? {} : { summary_bn: ex.summary_bn }), ...(target.summary_en ? {} : { summary_en: ex.summary_en }), ...(target.hour === null && hour !== null ? { hour } : {}) };
    await updateIncident(target.id, { ...patch, ...better, ...fill });
    return { incident: { ...target, ...patch, ...better, ...fill }, merged: true };
  }

  const status = computeStatus([{ ...src, post_score: postScore }], null);
  const incident = await insertIncident({
    type: ex.type,
    severity: ex.severity,
    lat: geo.lat,
    lng: geo.lng,
    geo_conf: geo.geo_conf,
    place_text: geo.place_text,
    district: ex.district,
    occurred_at,
    hour,
    summary_bn: ex.summary_bn,
    summary_en: ex.summary_en,
    source_count: 1,
    news_count: status.news,
    social_count: isNews(src) ? 0 : 1,
    authenticity_score: status.score,
    status: status.status,
    reasons: status.reasons,
    debunk_url: null,
  });
  await updateSource(src.id, { incident_id: incident.id, outcome: "incident", processed: true, post_score: postScore });
  return { incident, merged: false };
}

/** Link a source to a known incident (e.g. the one the authenticity check matched) and refresh its status. */
export async function attachToIncident(src: Source, incident: Incident, postScore: number | null) {
  await updateSource(src.id, { incident_id: incident.id, outcome: "merged", processed: true, post_score: postScore });
  const patch = await recomputeIncident(incident, await listFactchecks(40));
  await updateIncident(incident.id, patch);
}

export interface ProcessResult {
  processed: number;
  created: number;
  merged: number;
  skipped: number;
  debunked: number;
}

/** Process pending sources: news in AI batches of 10, social posts one by one through the authenticity check. */
export async function processPending(limit = 40): Promise<ProcessResult> {
  const res: ProcessResult = { processed: 0, created: 0, merged: 0, skipped: 0, debunked: 0 };
  const pending = await pendingSources(limit);
  const news = pending.filter(isNews);
  const social = pending.filter((s) => !isNews(s));
  const useAi = aiEnabled();

  for (let b = 0; b < news.length; b += 10) {
    const batch = news.slice(b, b + 10);
    const extracted = await extractBatch(batch.map((s) => ({ title: s.title, text: s.text, published_at: s.published_at })));
    for (let k = 0; k < batch.length; k++) {
      const src = batch[k];
      const ex = extracted[k];
      res.processed++;
      const geo = ex.is_incident ? await geocode(ex.place_text, ex.district, `${src.title}\n${src.text}`, useAi) : null;
      if (!ex.is_incident || !geo) {
        await updateSource(src.id, { processed: true, outcome: "skipped" });
        res.skipped++;
        continue;
      }
      const { merged } = await upsertIncident(src, ex, geo, null);
      if (merged) res.merged++;
      else res.created++;
    }
  }

  for (const src of social) {
    res.processed++;
    const check = await checkPost({ text: `${src.title}\n${src.text}`, url: src.url, published_at: src.published_at });
    if (!check.extracted || !check.geo) {
      await updateSource(src.id, { processed: true, outcome: check.status === "debunked" ? "debunked" : "skipped", post_score: check.score });
      if (check.status === "debunked") res.debunked++;
      else res.skipped++;
      continue;
    }
    if (check.status === "debunked") {
      await updateSource(src.id, { processed: true, outcome: "debunked", post_score: check.score });
      res.debunked++;
      continue;
    }
    const { merged } = await upsertIncident(src, check.extracted, check.geo, check.score);
    if (merged) res.merged++;
    else res.created++;
  }
  return res;
}

/** Re-check recent unverified/likely incidents against new sources and fact-checks (⚪ → ✅ or 🔴). */
export async function recheck(): Promise<number> {
  const factchecks = await listFactchecks(60);
  const open = await listIncidents({ sinceHours: 72, statuses: ["unverified", "likely"] });
  let changed = 0;
  for (const inc of open) {
    const patch = await recomputeIncident(inc, factchecks);
    if (patch.status !== inc.status || patch.source_count !== inc.source_count) {
      await updateIncident(inc.id, patch);
      changed++;
    }
  }
  return changed;
}
