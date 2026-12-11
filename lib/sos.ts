import { createHash } from "node:crypto";
import { contactLinks, overdueSafewalks, updateSafewalk, upsertContactLink } from "./db.ts";
import type { ContactLink, Safewalk, SosEvent } from "./types.ts";

/**
 * Telegram is the online alert channel: free, works on cheap phones, and a contact links themselves
 * by pressing Start on the bot (t.me/<bot>?start=<link_code>). No phone numbers are stored on the server.
 */

const TOKEN = () => process.env.TELEGRAM_BOT_TOKEN;
export const telegramEnabled = () => !!TOKEN();
export const BOT_USERNAME = () => process.env.NEXT_PUBLIC_TELEGRAM_BOT ?? "";

/** Public code shared with contacts; the device id itself stays secret on the phone. */
export const linkCode = (userId: string) => createHash("sha256").update(`vigilance:${userId}`).digest("hex").slice(0, 16);

export const isUserId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);

async function tg(method: string, body: object) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return (await res.json()) as { ok: boolean; result?: unknown; description?: string };
}

/**
 * Pick up new "/start <link_code>" messages. Uses getUpdates, which works locally and on Vercel
 * as long as no webhook is set on the bot. Idempotent, so re-reading old updates is harmless.
 */
let lastUpdate = 0;
export async function syncTelegramLinks() {
  if (!telegramEnabled()) return;
  const r = await tg("getUpdates", { offset: lastUpdate + 1, timeout: 0, allowed_updates: ["message"] });
  for (const u of (r.result ?? []) as { update_id: number; message?: { text?: string; chat: { id: number }; from?: { first_name?: string } } }[]) {
    lastUpdate = Math.max(lastUpdate, u.update_id);
    const m = u.message?.text?.match(/^\/start\s+([0-9a-f]{16})$/);
    if (!m || !u.message) continue;
    await upsertContactLink({ link_code: m[1], telegram_chat_id: String(u.message.chat.id), name: u.message.from?.first_name ?? "Contact" });
    await tg("sendMessage", {
      chat_id: u.message.chat.id,
      text: "✅ আপনি এখন একজন বিশ্বস্ত যোগাযোগ। বিপদে পড়লে এখানে এসওএস বার্তা ও লাইভ লোকেশন আসবে।\nYou're now a trusted contact. SOS alerts and live location will arrive here.",
    });
  }
}

export async function linkedContacts(userId: string): Promise<ContactLink[]> {
  await syncTelegramLinks().catch(() => {});
  return contactLinks(linkCode(userId));
}

const mapLink = (lat: number, lng: number) => `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
const bdTime = (iso: string) => new Date(Date.parse(iso) + 6 * 3600000).toISOString().slice(11, 16);

export function sosText(e: SosEvent, origin: string, name: string): string {
  const lines = [
    `🆘 SOS — ${name || "Your contact"} বিপদে আছেন / needs help`,
    e.lat !== null && e.lng !== null ? `📍 ${mapLink(e.lat, e.lng)}${e.accuracy ? ` (±${Math.round(e.accuracy)} m)` : ""}` : "📍 অবস্থান পাওয়া যায়নি / location unavailable",
    `🔴 লাইভ লোকেশন / Live location: ${origin}/sos/${e.id}`,
    `🕒 ${bdTime(e.created_at)}${e.battery !== null ? ` · 🔋 ${e.battery}%` : ""}`,
  ];
  if (e.channel === "sound_relay") lines.push("📢 কাছের একটি ফোন সাউন্ড রিলের মাধ্যমে পাঠিয়েছে / Relayed by a nearby phone over sound");
  lines.push("জরুরি হলে ৯৯৯-এ কল করুন / Call 999 if urgent");
  return lines.join("\n");
}

/** Send to every linked contact. Returns how many were reached. */
export async function notifyContacts(userId: string, text: string, loc?: { lat: number; lng: number } | null): Promise<number> {
  if (!telegramEnabled()) return 0;
  const contacts = await linkedContacts(userId);
  let sent = 0;
  for (const c of contacts) {
    const r = await tg("sendMessage", { chat_id: c.telegram_chat_id, text, disable_web_page_preview: true }).catch(() => ({ ok: false }));
    if (r.ok) sent++;
    if (r.ok && loc) await tg("sendLocation", { chat_id: c.telegram_chat_id, latitude: loc.lat, longitude: loc.lng }).catch(() => {});
  }
  return sent;
}

/** Alert contacts for safe-walks that passed their due time without a check-in. */
export async function checkSafewalks(): Promise<number> {
  const overdue = await overdueSafewalks();
  for (const w of overdue) {
    await updateSafewalk(w.id, { status: "alerted" });
    await notifyContacts(w.user_id, safewalkText(w), w.last_lat !== null && w.last_lng !== null ? { lat: w.last_lat, lng: w.last_lng } : null);
  }
  return overdue.length;
}

function safewalkText(w: Safewalk): string {
  return [
    `⏰ ${w.label || "Safe-walk"}: ${bdTime(w.due_at)}-এর মধ্যে নিরাপদে পৌঁছানোর কথা ছিল, কিন্তু চেক-ইন করেননি।`,
    `Didn't check in by ${bdTime(w.due_at)}.`,
    w.last_lat !== null && w.last_lng !== null ? `📍 শেষ অবস্থান / Last seen: ${mapLink(w.last_lat, w.last_lng)}${w.last_seen ? ` at ${bdTime(w.last_seen)}` : ""}` : "📍 শেষ অবস্থান জানা নেই / Last location unknown",
    "ফোন করে দেখুন, প্রয়োজনে ৯৯৯-এ কল করুন / Try calling them; call 999 if needed",
  ].join("\n");
}
