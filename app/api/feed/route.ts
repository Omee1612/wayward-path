import { connection } from "next/server";
import { getIncidents, recentSources } from "@/lib/db";

/** GET /api/feed — latest processed sources with the status of the incident each became part of. */
export async function GET() {
  await connection(); // data store reads are synchronous in file mode; never prerender this
  const sources = await recentSources(30);
  const ids = [...new Set(sources.map((s) => s.incident_id).filter((x): x is string => !!x))];
  const byId = new Map((await getIncidents(ids)).map((i) => [i.id, i]));
  const items = [];
  for (const s of sources) {
    const incident = s.incident_id ? (byId.get(s.incident_id) ?? null) : null;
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
