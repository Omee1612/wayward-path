import { listIncidents } from "@/lib/db";
import { areaBrief, type AreaStats } from "@/lib/explain";
import { haversine } from "@/lib/geo";
import { PLACES } from "@/lib/places";
import type { Incident, IncidentType } from "@/lib/types";

const RADIUS = 1500;
const DAY = 86400000;

/** GET /api/area?lat=&lng= — safety card for the area around a tapped point. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat"));
  const lng = Number(q.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return Response.json({ error: "lat and lng required" }, { status: 400 });

  const nearest = PLACES.filter((p) => p.kind === "area")
    .map((p) => ({ p, d: haversine(lat, lng, p.lat, p.lng) }))
    .sort((a, b) => a.d - b.d)[0];
  const place = nearest && nearest.d < 4000 ? nearest.p.name : `${lat.toFixed(3)}, ${lng.toFixed(3)}`;

  const d = 0.02;
  const near = (await listIncidents({ sinceHours: 60 * 24, bbox: { s: lat - d, n: lat + d, w: lng - d, e: lng + d } })).filter(
    (i) => i.geo_conf >= 0.5 && i.status !== "debunked" && haversine(lat, lng, i.lat, i.lng) <= RADIUS,
  );
  const cut = Date.now() - 30 * DAY;
  const recent = near.filter((i) => Date.parse(i.occurred_at) >= cut);
  const previous = near.length - recent.length;

  const byTypeMap = new Map<IncidentType, number>();
  const hours = new Array(24).fill(0);
  for (const i of recent) {
    byTypeMap.set(i.type, (byTypeMap.get(i.type) ?? 0) + 1);
    if (i.hour !== null) hours[i.hour]++;
  }
  let worst: number | null = null;
  let worstSum = 0;
  for (let h = 0; h < 24; h++) {
    const s = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24];
    if (s > worstSum) [worst, worstSum] = [h, s];
  }
  const stats: AreaStats = {
    place,
    total: recent.length,
    previous,
    byType: [...byTypeMap.entries()].sort((a, b) => b[1] - a[1]),
    hours,
    worst,
    verified: recent.filter((i) => i.status === "verified").length,
  };
  const brief = await areaBrief(`${lat.toFixed(3)},${lng.toFixed(3)}`, stats);
  const top: Pick<Incident, "id" | "type" | "summary_bn" | "summary_en" | "occurred_at" | "status">[] = recent
    .slice(0, 4)
    .map(({ id, type, summary_bn, summary_en, occurred_at, status }) => ({ id, type, summary_bn, summary_en, occurred_at, status }));
  return Response.json({ ...stats, brief, incidents: top });
}
