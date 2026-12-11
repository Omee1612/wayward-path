import { listIncidents } from "@/lib/db";

/** GET /api/incidents?hours=720 — incidents for the map. */
export async function GET(req: Request) {
  const hours = Math.min(24 * 90, Math.max(1, Number(new URL(req.url).searchParams.get("hours") ?? 24 * 30)));
  const incidents = await listIncidents({ sinceHours: hours, limit: 3000 });
  return Response.json({ incidents, at: new Date().toISOString() });
}
