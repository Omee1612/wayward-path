import { connection } from "next/server";
import { getIncident, recentSources } from "@/lib/db";

/** GET /api/feed — latest processed sources with the status of the incident each became part of. */
export async function GET() {
  await connection(); // data store reads are synchronous in file mode; never prerender this
  const sources = await recentSources(30);
  const cache = new Map<string, Awaited<ReturnType<typeof getIncident>>>();
  const items = [];
  for (const s of sources) {
    let incident = null;
    if (s.incident_id) {
      if (!cache.has(s.incident_id)) cache.set(s.incident_id, await getIncident(s.incident_id));
      incident = cache.get(s.incident_id) ?? null;
    }
    items.push({
      id: s.id,
      url: s.url,
      kind: s.kind,
      outlet: s.outlet,
      title: s.title,
      published_at: s.published_at,
      created_at: s.created_at,
      outcome: s.outcome,
      post_score: s.post_score,
      incident: incident && { id: incident.id, type: incident.type, status: incident.status, place_text: incident.place_text, lat: incident.lat, lng: incident.lng, source_count: incident.source_count },
    });
  }
  return Response.json({ items });
}
