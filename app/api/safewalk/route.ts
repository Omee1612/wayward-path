import { connection } from "next/server";
import { getSafewalk, insertSafewalk, updateSafewalk } from "@/lib/db";
import { checkSafewalks, isUserId } from "@/lib/sos";

/**
 * Safe-walk timer ("I'll be home by 11:30"). The deadline is checked on the server, so contacts are
 * alerted even if the phone is snatched or switched off.
 *   POST { user_id, action: "start", due_at, label?, lat?, lng? }
 *   POST { user_id, action: "ping" | "checkin", id, lat?, lng? }
 *   GET  — run the overdue check (scheduler, every minute)
 */
export async function POST(req: Request) {
  let b: { user_id?: string; action?: string; id?: string; due_at?: string; label?: string; lat?: number; lng?: number };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isUserId(b.user_id)) return Response.json({ error: "user_id required" }, { status: 400 });
  const loc = typeof b.lat === "number" && typeof b.lng === "number" ? { last_lat: b.lat, last_lng: b.lng, last_seen: new Date().toISOString() } : {};

  if (b.action === "start") {
    const due = Date.parse(b.due_at ?? "");
    if (Number.isNaN(due) || due < Date.now() || due > Date.now() + 12 * 3600000) return Response.json({ error: "due_at must be within the next 12 hours" }, { status: 400 });
    const w = {
      id: crypto.randomUUID(),
      user_id: b.user_id,
      due_at: new Date(due).toISOString(),
      label: (b.label ?? "").slice(0, 60),
      last_lat: null,
      last_lng: null,
      last_seen: null,
      status: "active" as const,
      created_at: new Date().toISOString(),
      ...loc,
    };
    await insertSafewalk(w);
    return Response.json({ id: w.id, due_at: w.due_at });
  }

  const w = b.id ? await getSafewalk(b.id) : null;
  if (!w || w.user_id !== b.user_id) return Response.json({ error: "Not found" }, { status: 404 });
  if (b.action === "checkin") {
    await updateSafewalk(w.id, { status: "checked_in", ...loc });
    return Response.json({ ok: true });
  }
  if (b.action === "ping") {
    await updateSafewalk(w.id, loc);
    return Response.json({ ok: true, status: w.status });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}

export async function GET(req: Request) {
  await connection();
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ alerted: await checkSafewalks() });
}
