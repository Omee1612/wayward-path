import placesJson from "../data/places.json" with { type: "json" };

export interface Place {
  name: string;
  aliases: string[];
  kind: "district" | "area";
  lat: number;
  lng: number;
}

export const PLACES = placesJson as Place[];

const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[-–—_,]+/g, " ").replace(/\s+/g, " ").trim();

const INDEX = PLACES.flatMap((p) => p.aliases.map((a) => ({ alias: norm(a), place: p }))).filter((x) => x.alias.length > 1);

export interface PlaceMatch {
  place: Place;
  geo_conf: number;
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

function firstIndex(t: string, alias: string): number {
  // Latin aliases need word boundaries ("Feni" must not match "Fenix"); Bangla suffixes like "মিরপুরে" are fine.
  const latin = /^[a-z0-9 ']+$/.test(alias);
  for (let from = 0; ; ) {
    const at = t.indexOf(alias, from);
    if (at < 0) return -1;
    if (!latin || (!isWordChar(t[at - 1]) && !isWordChar(t[at + alias.length]))) return at;
    from = at + 1;
  }
}

/**
 * Most specific known place in the text: any Dhaka area beats any district
 * (longest alias wins, so "মিরপুর ১০" beats "মিরপুর"); among districts the earliest mention wins,
 * since Bangla reports open with the place ("ফেনীতে…") and mention highways like "ঢাকা-চট্টগ্রাম" later.
 */
export function matchPlace(text: string): PlaceMatch | null {
  const t = norm(text);
  let area: { place: Place; len: number; at: number } | null = null;
  let district: { place: Place; at: number } | null = null;
  for (const { alias, place } of INDEX) {
    const at = firstIndex(t, alias);
    if (at < 0) continue;
    if (place.kind === "area") {
      if (!area || alias.length > area.len || (alias.length === area.len && at < area.at)) area = { place, len: alias.length, at };
    } else if (!district || at < district.at) district = { place, at };
  }
  if (area) return { place: area.place, geo_conf: 0.8 };
  if (district) return { place: district.place, geo_conf: 0.4 };
  return null;
}

export function findPlaceByName(name: string): Place | undefined {
  const n = norm(name);
  return PLACES.find((p) => p.aliases.some((a) => norm(a) === n));
}

/** Display name in the UI language: known places get their Bangla spelling in Bangla mode. */
export function placeLabel(name: string, lang: "bn" | "en"): string {
  if (lang !== "bn" || !name) return name;
  return findPlaceByName(name)?.aliases.find((a) => /[ঀ-৿]/.test(a)) ?? name;
}
