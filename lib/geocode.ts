import { matchPlace } from "./places.ts";

export interface GeoHit {
  lat: number;
  lng: number;
  geo_conf: number;
  place_text: string;
}

let lastNominatim = 0;

/** OpenStreetMap Nominatim, max 1 request/second per its usage policy. */
async function nominatim(q: string): Promise<{ lat: number; lng: number } | null> {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=bd&q=${encodeURIComponent(q)}`,
      { headers: { "User-Agent": "vigilance-hackathon/0.1" } },
    );
    if (!res.ok) return null;
    const [hit] = await res.json();
    return hit ? { lat: +hit.lat, lng: +hit.lon } : null;
  } catch {
    return null;
  }
}

/**
 * Resolve a location: known-place table first (fast, reliable for Bangla text),
 * then Nominatim for an AI-extracted place name, then the district.
 */
export async function geocode(placeText: string, district: string, fullText: string, allowNetwork: boolean): Promise<GeoHit | null> {
  const direct = placeText ? matchPlace(placeText) : null;
  if (direct && direct.place.kind === "area") return { lat: direct.place.lat, lng: direct.place.lng, geo_conf: 0.8, place_text: placeText };

  const inText = matchPlace(fullText);
  if (inText && inText.place.kind === "area") return { lat: inText.place.lat, lng: inText.place.lng, geo_conf: 0.75, place_text: placeText || inText.place.name };

  if (allowNetwork && placeText) {
    const hit = await nominatim(`${placeText}${district ? ", " + district : ""}, Bangladesh`);
    if (hit) return { ...hit, geo_conf: 0.6, place_text: placeText };
  }

  const coarse = direct ?? inText ?? (district ? matchPlace(district) : null);
  if (coarse) return { lat: coarse.place.lat, lng: coarse.place.lng, geo_conf: 0.4, place_text: placeText || coarse.place.name };
  return null;
}
