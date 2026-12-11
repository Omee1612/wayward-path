import { insertSos, recentSosFor, updateSos } from "@/lib/db";
import { isUserId, notifyContacts, sosText } from "@/lib/sos";
import { parseRelayPayload } from "@/lib/relay";

/**
 * POST /api/sos/relay { payload, heard_at? } — a nearby phone heard an SOS chirp (no internet on the sender)
 * and forwards it. The payload carries the sender's device id, location and battery.
 */
export async function POST(req: Request) {
  let b: { payload?: string; heard_at?: string };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const p = parseRelayPayload(b.payload ?? "");
  if (!p || !isUserId(p.user_id)) return Response.json({ error: "Not a Wayward Path SOS payload" }, { status: 400 });

  // Several phones may hear the same chirp; the first relay wins for 2 minutes.
  const recent = await recentSosFor(p.user_id, 120000);
  if (recent.length) return Response.json({ id: recent[0].id, duplicate: true });

  const heard = b.heard_at && !Number.isNaN(Date.parse(b.heard_at)) ? new Date(b.heard_at).toISOString() : new Date().toISOString();
  const e = {
    id: crypto.randomUUID(),
    user_id: p.user_id,
    lat: p.lat,
    lng: p.lng,
    accuracy: null,
    battery: p.battery,
    channel: "sound_relay" as const,
    relayed_by: "nearby phone",
    silent: false,
    status: "active" as const,
    notified: 0,
    created_at: heard,
    resolved_at: null,
  };
  await insertSos(e);
  const origin = process.env.APP_URL ?? new URL(req.url).origin;
  const notified = await notifyContacts(e.user_id, sosText(e, origin, ""), e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null);
  await updateSos(e.id, { notified });
  return Response.json({ id: e.id, notified });
}
