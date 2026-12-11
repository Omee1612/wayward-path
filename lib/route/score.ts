import { distanceToLine, haversine, type LngLat } from "../geo.ts";
import type { Incident, IncidentType, Mode, Status } from "../types.ts";

export const NEAR_METRES = 150;
export const ENDPOINT_METRES = 250;

export const MODE_WEIGHT: Record<Mode, Record<IncidentType, number>> = {
  walk: { snatching: 1.0, robbery: 0.9, assault: 0.9, harassment: 1.0, road_accident: 0.5 },
  motorbike: { snatching: 0.4, robbery: 0.6, assault: 0.4, harassment: 0.2, road_accident: 1.0 },
  car: { snatching: 0.2, robbery: 0.5, assault: 0.3, harassment: 0.1, road_accident: 0.8 },
};

export const TRUST: Record<Status, number> = { verified: 1, likely: 0.6, unverified: 0.2, debunked: 0 };

const DAY = 86400000;

export interface Contributor {
  id: string;
  type: IncidentType;
  hour: number | null;
  status: Status;
  place_text: string;
  weight: number; // all-hours base weight
  lat: number;
  lng: number;
}

export interface ScoredRoute {
  riskByHour: number[]; // 24 values
  weekly: number[]; // risk per week bucket, newest first (4)
  stability: number;
  contributors: Contributor[]; // the 8 that weigh most
  nearCount: number; // every reported incident near the route (contributors is capped)
}

export function timeMatch(h: number, incidentHour: number | null): number {
  if (incidentHour === null) return 0.5;
  const d = Math.min(Math.abs(h - incidentHour), 24 - Math.abs(h - incidentHour));
  return d <= 1 ? 1 : d <= 3 ? 0.5 : 0.2;
}

const std = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

/** Score one route geometry against incidents (concept §8). */
export function scoreRoute(line: LngLat[], incidents: Incident[], mode: Mode, now = Date.now()): ScoredRoute {
  const riskByHour = new Array(24).fill(0);
  const weekly = [0, 0, 0, 0];
  const contributors: Contributor[] = [];

  const [start, end] = [line[0], line[line.length - 1]];
  for (const i of incidents) {
    if (i.geo_conf < 0.5 || i.status === "debunked") continue; // district-level guesses don't belong on a street
    if (distanceToLine(i.lat, i.lng, line) > NEAR_METRES) continue;
    // Every alternative shares the start and end areas, so incidents there can't tell routes apart.
    if (haversine(i.lat, i.lng, start[1], start[0]) < ENDPOINT_METRES || haversine(i.lat, i.lng, end[1], end[0]) < ENDPOINT_METRES) continue;
    const ageDays = Math.max(0, (now - Date.parse(i.occurred_at)) / DAY);
    const base = i.severity * MODE_WEIGHT[mode][i.type] * i.geo_conf * TRUST[i.status];
    const recency = Math.exp(-ageDays / 14);
    for (let h = 0; h < 24; h++) riskByHour[h] += base * recency * timeMatch(h, i.hour);
    const week = Math.floor(ageDays / 7);
    if (week < 4) weekly[week] += base;
    contributors.push({ id: i.id, type: i.type, hour: i.hour, status: i.status, place_text: i.place_text, weight: base * recency, lat: i.lat, lng: i.lng });
  }
  contributors.sort((a, b) => b.weight - a.weight);
  return { riskByHour, weekly, stability: std(riskByHour) + std(weekly), contributors: contributors.slice(0, 8), nearCount: contributors.length };
}

export const LAMBDA = 0.5; // weight of instability
export const MU = 0.08; // risk points per extra minute

/** Lower is better. */
export function finalRisk(r: { riskByHour: number[]; stability: number; duration: number }, hour: number, fastest: number): number {
  const extraMin = Math.max(0, (r.duration - fastest) / 60);
  return r.riskByHour[hour] + LAMBDA * r.stability + MU * extraMin;
}

/** Shottopoth Score 0-100 (higher = safer). */
export function vigilanceScore(final: number): number {
  return Math.round(100 / (1 + final / 4));
}

export interface RouteSummary {
  idx: number;
  duration: number; // s
  score: number;
  nearCount: number;
}

/** Safest vs fastest in real numbers. Never reports "fewer incidents" unless the safest route really has fewer. */
export function compareRoutes(safe: RouteSummary, fast: RouteSummary) {
  if (safe.idx === fast.idx) return { same: true as const };
  return {
    same: false as const,
    minutesLonger: Math.max(0, Math.round((safe.duration - fast.duration) / 60)),
    fewerIncidents: Math.max(0, fast.nearCount - safe.nearCount),
    scoreGain: safe.score - fast.score,
  };
}
