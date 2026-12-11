import { addSosLocation, getSos, sosTrail, updateSos } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/sos/:id — public live-location view. The unguessable id is the access key; the trail is hidden once resolved. */
export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const e = await getSos(id);
  if (!e) return Response.json({ error: "Not found" }, { status: 404 });
  const trail = e.status === "active" ? await sosTrail(id) : [];
  const { user_id, ...pub } = e; // never expose the device id
  void user_id;
  return Response.json({ sos: e.status === "active" ? pub : { id: e.id, status: e.status, created_at: e.created_at, resolved_at: e.resolved_at }, trail });
}

/** POST /api/sos/:id { user_id, action: "location", lat, lng } | { user_id, action: "resolve" } — only the owner's device. */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const e = await getSos(id);
  if (!e) return Response.json({ error: "Not found" }, { status: 404 });
  let b: { user_id?: string; action?: string; lat?: number; lng?: number };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (b.user_id !== e.user_id) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (e.status !== "active") return Response.json({ error: "SOS already resolved" }, { status: 409 });

  if (b.action === "resolve") {
    await updateSos(id, { status: "resolved", resolved_at: new Date().toISOString() });
    return Response.json({ ok: true });
  }
  if (b.action === "location" && typeof b.lat === "number" && typeof b.lng === "number" && Math.abs(b.lat) <= 90 && Math.abs(b.lng) <= 180) {
    const at = new Date().toISOString();
    await addSosLocation({ sos_id: id, lat: b.lat, lng: b.lng, at });
    await updateSos(id, { lat: b.lat, lng: b.lng });
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Unknown action" }, { status: 400 });
}
