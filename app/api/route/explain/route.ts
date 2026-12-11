import { explainRoute, type ExplainItem } from "@/lib/explain";
import { INCIDENT_TYPES, type Mode } from "@/lib/types";

const clean = (xs: unknown): ExplainItem[] =>
  (Array.isArray(xs) ? xs : [])
    .slice(0, 12)
    .filter((x): x is ExplainItem => !!x && INCIDENT_TYPES.includes((x as ExplainItem).type))
    .map((x) => ({ type: x.type, place_text: String(x.place_text ?? "").slice(0, 60), hour: typeof x.hour === "number" ? x.hour : null, status: x.status }));

/** POST /api/route/explain { hour, mode, best: ExplainItem[], avoided: ExplainItem[] } → { bn, en } */
export async function POST(req: Request) {
  let b: { hour?: number; mode?: Mode; best?: unknown; avoided?: unknown };
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const hour = typeof b.hour === "number" && b.hour >= 0 && b.hour < 24 ? Math.floor(b.hour) : 12;
  const mode: Mode = b.mode === "car" || b.mode === "motorbike" ? b.mode : "walk";
  return Response.json(await explainRoute(clean(b.best), clean(b.avoided), hour, mode));
}
