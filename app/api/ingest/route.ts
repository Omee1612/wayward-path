import { runIngest, type Job } from "@/lib/jobs";

export const maxDuration = 300;

const JOBS: Job[] = ["all", "news", "social", "factchecks", "process"];

/** GET/POST /api/ingest?job=all — called by the scheduler (Supabase pg_cron) every 10 minutes. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const job = (JOBS.includes(q.get("job") as Job) ? q.get("job") : "all") as Job;
  const result = await runIngest(job, { days: Number(q.get("days") ?? 2), limit: Number(q.get("limit") ?? 40) });
  return Response.json(result);
}

export const GET = handle;
export const POST = handle;
