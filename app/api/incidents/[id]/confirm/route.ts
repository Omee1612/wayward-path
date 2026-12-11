import { addConfirmation, getIncident, listFactchecks, updateIncident } from "@/lib/db";
import { recomputeIncident, voteCounts } from "@/lib/authenticity";
import { isUserId } from "@/lib/sos";

/** POST /api/incidents/:id/confirm { device_id, vote: "saw" | "false" } — one vote per device per incident. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let b: { device_id?: string; vote?: string };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!isUserId(b.device_id) || (b.vote !== "saw" && b.vote !== "false")) return Response.json({ error: "device_id and vote required" }, { status: 400 });
  const incident = await getIncident(id);
  if (!incident) return Response.json({ error: "Not found" }, { status: 404 });

  const added = await addConfirmation({ incident_id: id, device_id: b.device_id, vote: b.vote, created_at: new Date().toISOString() });
  if (added) await updateIncident(id, await recomputeIncident(incident, await listFactchecks(40)));
  return Response.json({ added, votes: await voteCounts(id), incident: await getIncident(id) });
}
