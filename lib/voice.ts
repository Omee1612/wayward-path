"use client";

import { useSyncExternalStore } from "react";
import { matchPlace, type Place } from "./places.ts";
import { nfc } from "./text.ts";
import type { IncidentType } from "./types.ts";
import type { Lang } from "./i18n.tsx";

// ---------- speech output ----------

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
// Chrome loads voices asynchronously; asking once early means a Bangla voice is found by the first announcement.
if (canSpeak()) speechSynthesis.getVoices();

// Mute: remembered per device, shared by every component through useMuted().
const MUTE_KEY = "wp-muted";
let muted = (() => {
  try {
    return typeof window !== "undefined" && localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
})();
const muteListeners = new Set<() => void>();
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {}
  if (m && canSpeak()) speechSynthesis.cancel();
  muteListeners.forEach((f) => f());
}
export function useMuted() {
  return useSyncExternalStore(
    (f) => (muteListeners.add(f), () => void muteListeners.delete(f)),
    () => muted,
    () => false,
  );
}

/** Speak in Bangla when a Bangla voice exists; otherwise use the English text so the user still hears something. */
export function speak(text: { bn: string; en: string }, lang: Lang) {
  if (!canSpeak() || muted) return;
  const voices = speechSynthesis.getVoices();
  const bnVoice = voices.find((v) => v.lang.toLowerCase().startsWith("bn"));
  const useBn = lang === "bn" && !!bnVoice;
  // An English voice can't read Bangla script: drop "onto/near <Bangla name>" rather than mangle it.
  const en = text.en.replace(/\s*\b(onto|on|near)\s+[ঀ-৿][ঀ-৿\s\d,.-]*/g, "").replace(/[ঀ-৿]+/g, "").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim();
  const u = new SpeechSynthesisUtterance(useBn ? text.bn : en);
  u.lang = useBn ? bnVoice!.lang : "en-US";
  if (useBn) u.voice = bnVoice!;
  u.rate = 1;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// ---------- speech input ----------

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

export function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  const C = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition;
  return C ? new C() : null;
}

// ---------- command parsing ----------

export type Command =
  | { kind: "sos" }
  | { kind: "area" }
  | { kind: "filter"; type: IncidentType | "all" }
  | { kind: "route"; place: Place | null }
  | { kind: "safest" }
  | { kind: "fastest" }
  | { kind: "start" }
  | { kind: "stop" }
  | { kind: "unknown" };

/** Route commands travel to the map page as a "vigilance:voice" event; the page sets handled/reply. */
export interface VoiceAction {
  cmd: "safest" | "fastest" | "start" | "stop";
  handled: boolean;
  reply: string;
}

const rx = (s: string) => new RegExp(nfc(s), "i");
const SOS = rx("\\bsos\\b|help me|emergency|এসওএস|বাঁচাও|বাচাও|সাহায্য করুন|বিপদে");
const AREA = rx("(is )?(this|the) (area|place|street) safe|safe (here|area)|এলাকা.*নিরাপদ|নিরাপদ.*এলাকা|এখানে.*নিরাপদ|জায়গা.*নিরাপদ");
const SHOW = rx("\\bshow\\b|\\bfilter\\b|দেখাও|দেখান|দেখতে চাই");
const TYPES: [IncidentType | "all", RegExp][] = [
  ["road_accident", rx("accident|crash|দুর্ঘটনা")],
  ["snatching", rx("snatch|mugg|ছিনতাই")],
  ["robbery", rx("robber|ডাকাতি")],
  ["harassment", rx("harass|হয়রানি|ইভটিজিং")],
  ["assault", rx("assault|murder|attack|stab|খুন|হামলা|ছুরি")],
  ["all", rx("\\ball\\b|everything|সব ")],
];
const ROUTE = rx("route|go to|navigate|take me|directions|way to|যাব|যেতে চাই|যাওয়ার|যাওয়ার|পথ দেখাও|রাস্তা দেখাও");

const STOP = rx("^(please )?(stop|cancel|end|quit)( (the )?(navigation|navigating|trip|guidance))?[.!]?$|^stop navigation|থামো|থামাও|থামুন|বন্ধ করো|বন্ধ করুন|নেভিগেশন বন্ধ");
const START = rx("^(please )?(let'?s )?(start|go|begin)( (the )?(navigation|navigating|trip|guidance))?( now)?[.!]?$|^start navigation|নেভিগেশন শুরু|শুরু করো|শুরু করুন|^শুরু$|^চলো$|^চলুন$");
const SAFEST = rx("safest|safe route|safer route|safe way|সবচেয়ে নিরাপদ|নিরাপদতম|নিরাপদ পথ|নিরাপদ রাস্তা");
const FASTEST = rx("fastest|quickest|shortest|fast route|quick route|সবচেয়ে দ্রুত|দ্রুততম|দ্রুত পথ|দ্রুত রাস্তা|তাড়াতাড়ি|ছোট পথ");

export function parseCommand(heard: string): Command {
  const t = nfc(heard).trim();
  if (SOS.test(t)) return { kind: "sos" };
  if (AREA.test(t)) return { kind: "area" };
  if (SHOW.test(t)) {
    const hit = TYPES.find(([, re]) => re.test(t));
    if (hit) return { kind: "filter", type: hit[0] };
  }
  const place = matchPlace(t);
  // A named place always means "route there" ("safest route to Uttara" included).
  if (place && (ROUTE.test(t) || SAFEST.test(t) || FASTEST.test(t) || place.place.kind === "area")) return { kind: "route", place: place.place };
  if (STOP.test(t)) return { kind: "stop" };
  if (START.test(t)) return { kind: "start" };
  if (SAFEST.test(t)) return { kind: "safest" };
  if (FASTEST.test(t)) return { kind: "fastest" };
  if (ROUTE.test(t)) return { kind: "route", place: place?.place ?? null };
  const typeOnly = TYPES.find(([, re]) => re.test(t));
  if (typeOnly) return { kind: "filter", type: typeOnly[0] };
  return { kind: "unknown" };
}
