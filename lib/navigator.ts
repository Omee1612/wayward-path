"use client";

import { haversine, type LngLat } from "./geo.ts";
import type { Lang } from "./i18n.tsx";
import type { Step } from "./route/fetch.ts";
import { TYPE_LABEL, type IncidentType } from "./types.ts";
import { speak } from "./voice.ts";

export interface Hazard {
  id: string;
  type: IncidentType;
  place_text: string;
  lat: number;
  lng: number;
}

type Text = { bn: string; en: string };

const DIR: Record<string, Text> = {
  left: { bn: "বাঁয়ে", en: "left" },
  right: { bn: "ডানে", en: "right" },
  "slight left": { bn: "হালকা বাঁয়ে", en: "slightly left" },
  "slight right": { bn: "হালকা ডানে", en: "slightly right" },
  "sharp left": { bn: "তীক্ষ্ণভাবে বাঁয়ে", en: "sharp left" },
  "sharp right": { bn: "তীক্ষ্ণভাবে ডানে", en: "sharp right" },
  straight: { bn: "সোজা", en: "straight" },
  uturn: { bn: "ইউ-টার্ন নিয়ে", en: "around" },
};

/** Plain-language instruction for one manoeuvre. */
export function instruction(s: Step): Text {
  const d = DIR[s.modifier] ?? DIR.straight;
  const onBn = s.name ? ` ${s.name} ধরে` : "";
  const onEn = s.name ? ` onto ${s.name}` : "";
  switch (s.type) {
    case "depart":
      return { bn: `${s.name ? `${s.name} ধরে ` : ""}যাত্রা শুরু করুন`, en: `Head out${s.name ? ` on ${s.name}` : ""}` };
    case "arrive":
      return { bn: "আপনি গন্তব্যে পৌঁছেছেন", en: "You have arrived" };
    case "roundabout":
    case "rotary":
    case "exit roundabout":
      return { bn: `গোলচত্বর থেকে${onBn} বের হন`, en: `At the roundabout, take the exit${onEn}` };
    case "continue":
    case "new name":
      return { bn: `${s.name ? `${s.name} ধরে ` : ""}সোজা চলুন`, en: `Continue${s.modifier && s.modifier !== "straight" ? ` ${d.en}` : " straight"}${onEn}` };
    case "fork":
      return { bn: `${d.bn} থাকুন${onBn}`, en: `Keep ${d.en}${onEn}` };
    case "end of road":
      return { bn: `রাস্তার শেষে ${d.bn} ঘুরুন${onBn}`, en: `At the end of the road, turn ${d.en}${onEn}` };
    default:
      return s.modifier === "straight" ? { bn: `সোজা চলুন${onBn}`, en: `Go straight${onEn}` } : { bn: `${d.bn} ঘুরুন${onBn}`, en: `Turn ${d.en}${onEn}` };
  }
}

export function hazardWarning(h: Hazard): Text {
  return {
    bn: `সতর্ক থাকুন — সামনে ${h.place_text} এলাকায় ${TYPE_LABEL[h.type].bn}-এর খবর আছে`,
    en: `Caution — ${TYPE_LABEL[h.type].en.toLowerCase()} reported ahead near ${h.place_text}`,
  };
}

export interface NavState {
  current: Text;
  distanceToNext: number | null;
  me: [number, number];
  done: boolean;
}

/**
 * Speaks turns and risk warnings as the position moves along the route.
 * `simulate` walks the route automatically (for demos on a laptop with no GPS).
 */
