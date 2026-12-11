/**
 * Payload sent over sound (ggwave, max ~140 bytes): "VSOS1|<device id>|<lat>|<lng>|<battery>".
 * Shared by the phone that chirps, the phone that listens, and the relay API.
 */

export interface RelayPayload {
  user_id: string;
  lat: number | null;
  lng: number | null;
  battery: number | null;
}

export function encodeRelayPayload(p: RelayPayload): string {
  const f = (n: number | null, d: number) => (n === null ? "" : n.toFixed(d));
  return ["VSOS1", p.user_id, f(p.lat, 5), f(p.lng, 5), p.battery === null ? "" : String(Math.round(p.battery))].join("|");
}

export function parseRelayPayload(s: string): RelayPayload | null {
  const parts = s.trim().split("|");
  if (parts.length !== 5 || parts[0] !== "VSOS1") return null;
  const n = (v: string, min: number, max: number) => {
    if (v === "") return null;
    const x = Number(v);
    return Number.isFinite(x) && x >= min && x <= max ? x : null;
  };
  return { user_id: parts[1], lat: n(parts[2], -90, 90), lng: n(parts[3], -180, 180), battery: n(parts[4], 0, 100) };
}
