import { aiEnabled, jsonCall } from "./ai.ts";
import { classify, guessSeverity, looksAggregate, looksFollowUp } from "./text.ts";
import { matchPlace } from "./places.ts";
import { INCIDENT_TYPES, type Extracted } from "./types.ts";

const ITEM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["index", "is_incident", "type", "severity", "place_text", "district", "occurred_at", "summary_bn", "summary_en"],
  properties: {
    index: { type: "integer" },
    is_incident: { type: "boolean" },
    type: { type: "string", enum: INCIDENT_TYPES },
    severity: { type: "integer" },
    place_text: { type: "string" },
    district: { type: "string" },
    occurred_at: { type: "string" },
    summary_bn: { type: "string" },
    summary_en: { type: "string" },
  },
};

const SYSTEM = `You turn Bangladeshi news items and social posts into structured incident records for a public-safety map.
For each item decide whether it reports ONE specific crime or road accident that happened at an identifiable place in Bangladesh.
Not incidents: statistics/annual reports, opinion pieces, court verdicts about old cases, arrests with no new incident, political news, items outside Bangladesh.
Fields:
- type: snatching (mugging, phone/bag snatching), robbery (dacoity, looting), assault (stabbing, murder, beating), harassment (sexual harassment, eve-teasing, sexual violence), road_accident.
- severity 1-5: 1 minor, 2 snatching/harassment without injury, 3 injury or robbery, 4 accident deaths, 5 murder or multiple deaths.
- place_text: the most specific place named (road, intersection, area), as written. district: the district name in English.
- occurred_at: ISO 8601 with +06:00 if the item gives the date/time of the incident (resolve "last night", "on Tuesday" against the published date); otherwise "".
- summary_bn / summary_en: one neutral sentence each. Never include victims' names.
If is_incident is false, still fill the other fields with your best guess or empty strings.`;

export interface ExtractInput {
  title: string;
  text: string;
  published_at: string;
}

/** Heuristic extraction — used when AI is off or a call fails. */
export function heuristicExtract(item: ExtractInput): Extracted {
  const all = `${item.title}\n${item.text}`;
  const type = classify(all);
  const place = matchPlace(all);
  return {
    is_incident: !!type && !looksAggregate(item.title) && !looksFollowUp(item.title) && !!place,
    type: type ?? "assault",
    severity: type ? guessSeverity(type, all) : 1,
    place_text: place?.place.name ?? "",
    district: "",
    occurred_at: "",
    summary_bn: /[ঀ-৿]/.test(item.title) ? item.title : "",
    summary_en: /[ঀ-৿]/.test(item.title) ? "" : item.title,
  };
}

/** Extract incidents for a batch of items (one AI call per batch of up to 10). */
export async function extractBatch(items: ExtractInput[]): Promise<Extracted[]> {
  if (!aiEnabled() || !items.length) return items.map(heuristicExtract);
  const listing = items
    .map((it, i) => `### Item ${i}\nPublished: ${it.published_at}\nTitle: ${it.title}\n${it.text.slice(0, 1500)}`)
    .join("\n\n");
  try {
    const out = await jsonCall<{ items: (Extracted & { index: number })[] }>({
      system: SYSTEM,
      content: `Extract one record per item, keeping each item's index.\n\n${listing}`,
      schema: { type: "object", additionalProperties: false, required: ["items"], properties: { items: { type: "array", items: ITEM_SCHEMA } } },
      effort: "low",
    });
    if (!out) return items.map(heuristicExtract);
    return items.map((it, i) => {
      const r = out.items.find((x) => x.index === i);
      if (!r) return heuristicExtract(it);
      return { ...r, severity: Math.min(5, Math.max(1, r.severity)) };
    });
  } catch (e) {
    console.error("extractBatch failed, using heuristics:", (e as Error).message);
    return items.map(heuristicExtract);
  }
}