export function startNavigation(opts: {
  coords: LngLat[];
  steps: Step[];
  hazards: Hazard[];
  lang: Lang;
  mode: "walk" | "motorbike" | "car";
  duration: number;
  distance: number;
  simulate: boolean;
  onUpdate: (s: NavState) => void;
  onError: (kind: "unavailable" | "denied") => void;
}): () => void {
  const { steps, hazards, lang, coords } = opts;
  // Simulation moves ~60 m per tick, so it needs wider radii than real GPS or it would jump past a turn.
  const announceRadius = opts.simulate ? 160 : opts.mode === "walk" ? 60 : 120;
  const arriveRadius = opts.mode === "walk" ? 30 : 60;
  const warnRadius = opts.mode === "walk" ? 160 : 300;
  const spokenSteps = new Set<number>();
  const warned = new Set<string>();

  // Progress is tracked along the route line: each step sits at the coordinate index nearest to it,
  // and the next step is always the first one ahead of where we are (not "the next one we passed within N m of").
  const nearestIdx = (lat: number, lng: number, from = 0, to = coords.length) => {
    let best = from, bestD = Infinity;
    for (let i = from; i < Math.min(to, coords.length); i++) {
      const d = haversine(lat, lng, coords[i][1], coords[i][0]);
      if (d < bestD) [best, bestD] = [i, d];
    }
    return best;
  };
  const stepAt = steps.map((s) => nearestIdx(s.lat, s.lng));
  let progress = 0;

  const km = (opts.distance / 1000).toFixed(1);
  const min = Math.round(opts.duration / 60);
  speak(
    {
      bn: `নেভিগেশন শুরু। ${km} কিলোমিটার, প্রায় ${min} মিনিট।${hazards.length ? ` পথে ${hazards.length}টি ঝুঁকিপূর্ণ জায়গায় সতর্ক করা হবে।` : " এই পথে কোনো রিপোর্ট করা ঘটনা নেই।"}`,
      en: `Starting navigation. ${km} kilometres, about ${min} minutes.${hazards.length ? ` I'll warn you at ${hazards.length} risky spot${hazards.length === 1 ? "" : "s"}.` : " No reported incidents on this route."}`,
    },
    lang,
  );

  let lastSpoken = 0;
  const say = (text: { bn: string; en: string }) => {
    // Space announcements out so a turn doesn't cut off the intro or a warning mid-sentence.
    const wait = Math.max(0, lastSpoken + 2500 - Date.now());
    lastSpoken = Date.now() + wait;
    setTimeout(() => speak(text, lang), wait);
  };

  const update = (lat: number, lng: number) => {
    // GPS can wobble backwards slightly; only search a window ahead of the last known progress.
    progress = Math.max(progress, nearestIdx(lat, lng, Math.max(0, progress - 5), progress + 400));
    const nextIdx = stepAt.findIndex((at, i) => at > progress || (i === steps.length - 1 && !spokenSteps.has(i)));
    const next = nextIdx >= 0 ? steps[nextIdx] : steps[steps.length - 1];
    const dist = next ? haversine(lat, lng, next.lat, next.lng) : null;
    if (next && nextIdx >= 0 && dist !== null && dist <= announceRadius && !spokenSteps.has(nextIdx)) {
      spokenSteps.add(nextIdx);
      say(instruction(next));
    }
    for (const h of hazards) {
      if (!warned.has(h.id) && haversine(lat, lng, h.lat, h.lng) <= warnRadius) {
        warned.add(h.id);
        say(hazardWarning(h));
      }
    }
    const end = coords[coords.length - 1];
    const done = progress >= coords.length - 2 || haversine(lat, lng, end[1], end[0]) <= arriveRadius;
    if (done && !spokenSteps.has(steps.length - 1)) {
      spokenSteps.add(steps.length - 1);
      say({ bn: "আপনি গন্তব্যে পৌঁছেছেন", en: "You have arrived" });
    }
    opts.onUpdate({
      current: done ? { bn: "গন্তব্যে পৌঁছেছেন", en: "You have arrived" } : next ? instruction(next) : { bn: "চলুন", en: "Go" },
      distanceToNext: done || dist === null ? null : Math.round(dist),
      me: [lat, lng],
      done,
    });
    return done;
  };
  lastSpoken = Date.now() + 3500; // the intro above takes a few seconds

  if (opts.simulate) {
    // Walk the polyline at an accelerated pace: ~60 m per tick.
    const pts = opts.coords;
    let i = 0;
    const timer = setInterval(() => {
      i = Math.min(pts.length - 1, i + Math.max(1, Math.round(pts.length / 90)));
      const [lng, lat] = pts[i];
      if (update(lat, lng) || i >= pts.length - 1) {
        update(pts[pts.length - 1][1], pts[pts.length - 1][0]);
        clearInterval(timer);
      }
    }, 900);
    return () => clearInterval(timer);
  }

  if (!("geolocation" in navigator)) {
    opts.onError("unavailable");
    return () => {};
  }
  const watch = navigator.geolocation.watchPosition(
    (p) => update(p.coords.latitude, p.coords.longitude),
    (e) => opts.onError(e.code === e.PERMISSION_DENIED ? "denied" : "unavailable"),
    { enableHighAccuracy: true, maximumAge: 3000 },
  );
  return () => navigator.geolocation.clearWatch(watch);
}
