// One-off: geocode the place list below with OpenStreetMap Nominatim (1 req/s, per its usage policy)
// and write data/places.json. Run: node scripts/build-places.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { DISTRICTS, DHAKA_AREAS } from "./place-list.mjs";

/** Hand-checked coordinates win over Nominatim (it returns wrong hits for some Dhaka names). */
export function applyOverrides(out, lists) {
  const fix = JSON.parse(readFileSync(new URL("../data/place-overrides.json", import.meta.url), "utf8"));
  for (const [name, coords] of Object.entries(fix)) {
    if (name.startsWith("_")) continue;
    const [lat, lng] = coords;
    const hit = out.find((p) => p.name === name);
    if (hit) Object.assign(hit, { lat, lng });
    else {
      const [, ...aliases] = lists.find(([n]) => n === name) ?? [name];
      out.push({ name, aliases: [name, ...aliases], kind: "area", lat, lng });
    }
  }
}

// --patch: re-apply overrides to the existing places.json without geocoding again.
if (process.argv.includes("--patch")) {
  const file = new URL("../data/places.json", import.meta.url);
  const out = JSON.parse(readFileSync(file, "utf8"));
  applyOverrides(out, [...DISTRICTS, ...DHAKA_AREAS]);
  writeFileSync(file, JSON.stringify(out, null, 1));
  console.log(`patched; ${out.length} places`);
  process.exit(0);
}

const UA = "vigilance-hackathon-dev/0.1";

const DHAKA_BOX = { s: 23.55, n: 24.05, w: 90.15, e: 90.6 };
const BD_BOX = { s: 20.5, n: 26.7, w: 88.0, e: 92.7 };
const inBox = (b, lat, lng) => lat >= b.s && lat <= b.n && lng >= b.w && lng <= b.e;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=bd&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const [hit] = await res.json();
  return hit ? { lat: +(+hit.lat).toFixed(5), lng: +(+hit.lon).toFixed(5) } : null;
}

const out = [];
const failed = [];
for (const [kind, list, box, suffix] of [
  ["district", DISTRICTS, BD_BOX, " District, Bangladesh"],
  ["area", DHAKA_AREAS, DHAKA_BOX, ", Dhaka, Bangladesh"],
]) {
  for (const [name, ...aliases] of list) {
    let hit = await geocode(name + suffix);
    await sleep(1100);
    if (!hit || !inBox(box, hit.lat, hit.lng)) {
      hit = await geocode(name + ", Bangladesh");
      await sleep(1100);
    }
    if (hit && inBox(box, hit.lat, hit.lng)) {
      out.push({ name, aliases: [name, ...aliases], kind, ...hit });
      process.stdout.write(".");
    } else {
      failed.push(name);
      process.stdout.write("x");
    }
  }
}
applyOverrides(out, [...DISTRICTS, ...DHAKA_AREAS]);
writeFileSync(new URL("../data/places.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(`\nwrote ${out.length} places; failed: ${failed.join(", ") || "none"}`);
