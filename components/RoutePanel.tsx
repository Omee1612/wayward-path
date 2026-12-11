"use client";

import { Bike, Car, Check, Compass, Footprints, Navigation, Play, Route as RouteIcon, Search, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { hourLabel, num, useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { compareRoutes, finalRisk, vigilanceScore, type ScoredRoute } from "@/lib/route/score";
import type { LngLat } from "@/lib/geo";
import type { Step } from "@/lib/route/fetch";
import { TYPE_LABEL, type Mode } from "@/lib/types";
import { canSpeak, setMuted, useMuted } from "@/lib/voice";
import { PlaceInput, PlacesDatalist } from "./PlaceInput";
import { COLOR, EmptyState, Sparkline, TypeIcon } from "./ui";

export interface ApiRoute extends ScoredRoute {
  idx: number;
  coords: LngLat[];
  duration: number;
  distance: number;
  steps?: Step[];
}

/** Shortest travel time; on a tie the safer one (ranked comes safest-first). */
export const pickFastest = <R extends { duration: number }>(ranked: R[]): R | undefined =>
  ranked.reduce<R | undefined>((f, r) => (!f || r.duration < f.duration ? r : f), undefined);

export function rankRoutes(routes: ApiRoute[], hour: number) {
  if (!routes.length) return [];
  const fastest = Math.min(...routes.map((r) => r.duration));
  return routes
    .map((r) => {
      const f = finalRisk(r, hour, fastest);
      return { ...r, final: f, score: vigilanceScore(f) };
    })
    .sort((a, b) => a.final - b.final);
}

interface Props {
  pointA: [number, number] | null;
  pointB: [number, number] | null;
  setPointA: (p: [number, number] | null) => void;
  setPointB: (p: [number, number] | null) => void;
  picking: "A" | "B" | null;
  setPicking: (p: "A" | "B" | null) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  hour: number;
  setHour: (h: number) => void;
  routes: ApiRoute[];
  busy: boolean;
  error: string;
  onFind: () => void;
  selected: number | null;
  setSelected: (i: number | null) => void;
  navigating: boolean;
  onStartNav: (simulate: boolean) => void;
  onStopNav: () => void;
}

const MODES: { m: Mode; Icon: typeof Footprints }[] = [
  { m: "walk", Icon: Footprints },
  { m: "motorbike", Icon: Bike },
  { m: "car", Icon: Car },
];

export function RoutePanel(p: Props) {
  const { t, lang } = useI18n();
  const ranked = useMemo(() => rankRoutes(p.routes, p.hour), [p.routes, p.hour]);
  const best = ranked[0];
  const fastest = useMemo(() => pickFastest(ranked), [ranked]);
  const muted = useMuted();
  const n = (x: number) => num(x, lang);
  const mins = (r: { duration: number }) => Math.round(r.duration / 60);
  const kms = (r: { distance: number }) => Math.round(r.distance / 100) / 10;
  const nearText = (c: number) => (lang === "bn" ? `${n(c)}${t("incidentsNear")}` : `${c} ${c === 1 ? t("incidentNear") : t("incidentsNear")}`);

  // Headline from real numbers only; "fewer incidents" appears only when the safest route really has fewer.
  const cmp = best && fastest ? compareRoutes(best, fastest) : null;
  const headline = !cmp || !best || !fastest
    ? ""
    : cmp.same
      ? t("sameRoute")
      : [
          cmp.minutesLonger > 0 ? (lang === "bn" ? `${n(cmp.minutesLonger)} মিনিট বেশি` : `${cmp.minutesLonger} min longer`) : lang === "bn" ? "প্রায় একই সময়" : "About the same time",
          cmp.fewerIncidents > 0
            ? lang === "bn" ? `${n(cmp.fewerIncidents)}টি কম রিপোর্ট করা ঘটনা` : `${cmp.fewerIncidents} fewer reported incident${cmp.fewerIncidents === 1 ? "" : "s"}`
            : cmp.scoreGain > 0
              ? lang === "bn" ? `এই সময়ে ঝুঁকি কম (স্কোর ${n(best.score)} বনাম ${n(fastest.score)})` : `lower risk at this hour (score ${best.score} vs ${fastest.score})`
              : lang === "bn" ? "ঝুঁকি প্রায় একই" : "similar risk",
        ].join(", ");

  const compareCol = (r: NonNullable<typeof best>, role: "safest" | "fastest" | "both") => {
    const on = p.selected === r.idx;
    return (
      <button key={role} onClick={() => p.setSelected(r.idx)} aria-pressed={on} className={`min-w-0 rounded-xl border p-3 text-left transition-colors ${on ? "border-olive-dark bg-olive-tint ring-2 ring-olive-dark" : "border-stone bg-card hover:bg-sage-tint"}`}>
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          {role === "fastest" ? (
            <span className="h-1.5 w-7 shrink-0 bg-[repeating-linear-gradient(90deg,var(--dusty)_0_9px,transparent_9px_14px)]" aria-hidden />
          ) : (
            <span className="relative h-3 w-7 shrink-0 rounded-full bg-dusty" aria-hidden><span className="absolute inset-x-0.5 inset-y-[3px] rounded-full bg-olive-dark" /></span>
          )}
          {role === "both" ? `${t("safest")} · ${t("fastest")}` : t(role)}
        </span>
        <span className="mt-2 block text-xl font-bold text-ink">{n(mins(r))} {t("minutes")}</span>
        <span className="block text-base text-muted">{n(kms(r))} {t("km")}</span>
        <span className="mt-2 block text-base"><b className="text-olive-dark">{n(r.score)}</b> <span className="text-muted">{t("vigilanceScore")}</span></span>
        <span className="block text-base text-muted">{nearText(r.nearCount)}</span>
        {on && <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-olive-dark"><Check className="h-4 w-4" aria-hidden /> {t("selectedRoute")}</span>}
      </button>
    );
  };

  const avoided = useMemo(() => {
    if (!best) return [];
    const seen = new Set(best.contributors.map((b) => b.id));
    return ranked.slice(1).flatMap((r) => r.contributors).filter((c) => !seen.has(c.id) && seen.add(c.id));
  }, [ranked, best]);

  // Plain-language explanation of the pick (Claude when configured, template otherwise), refreshed once the slider settles.
  const [explain, setExplain] = useState<{ key: string; text: { bn: string; en: string } } | null>(null);
  const strip = (cs: { type: string; place_text: string; hour: number | null; status: string }[]) => cs.map(({ type, place_text, hour, status }) => ({ type, place_text, hour, status }));
  const explainKey = best ? JSON.stringify([ranked.map((r) => r.idx), p.hour, p.mode, best.contributors.map((c) => c.id), avoided.map((c) => c.id)]) : "";
  useEffect(() => {
    if (!explainKey || !best) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/route/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hour: p.hour, mode: p.mode, best: strip(best.contributors), avoided: strip(avoided) }),
        signal: ctrl.signal,
      })
        .then((r) => r.json())
        .then((text) => text?.bn && setExplain({ key: explainKey, text }))
        .catch(() => {});
    }, 700);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- explainKey captures everything the request depends on
  }, [explainKey]);

  return (
    <div className="h-full space-y-4 overflow-y-auto p-4">
      <PlacesDatalist />
      <PlaceInput label={t("from")} value={p.pointA} onChange={p.setPointA} onPick={() => p.setPicking(p.picking === "A" ? null : "A")} picking={p.picking === "A"} />
      <PlaceInput label={t("to")} value={p.pointB} onChange={p.setPointB} onPick={() => p.setPicking(p.picking === "B" ? null : "B")} picking={p.picking === "B"} />

      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t("travelMode")}>
        {MODES.map(({ m, Icon }) => (
          <button key={m} role="radio" aria-checked={p.mode === m} onClick={() => p.setMode(m)} className={`btn min-w-0 px-1.5 text-sm ${p.mode === m ? "btn-signal" : "btn-paper"}`}>
            <Icon className="h-4 w-4 shrink-0" /> <span className="truncate">{t(m)}</span>
          </button>
        ))}
      </div>

      <button onClick={p.onFind} disabled={!p.pointA || !p.pointB || p.busy} className="btn btn-sign w-full text-base">
        {p.busy ? <><span className="spinner" /> {t("searching")}</> : <><Search className="h-5 w-5" /> {t("findRoute")}</>}
      </button>
      {!p.pointA || !p.pointB ? <p className="text-sm text-muted">{t("routeHint")}</p> : null}
      {p.error && <p className="rounded-xl border border-danger bg-danger-tint p-2.5 text-sm font-semibold text-danger-dark" role="alert">{p.error}</p>}

      <div className="panel-soft p-3">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-semibold text-muted">{t("departure")}</span>
          <span className="rounded-lg bg-olive-dark px-2 py-0.5 font-bold text-white">{hourLabel(p.hour, lang)}</span>
        </div>
        <input type="range" min={0} max={23} value={p.hour} onChange={(e) => p.setHour(Number(e.target.value))} className="h-11 w-full accent-[var(--olive-dark)]" aria-label={t("departure")} />
      </div>

      {!ranked.length && !p.busy && (
        <EmptyState icon={<RouteIcon className="h-5 w-5" />} title={t("noRouteYet")} body={t("noRouteYetBody")} />
      )}

      {ranked.length > 0 && best && fastest && (
        <section className="panel p-4" aria-labelledby="compare-title">
          <h3 id="compare-title" className="text-sm font-semibold text-muted">{t("compareTitle")}</h3>
          <p className="mt-1 text-lg font-bold leading-snug text-ink" aria-live="polite">{headline}</p>
          <div className={`mt-3 grid gap-2 ${cmp?.same ? "grid-cols-1" : "grid-cols-2"}`}>
            {cmp?.same ? compareCol(best, "both") : [compareCol(best, "safest"), compareCol(fastest, "fastest")]}
          </div>
        </section>
      )}

      {ranked.length > 0 && (
        <div className="space-y-2.5">
          {ranked.map((r, rank) => (
            <button
              key={r.idx}
              onClick={() => p.setSelected(r.idx)}
              aria-pressed={p.selected === r.idx}
              className={`w-full rounded-xl border p-3 text-left transition-colors ${p.selected === r.idx ? "border-olive-dark bg-olive-tint ring-2 ring-olive-dark" : "border-stone bg-card hover:bg-sage-tint"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-bold">
                  {rank === 0 && <span className="mr-1.5 inline-block rounded-full bg-olive-dark px-2 py-0.5 text-sm font-semibold text-white">{t("safest")}</span>}
                  {r.idx === fastest?.idx && <span className="mr-1.5 inline-block rounded-full border border-dusty bg-dusty-tint px-2 py-0.5 text-sm font-semibold text-ink">{t("fastest")}</span>}
                  {num(Math.round(r.duration / 60), lang)} {t("minutes")} · {num(Math.round(r.distance / 100) / 10, lang)} {t("km")}
                </span>
                <span className="text-right leading-none">
                  <span className="sign-head block text-3xl">{num(r.score, lang)}</span>
                  <span className="text-sm font-semibold text-muted">{t("vigilanceScore")}</span>
                </span>
              </div>
              <div className="mt-2">
                <span className="text-sm font-semibold text-muted">{t("risk24")}</span>
                <Sparkline values={r.riskByHour} hour={p.hour} color={rank === 0 ? COLOR.sign : COLOR.grey} />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-sm text-muted">
                {r.contributors.length ? (
                  r.contributors.slice(0, 3).map((c) => (
                    <span key={c.id} className="inline-flex items-center gap-1 rounded-lg bg-sage-tint px-1.5 py-0.5">
                      <TypeIcon type={c.type} className="h-3.5 w-3.5" /> {TYPE_LABEL[c.type][lang]} · {placeLabel(c.place_text, lang)}
                    </span>
                  ))
                ) : (
                  <span>{t("noIncidentsOnRoute")}</span>
                )}
              </div>
            </button>
          ))}

          <p className="flex gap-2 rounded-xl border border-olive-dark bg-olive-tint p-3 text-sm font-medium leading-snug text-ink" aria-live="polite">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-olive-dark" />
            {explain && explain.key === explainKey ? explain.text[lang] : <span className="text-muted"><span className="spinner" /> {t("explaining")}</span>}
          </p>

          {/* Spoken turn-by-turn navigation on the selected route */}
          {p.navigating ? (
            <button onClick={p.onStopNav} className="btn btn-paper w-full"><Square className="h-4 w-4" /> {t("navStop")}</button>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button onClick={() => p.onStartNav(false)} className="btn btn-sign"><Navigation className="h-4 w-4" /> {t("navStart")}</button>
              <button onClick={() => p.onStartNav(true)} className="btn btn-paper" title={t("navPreviewHint")}><Play className="h-4 w-4" /> {t("navPreview")}</button>
            </div>
          )}
          {canSpeak() ? (
            <button onClick={() => setMuted(!muted)} aria-pressed={muted} className="btn btn-paper w-full">
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />} {muted ? t("unmuteVoice") : t("muteVoice")}
            </button>
          ) : (
            <p className="text-sm text-muted">{t("noSpeech")}</p>
          )}
        </div>
      )}
    </div>
  );
}
