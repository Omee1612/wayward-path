import { ingestNews } from "./ingest/rss.ts";
import { ingestFactchecks, ingestTelegram, ingestYouTube } from "./ingest/social.ts";
import { processPending, recheck } from "./pipeline.ts";

export type Job = "all" | "news" | "social" | "factchecks" | "process";

/** One ingestion run: fetch → store candidates → AI pipeline → re-check statuses. */
export async function runIngest(job: Job = "all", opts: { days?: number; limit?: number } = {}) {
  const out: Record<string, unknown> = { job };
  const errors: string[] = [];
  if (job === "all" || job === "factchecks") {
    const r = await ingestFactchecks();
    out.factchecks = r.stored;
    errors.push(...r.errors);
  }
  if (job === "all" || job === "news") {
    const r = await ingestNews({ days: opts.days });
    out.news = { fetched: r.fetched, stored: r.stored };
    errors.push(...r.errors);
  }
  if (job === "all" || job === "social") {
    const t = await ingestTelegram();
    const y = await ingestYouTube();
    out.social = { telegram: t.stored, youtube: y.stored };
    errors.push(...t.errors, ...y.errors);
  }
  out.pipeline = await processPending(opts.limit ?? 40);
  out.rechecked = await recheck();
  out.errors = errors;
  return out;
}
