import type { LngLat } from "../geo.ts";
import { haversine } from "../geo.ts";
import type { Mode } from "../types.ts";

/** One manoeuvre for spoken navigation (OSRM vocabulary: turn/depart/arrive/roundabout…, modifier left/right/…). */
export interface Step {
  lat: number;
  lng: number;
  type: string;
  modifier: string;
  name: string;
  distance: number; // metres until the next step
}

export interface RawRoute {
  coords: LngLat[];
  duration: number; // seconds
  distance: number; // metres
  via?: boolean; // generated detour
  steps: Step[];
}

const UA = "vigilance-hackathon/0.1";

// ORS instruction type codes → OSRM-style [type, modifier]
const ORS_TYPES: Record<number, [string, string]> = {
  0: ["turn", "left"], 1: ["turn", "right"], 2: ["turn", "sharp left"], 3: ["turn", "sharp right"], 4: ["turn", "slight left"],
  5: ["turn", "slight right"], 6: ["continue", "straight"], 7: ["roundabout", ""], 8: ["exit roundabout", ""], 9: ["turn", "uturn"],
  10: ["arrive", ""], 11: ["depart", ""], 12: ["fork", "slight left"], 13: ["fork", "slight right"],
};

async function ors(from: LngLat, to: LngLat, mode: Mode): Promise<RawRoute[]> {
  const profile = mode === "walk" ? "foot-walking" : "driving-car";
  const res = await fetch(`https://api.openrouteservice.org/v2/directions/${profile}/geojson`, {
    method: "POST",
    headers: { Authorization: process.env.ORS_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ coordinates: [from, to], alternative_routes: { target_count: 3, weight_factor: 1.6, share_factor: 0.6 } }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`ORS HTTP ${res.status}`);
  const data = (await res.json()) as {
    features: { geometry: { coordinates: LngLat[] }; properties: { summary: { duration: number; distance: number }; segments?: { steps: { type: number; name: string; distance: number; way_points: number[] }[] }[] } }[];
  };
  return data.features.map((f) => ({
    coords: f.geometry.coordinates,
    duration: f.properties.summary.duration,
    distance: f.properties.summary.distance,
    steps: (f.properties.segments ?? []).flatMap((s) =>
      s.steps.map((st) => {
        const [lng, lat] = f.geometry.coordinates[st.way_points[0]] ?? f.geometry.coordinates[0];
        const [type, modifier] = ORS_TYPES[st.type] ?? ["continue", "straight"];
        return { lat, lng, type, modifier, name: st.name === "-" ? "" : st.name, distance: st.distance };
      }),
    ),
  }));
}

/** FOSSGIS public OSRM servers (no key). */
async function osrm(points: LngLat[], mode: Mode, alternatives: boolean): Promise<RawRoute[]> {
  const base = mode === "walk" ? "https://routing.openstreetmap.de/routed-foot/route/v1/foot" : "https://routing.openstreetmap.de/routed-car/route/v1/driving";
  const coords = points.map((p) => p.join(",")).join(";");
  const res = await fetch(`${base}/${coords}?overview=full&geometries=geojson&steps=true&alternatives=${alternatives ? 3 : "false"}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  type OsrmStep = { maneuver: { location: LngLat; type: string; modifier?: string }; name: string; distance: number };
  const data = (await res.json()) as { code: string; routes?: { geometry: { coordinates: LngLat[] }; duration: number; distance: number; legs: { steps: OsrmStep[] }[] }[] };
  if (data.code !== "Ok" || !data.routes) throw new Error(`OSRM ${data.code}`);
  return data.routes.map((r) => ({
    coords: r.geometry.coordinates,
    duration: r.duration,
    distance: r.distance,
    // Flatten legs; drop the arrive/depart pair at a detour's via point.
    steps: r.legs
      .flatMap((l, li) => l.steps.filter((s) => !(li < r.legs.length - 1 && s.maneuver.type === "arrive") && !(li > 0 && s.maneuver.type === "depart")))
      .map((s) => ({ lat: s.maneuver.location[1], lng: s.maneuver.location[0], type: s.maneuver.type, modifier: s.maneuver.modifier ?? "", name: s.name, distance: s.distance })),
  }));
}

/** Two routes are "the same" if most sampled points of one lie close to the other. */
function similar(a: RawRoute, b: RawRoute): boolean {
  const step = Math.max(1, Math.floor(a.coords.length / 20));
  let close = 0, n = 0;
  for (let i = 0; i < a.coords.length; i += step) {
    n++;
    const [lng, lat] = a.coords[i];
    if (b.coords.some(([x, y]) => haversine(lat, lng, y, x) < 120)) close++;
  }
  return close / n > 0.85;
}

/**
 * Up to 3 distinct routes. The routing servers often return only 1-2 alternatives in Dhaka,
 * so we add detours through points offset sideways from the midpoint.
 */
export async function getRoutes(from: LngLat, to: LngLat, mode: Mode): Promise<RawRoute[]> {
  let routes: RawRoute[] = [];
  if (process.env.ORS_API_KEY) {
    try {
      routes = await ors(from, to, mode);
    } catch (e) {
      console.error("ORS failed, falling back to OSRM:", (e as Error).message);
    }
  }
  if (!routes.length) routes = await osrm([from, to], mode, true);

  if (routes.length < 3) {
    const [lng1, lat1] = from, [lng2, lat2] = to;
    const mid: LngLat = [(lng1 + lng2) / 2, (lat1 + lat2) / 2];
    // perpendicular unit vector (in degrees, corrected for latitude)
    const k = Math.cos((mid[1] * Math.PI) / 180);
    const dx = (lng2 - lng1) * k, dy = lat2 - lat1;
    const len = Math.hypot(dx, dy) || 1;
    const off = Math.min(0.02, Math.max(0.006, len * 0.2)); // ~0.7–2.2 km
    for (const sign of [1, -1]) {
      if (routes.length >= 3) break;
      const via: LngLat = [mid[0] + ((-dy / len) * off * sign) / k, mid[1] + (dx / len) * off * sign];
      try {
        const [r] = await osrm([from, via, to], mode, false);
        if (r && !routes.some((x) => similar(r, x))) routes.push({ ...r, via: true });
      } catch {
        /* a detour is optional */
      }
    }
  }
  return routes.slice(0, 3);
}
