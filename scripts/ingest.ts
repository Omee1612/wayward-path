// Run one ingestion (or keep running every 10 minutes with --watch).
//   npm run ingest                       one run, last 2 days
//   npm run backfill                     last 30 days, process up to 400 items
//   npm run ingest -- --watch            every 10 minutes + safe-walk checks every minute (local stand-in for the scheduler)
import { runIngest, type Job } from "../lib/jobs.ts";
import { checkSafewalks } from "../lib/sos.ts";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const days = Number(arg("days") ?? 2);
const limit = Number(arg("limit") ?? 40);
const job = (arg("job") ?? "all") as Job;
const watch = process.argv.includes("--watch");

async function once() {
  const started = Date.now();
  const r = await runIngest(job, { days, limit });
  console.log(new Date().toISOString(), `(${((Date.now() - started) / 1000).toFixed(0)}s)`, JSON.stringify(r));
}

await once();
if (watch) {
  setInterval(() => once().catch((e) => console.error(e)), 10 * 60 * 1000);
  // Safe-walk deadlines need minute resolution (the deployed app uses the second pg_cron job instead).
  setInterval(() => checkSafewalks().then((n) => n && console.log(`safe-walk alerts sent: ${n}`)).catch((e) => console.error(e)), 60 * 1000);
}
