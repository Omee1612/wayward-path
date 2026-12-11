export type LngLat = [number, number]; // GeoJSON order

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Distance in metres from a point to a polyline (equirectangular projection — fine at city scale). */
export function distanceToLine(lat: number, lng: number, line: LngLat[]): number {
  const kx = Math.cos(rad(lat)) * 111320;
  const ky = 110540;
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const ax = (line[i][0] - lng) * kx, ay = (line[i][1] - lat) * ky;
    const bx = (line[i + 1][0] - lng) * kx, by = (line[i + 1][1] - lat) * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const px = ax + t * dx, py = ay + t * dy;
    best = Math.min(best, Math.hypot(px, py));
  }
  if (line.length === 1) best = Math.hypot((line[0][0] - lng) * kx, (line[0][1] - lat) * ky);
  return best;
}

/** Bangladesh local hour (UTC+6, no DST). */
export function bdHour(iso: string): number | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t + 6 * 3600 * 1000).getUTCHours();
}
