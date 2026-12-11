"use client";

/**
 * Per-device state kept in localStorage: a random device id, trusted contacts (phone numbers never leave
 * the phone — they're only used for the SMS fallback), last GPS fix, and the offline SOS queue.
 * Every access is wrapped: storage can be blocked, and SOS must still work without it.
 */

const get = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const set = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

let memId: string | null = null;
export function deviceId(): string {
  const saved = get<string | null>("vig-device", null);
  if (saved) return saved;
  memId ??= crypto.randomUUID();
  set("vig-device", memId);
  return memId;
}

export interface Contact {
  name: string;
  phone: string;
}
export const getContacts = () => get<Contact[]>("vig-contacts", []);
export const saveContacts = (c: Contact[]) => set("vig-contacts", c);
export const getMyName = () => get<string>("vig-name", "");
export const saveMyName = (n: string) => set("vig-name", n);

export interface Fix {
  lat: number;
  lng: number;
  accuracy: number;
  at: string;
}
export const lastFix = () => get<Fix | null>("vig-last-fix", null);

/** Current position (GPS works offline); falls back to the last known fix. */
export function getPosition(timeoutMs = 8000): Promise<Fix | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(lastFix());
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: new Date().toISOString() };
        set("vig-last-fix", fix);
        resolve(fix);
      },
      () => resolve(lastFix()),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export async function batteryLevel(): Promise<number | null> {
  try {
    const b = await (navigator as Navigator & { getBattery?: () => Promise<{ level: number }> }).getBattery?.();
    return b ? Math.round(b.level * 100) : null;
  } catch {
    return null;
  }
}

// ---------- offline queue ----------

export type QueuedItem =
  | { kind: "sos"; body: Record<string, unknown> }
  | { kind: "relay"; body: { payload: string; heard_at: string } };

export const getQueue = () => get<QueuedItem[]>("vig-queue", []);
export const enqueue = (item: QueuedItem) => set("vig-queue", [...getQueue(), item]);

/** Send everything queued while offline. Returns how many went out. */
// One flush at a time: "online" events and mounts can fire together, and two flushes would send the same SOS twice.
let flushing: Promise<number> | null = null;
export function flushQueue(): Promise<number> {
  flushing ??= sendQueued().finally(() => (flushing = null));
  return flushing;
}

async function sendQueued(): Promise<number> {
  const q = getQueue();
  if (!q.length || !navigator.onLine) return 0;
  const left: QueuedItem[] = [];
  let sent = 0;
  for (const item of q) {
    try {
      const res = await fetch(item.kind === "sos" ? "/api/sos" : "/api/sos/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.kind === "sos" ? { ...item.body, channel: "queued" } : item.body),
      });
      if (res.ok || res.status === 400) sent++; // 400 = malformed, retrying won't help
      else left.push(item);
    } catch {
      left.push(item);
    }
  }
  set("vig-queue", left);
  return sent;
}

export function sosMessage(name: string, fix: Fix | null, battery: number | null): string {
  const t = new Date(Date.now() + 6 * 3600000).toISOString().slice(11, 16);
  return [
    `SOS! ${name ? name + " — " : ""}আমি বিপদে আছি / I need help.`,
    fix ? `Location: https://maps.google.com/?q=${fix.lat.toFixed(5)},${fix.lng.toFixed(5)} (±${Math.round(fix.accuracy)}m)` : "Location unavailable",
    `Time ${t}${battery !== null ? ` · Battery ${battery}%` : ""}`,
  ].join("\n");
}

export const smsLink = (contacts: Contact[], body: string) =>
  `sms:${contacts.map((c) => c.phone.replace(/[^\d+]/g, "")).join(",")}?body=${encodeURIComponent(body)}`;
