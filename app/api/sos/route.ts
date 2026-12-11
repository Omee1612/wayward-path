import { insertSos, recentSosFor, updateSos } from "@/lib/db";
import { isUserId, notifyContacts, sosText, telegramEnabled } from "@/lib/sos";
import type { SosEvent } from "@/lib/types";

const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);

/**
 * POST /api/sos { user_id, name?, lat?, lng?, accuracy?, battery?, silent?, channel?, created_at? }
 * Creates an SOS and alerts linked Telegram contacts with a live-location link.
 * channel "queued" = sent late by the offline queue (created_at is when the button was pressed).
 */
export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isUserId(b.user_id)) return Response.json({ error: "user_id required" }, { status: 400 });

  // One SOS per device per 30 s: a nervous double press shouldn't flood contacts.
  const recent = await recentSosFor(b.user_id, 30000);
  if (recent.length) return Response.json({ id: recent[0].id, notified: recent[0].notified, duplicate: true });

  const pressed = typeof b.created_at === "string" && !Number.isNaN(Date.parse(b.created_at)) ? new Date(b.created_at).toISOString() : new Date().toISOString();
  const e: SosEvent = {
    id: crypto.randomUUID(),
    user_id: b.user_id,
    lat: num(b.lat, -90, 90),
    lng: num(b.lng, -180, 180),
    accuracy: num(b.accuracy, 0, 100000),
    battery: num(b.battery, 0, 100) === null ? null : Math.round(b.battery as number), // column is int; never fail an SOS on 80.5
    channel: b.channel === "queued" || b.channel === "sms" ? b.channel : "online",
    relayed_by: null,
    silent: b.silent === true,
    status: "active",
    notified: 0,
    created_at: pressed,
    resolved_at: null,
  };
  await insertSos(e);
  const name = typeof b.name === "string" ? b.name.slice(0, 40) : "";
  const origin = process.env.APP_URL ?? new URL(req.url).origin;
  e.notified = await notifyContacts(e.user_id, sosText(e, origin, name), e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null);
  await updateSos(e.id, { notified: e.notified });
  return Response.json({ id: e.id, notified: e.notified, telegram: telegramEnabled() });
}
