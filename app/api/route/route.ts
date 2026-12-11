import { listIncidents } from "@/lib/db";
import { getRoutes } from "@/lib/route/fetch";
import { scoreRoute } from "@/lib/route/score";
import type { LngLat } from "@/lib/geo";
import type { Mode } from "@/lib/types";

const MODES: Mode[] = ["walk", "motorbike", "car"];

function parsePoint(s: string | null): LngLat | null {
  if (!s) return null;
  const [lat, lng] = s.split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : null;
}

/** GET /api/route?from=lat,lng&to=lat,lng&mode=walk — up to 3 routes, each with risk for all 24 hours. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = parsePoint(q.get("from"));
  const to = parsePoint(q.get("to"));
  const mode = (MODES.includes(q.get("mode") as Mode) ? q.get("mode") : "walk") as Mode;
  if (!from || !to) return Response.json({ error: "from and to must be lat,lng" }, { status: 400 });

  let raw;
  try {
    raw = await getRoutes(from, to, mode);
  } catch (e) {
    return Response.json({ error: `Routing service unavailable: ${(e as Error).message}` }, { status: 502 });
  }
  if (!raw.length) return Response.json({ error: "No route found" }, { status: 404 });

  const lats = raw.flatMap((r) => r.coords.map((c) => c[1]));
  const lngs = raw.flatMap((r) => r.coords.map((c) => c[0]));
  const pad = 0.01;
  const incidents = await listIncidents({
    sinceHours: 24 * 60,
    bbox: { s: Math.min(...lats) - pad, n: Math.max(...lats) + pad, w: Math.min(...lngs) - pad, e: Math.max(...lngs) + pad },
  });

  const routes = raw.map((r, idx) => ({ idx, coords: r.coords, duration: r.duration, distance: r.distance, steps: r.steps, ...scoreRoute(r.coords, incidents, mode) }));
  return Response.json({ mode, routes, incidentsConsidered: incidents.length });
}
