import { getIncident, sourcesForIncident } from "@/lib/db";
import { voteCounts } from "@/lib/authenticity";

/** GET /api/incidents/:id — incident with all its sources. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const incident = await getIncident(id);
  if (!incident) return Response.json({ error: "Not found" }, { status: 404 });
  const sources = (await sourcesForIncident(id)).map(({ id, url, kind, outlet, title, published_at, post_score }) => ({ id, url, kind, outlet, title, published_at, post_score }));
  return Response.json({ incident, sources, votes: await voteCounts(id) });
}
