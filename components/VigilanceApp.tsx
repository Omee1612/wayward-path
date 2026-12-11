"use client";

import { Flame, LocateFixed, Navigation, Square, Volume2, VolumeX, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getPosition } from "@/lib/device";
import { num, useI18n } from "@/lib/i18n";
import { distanceToLine } from "@/lib/geo";
import { startNavigation, type NavState } from "@/lib/navigator";
import { NEAR_METRES } from "@/lib/route/score";
import { canSpeak, setMuted, speak, useMuted, type VoiceAction } from "@/lib/voice";
import { INCIDENT_TYPES, TYPE_LABEL, type IncidentType, type Mode, type Status } from "@/lib/types";
import { useIncidents } from "@/lib/useIncidents";
import { AreaCard } from "./AreaCard";
import { FeedPanel } from "./FeedPanel";
import { IncidentDrawer } from "./IncidentDrawer";
import { MapLegend } from "./MapLegend";
import type { MapRoute } from "./MapView";
import { pickFastest, RoutePanel, rankRoutes, type ApiRoute } from "./RoutePanel";
import { EmptyState, toast, TypeIcon } from "./ui";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-[var(--map-bg)] text-muted">
      <span className="flex items-center gap-2 font-semibold"><span className="spinner" /> …</span>
    </div>
  ),
});

type Tab = "feed" | "route" | "filters";
type Period = 24 | 168 | 720;
const STATUSES: Status[] = ["verified", "likely", "unverified", "debunked"];
const bdHourNow = () => new Date(Date.now() + 6 * 3600000).getUTCHours();
const parsePoint = (s: string | null): [number, number] | null => {
  const [a, b] = (s ?? "").split(",").map(Number);
  return Number.isFinite(a) && Number.isFinite(b) && s ? [a, b] : null;
};

export default function VigilanceApp() {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<Tab>("feed");
  // Load 30 days once; the period filter then works instantly on the client.
  const { incidents, fresh, setFresh, loading, error: loadError, reload } = useIncidents(720);

  // filters
  const [types, setTypes] = useState<IncidentType[]>(INCIDENT_TYPES);
  const [period, setPeriod] = useState<Period>(720);
  const [statuses, setStatuses] = useState<Status[]>(["verified", "likely", "unverified"]);
  const [tod, setTod] = useState<"any" | "day" | "night">("any");
  const [heat, setHeat] = useState(true);

  // selection / route — ?incident=<id> deep-links from the "Is this real?" page
  const searchParams = useSearchParams();
  const [selectedIncident, setSelectedIncident] = useState<string | null>(() => searchParams.get("incident"));
  const [flySeq, setFlySeq] = useState(0);
  const [pointA, setPointA] = useState<[number, number] | null>(null);
  const [pointB, setPointB] = useState<[number, number] | null>(null);
  const [picking, setPicking] = useState<"A" | "B" | null>(null);
  const [mode, setMode] = useState<Mode>("walk");
  const [hour, setHour] = useState(bdHourNow);
  const [routes, setRoutes] = useState<ApiRoute[]>([]);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [selectedRoute, setSelectedRoute] = useState<number | null>(null);
  const [areaAt, setAreaAt] = useState<{ lat: number; lng: number; speak?: boolean } | null>(null);
  const [nav, setNav] = useState<NavState | null>(null);
  const [navActive, setNavActive] = useState(false);
  const muted = useMuted();
  const stopNav = useRef<(() => void) | null>(null);

  // Cache Components keeps this page alive in a hidden <Activity> when you navigate away, and react-leaflet
  // destroys its map in the effect cleanup. Bump a key on hide so returning mounts a fresh map instead of
  // re-attaching layers to the destroyed one ("Cannot read properties of undefined (reading appendChild)").
  const [mapEpoch, setMapEpoch] = useState(0);
  useLayoutEffect(() => () => setMapEpoch((e) => e + 1), []);

  // replay: hide recent incidents, then drop them in one by one
  const [replayHidden, setReplayHidden] = useState<Set<string> | null>(null);

  const selected = incidents.find((x) => x.id === selectedIncident);
  const flyTo = useMemo(
    () => (selected ? { lat: selected.lat, lng: selected.lng, zoom: selected.geo_conf < 0.5 ? 11 : 16, key: `${selected.id}:${flySeq}` } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fly once per selection (flySeq re-flies on a repeat click), not on every poll
    [selected?.id, flySeq],
  );

  const selectIncident = (id: string) => {
    setAreaAt(null);
    setSelectedIncident(id);
    setFlySeq((n) => n + 1);
  };

  const [loadedAt] = useState(() => Date.now()); // period filter is relative to when the data loaded
  const since = useMemo(() => new Date(loadedAt - period * 3600000).toISOString(), [period, loadedAt]);
  const visible = useMemo(
    () =>
      incidents.filter(
        (i) =>
          types.includes(i.type) &&
          statuses.includes(i.status) &&
          i.occurred_at >= since &&
          (tod === "any" || i.hour === null || (tod === "night" ? i.hour >= 18 || i.hour < 6 : i.hour >= 6 && i.hour < 18)) &&
          !replayHidden?.has(i.id),
      ),
    [incidents, types, statuses, since, tod, replayHidden],
  );

  const findRoutes = useCallback(async (a: [number, number], b: [number, number], m: Mode) => {
    setRouteBusy(true);
    setRouteError("");
    try {
      const res = await fetch(`/api/route?from=${a.join(",")}&to=${b.join(",")}&mode=${m}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Routing failed");
      setRoutes(data.routes);
      setSelectedRoute(null);
      toast(t("routeFound").replace("{n}", num(data.routes.length, lang)), "success");
    } catch (e) {
      setRoutes([]);
      setRouteError((e as Error).message);
      toast((e as Error).message, "error");
    } finally {
      setRouteBusy(false);
    }
  }, [t, lang]);

  // Commands arriving in the URL: hero search (?from&to&mode), voice (?to, ?type, ?area), deep links.
  const cmdKey = searchParams.toString();
  const applied = useRef("");
  useEffect(() => {
    if (!cmdKey || applied.current === cmdKey) return;
    applied.current = cmdKey;
    const to = parsePoint(searchParams.get("to"));
    const from = parsePoint(searchParams.get("from"));
    const m = (["walk", "motorbike", "car"] as Mode[]).find((x) => x === searchParams.get("mode")) ?? mode;
    const type = searchParams.get("type");
    const area = searchParams.get("area");
    /* eslint-disable react-hooks/set-state-in-effect -- applying a one-off navigation command from the URL */
    if (type) {
      setTypes(type === "all" ? INCIDENT_TYPES : INCIDENT_TYPES.filter((x) => x === type));
      setTab("filters");
    }
    if (area) {
      setSelectedIncident(null);
      const p = parsePoint(area);
      if (p) setAreaAt({ lat: p[0], lng: p[1], speak: searchParams.has("voice") });
      else void getPosition(6000).then((f) => setAreaAt({ lat: f?.lat ?? 23.7808, lng: f?.lng ?? 90.4079, speak: searchParams.has("voice") }));
    }
    if (to) {
      setTab("route");
      setMode(m);
      setPointB(to);
      const go = (a: [number, number]) => {
        setPointA(a);
        void findRoutes(a, to, m);
      };
      if (from) go(from);
      else void getPosition(6000).then((f) => (f ? go([f.lat, f.lng]) : toast(t("needStart"), "info")));
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [cmdKey, searchParams, findRoutes, mode, t]);

  function replay() {
    const cutoff = new Date(Date.now() - 24 * 3600000).toISOString();
    const recent = incidents.filter((i) => i.occurred_at >= cutoff);
    const list = (recent.length ? recent : incidents).slice(0, 25).reverse(); // incidents are newest-first
    const hidden = new Set(list.map((i) => i.id));
    setReplayHidden(new Set(hidden));
    list.forEach((i, k) =>
      setTimeout(() => {
        hidden.delete(i.id);
        setReplayHidden(hidden.size ? new Set(hidden) : null);
        setFresh((f) => ({ ...f, [i.id]: Date.now() }));
      }, 600 + k * 450),
    );
  }

  const ranked = rankRoutes(routes, hour);
  const fastest = pickFastest(ranked);
  const activeIdx = selectedRoute ?? ranked[0]?.idx ?? null; // nothing picked yet = the safest route
  const mapRoutes: MapRoute[] = ranked.map((r, k) => ({
    idx: r.idx,
    coords: r.coords,
    role: k === 0 ? "safest" : r.idx === fastest?.idx ? "fastest" : "other",
    selected: activeIdx === r.idx,
  }));

  function beginNav(simulate: boolean) {
    const route = ranked.find((r) => r.idx === activeIdx) ?? ranked[0];
    if (!route) return;
    // Warn about every mapped incident along the line, not only the 8 that weigh most in the score.
    const hazards = incidents
      .filter((i) => i.status !== "debunked" && i.geo_conf >= 0.5 && distanceToLine(i.lat, i.lng, route.coords) <= NEAR_METRES)
      .map(({ id, type, place_text, lat, lng }) => ({ id, type, place_text, lat, lng }));
    stopNav.current?.();
    setNavActive(true); // running from now on, even before the first GPS fix arrives
    stopNav.current = startNavigation({
      coords: route.coords,
      steps: route.steps ?? [],
      hazards,
      lang,
      mode,
      duration: route.duration,
      distance: route.distance,
      simulate,
      onUpdate: (s) => {
        setNav(s);
        if (s.done) {
          stopNav.current?.();
          stopNav.current = null;
          toast(t("navArrived"), "success");
        }
      },
      onError: (kind) => {
        toast(t(kind === "denied" ? "gpsDenied" : "gpsUnavailable"), "error");
        stopNav.current?.();
        stopNav.current = null;
        setNavActive(false);
        setNav(null);
      },
    });
  }
  function endNav() {
    stopNav.current?.();
    stopNav.current = null;
    setNavActive(false);
    setNav(null);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }
  useEffect(() => () => stopNav.current?.(), []);

  // Voice: "safest route", "fastest route", "start", "stop" (VoiceButton dispatches; unhandled = no route on screen).
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<VoiceAction>).detail;
      if (d.cmd === "stop") {
        d.handled = true;
        const running = navActive || !!nav;
        d.reply = running ? t("navStopped") : t("navNotRunning");
        if (running) endNav();
        return;
      }
      if (!ranked.length) return;
      d.handled = true;
      if (d.cmd === "start") {
        beginNav(false);
        d.reply = t("navStarting");
        return;
      }
      const r = d.cmd === "safest" ? ranked[0] : (fastest ?? ranked[0]);
      setSelectedRoute(r.idx);
      setTab("route");
      const min = Math.round(r.duration / 60);
      const same = r.idx === ranked[0].idx && r.idx === fastest?.idx;
      const text = {
        bn: `${same ? "দ্রুততম পথটিই সবচেয়ে নিরাপদ" : d.cmd === "safest" ? "সবচেয়ে নিরাপদ পথ" : "দ্রুততম পথ"}: ${num(min, "bn")} মিনিট, কাছে ${num(r.nearCount, "bn")}টি রিপোর্ট করা ঘটনা`,
        en: `${same ? "The fastest route is also the safest" : d.cmd === "safest" ? "Safest route" : "Fastest route"}: ${min} minutes, ${r.nearCount} reported incident${r.nearCount === 1 ? "" : "s"} nearby`,
      };
      speak(text, lang);
      d.reply = text[lang];
    };
    window.addEventListener("vigilance:voice", on);
    return () => window.removeEventListener("vigilance:voice", on);
  });

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const allTypes = types.length === INCIDENT_TYPES.length;

  const tabBtn = (id: Tab, label: string) => (
    <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`min-h-[48px] flex-1 border-b-4 text-sm font-bold transition-colors ${tab === id ? "border-olive-dark text-ink" : "border-transparent text-muted hover:bg-sage-tint hover:text-ink"}`}>
      {label}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="relative h-[55vh] min-h-0 md:h-auto md:flex-1">
        <MapView
          key={mapEpoch}
          incidents={visible}
          fresh={fresh}
          heat={heat}
          routes={mapRoutes}
          pointA={pointA}
          pointB={pointB}
          me={nav?.me ?? null}
          selectedId={selectedIncident}
          picking={picking}
          flyTo={flyTo}
          onPick={(lat, lng) => {
            if (picking === "A") setPointA([lat, lng]);
            if (picking === "B") setPointB([lat, lng]);
            setPicking(null);
            setTab("route");
          }}
          onMapClick={(lat, lng) => {
            setSelectedIncident(null);
            setAreaAt({ lat, lng });
          }}
          onSelectIncident={selectIncident}
          onSelectRoute={setSelectedRoute}
        />

        {/* Quick filters: type + period, applied instantly */}
        <div className="absolute inset-x-0 top-0 z-[999] flex flex-col gap-2 p-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label={t("types")}>
            <button className="chip shrink-0 shadow-sm" aria-pressed={allTypes} onClick={() => setTypes(INCIDENT_TYPES)}>
              {t("allTypes")}
            </button>
            {INCIDENT_TYPES.map((ty) => (
              <button key={ty} className="chip shrink-0 shadow-sm" aria-pressed={!allTypes && types.includes(ty)} onClick={() => setTypes(allTypes ? [ty] : toggle(types, ty).length ? toggle(types, ty) : INCIDENT_TYPES)}>
                <TypeIcon type={ty} className="h-4 w-4" /> {TYPE_LABEL[ty][lang]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-xl border border-stone bg-card shadow-sm" role="radiogroup" aria-label={t("period")}>
              {([24, 168, 720] as Period[]).map((p) => (
                <button key={p} role="radio" aria-checked={period === p} onClick={() => setPeriod(p)} className={`min-h-[44px] px-3 text-sm font-bold transition-colors ${period === p ? "bg-olive-dark text-white" : "text-ink hover:bg-sage-tint"}`}>
                  {p === 24 ? t("h24") : p === 168 ? t("d7") : t("d30")}
                </button>
              ))}
            </div>
            <span className="rounded-xl border border-stone bg-card px-2.5 py-1 text-sm font-bold shadow-sm" aria-live="polite">
              {loading ? <span className="spinner" /> : num(visible.length, lang)} {t("incidents")}
            </span>
            {picking && <span className="rounded-xl border border-stone bg-peach px-2.5 py-1 text-sm font-bold">{t("clickMapFor")} {picking}</span>}
          </div>
        </div>

        {/* Couldn't reach the incidents API: say so instead of showing an empty map */}
        {!loading && loadError && incidents.length === 0 && (
          <div className="absolute inset-x-4 top-1/2 z-[998] mx-auto max-w-sm -translate-y-1/2 panel" role="alert">
            <EmptyState
              icon={<LocateFixed className="h-5 w-5" />}
              title={t("mapLoadError")}
              body={t("mapLoadErrorBody")}
              action={<button className="btn btn-paper mt-1" onClick={() => void reload()}>{t("tryAgain")}</button>}
            />
          </div>
        )}

        {/* Only when filters are what hide everything: not for an empty database or a running replay. */}
        {!loading && incidents.length > 0 && visible.length === 0 && !replayHidden && (
          <div className="absolute inset-x-4 top-1/2 z-[998] mx-auto max-w-sm -translate-y-1/2 panel">
            <EmptyState
              icon={<LocateFixed className="h-5 w-5" />}
              title={t("noMatchTitle")}
              body={t("noMatchBody")}
              action={
                <button className="btn btn-paper mt-1" onClick={() => { setTypes(INCIDENT_TYPES); setPeriod(720); setStatuses(["verified", "likely", "unverified"]); setTod("any"); }}>
                  {t("clearFilters")}
                </button>
              }
            />
          </div>
        )}

        {/* Turn-by-turn banner */}
        {nav && (
          <div className="absolute inset-x-2.5 bottom-24 z-[1001] mx-auto max-w-md sign-plate flex items-center gap-3 p-4 md:bottom-4" role="status" aria-live="polite">
            <Navigation className="h-8 w-8 shrink-0 text-peach" strokeWidth={2.5} />
            <div className="min-w-0 flex-1">
              <p className="sign-head line-clamp-2 text-xl leading-tight sm:text-2xl">{nav.current[lang]}</p>
              {nav.distanceToNext !== null && <p className="text-sm opacity-90">{num(nav.distanceToNext, lang)} {lang === "bn" ? "মিটার" : "m"}</p>}
            </div>
            {canSpeak() && (
              <button onClick={() => setMuted(!muted)} aria-pressed={muted} className="btn btn-paper shrink-0 px-3" aria-label={muted ? t("unmuteVoice") : t("muteVoice")} title={muted ? t("unmuteVoice") : t("muteVoice")}>
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
            )}
            <button onClick={endNav} className="btn btn-paper shrink-0" aria-label={t("navStop")}>
              <Square className="h-4 w-4" /> {t("navStop")}
            </button>
          </div>
        )}

        {/* Incident key when no route is shown; the route key replaces it once routes are on the map */}
        {ranked.length === 0 && !nav && <MapLegend route={false} className="absolute bottom-3 right-3 z-[999] max-w-[calc(100%-5rem)]" />}

        {/* Route key: which line is which, in words */}
        {ranked.length > 0 && !nav && (
          <div className="absolute bottom-3 right-3 z-[999] rounded-xl border border-stone bg-card/95 px-3 py-2 text-sm text-ink shadow-sm" role="note">
            <p className="flex items-center gap-2"><span className="relative h-3 w-7 rounded-full bg-dusty" aria-hidden><span className="absolute inset-x-0.5 inset-y-[3px] rounded-full bg-olive-dark" /></span> {t("safest")}</p>
            {fastest && fastest.idx !== ranked[0].idx && (
              <p className="mt-1 flex items-center gap-2"><span className="h-1.5 w-7 bg-[repeating-linear-gradient(90deg,var(--dusty)_0_9px,transparent_9px_14px)]" aria-hidden /> {t("fastest")}</p>
            )}
          </div>
        )}

        {selectedIncident && <IncidentDrawer key={selectedIncident} id={selectedIncident} onClose={() => setSelectedIncident(null)} />}
        {!selectedIncident && areaAt && (
          <AreaCard key={`${areaAt.lat},${areaAt.lng}`} lat={areaAt.lat} lng={areaAt.lng} speakBrief={areaAt.speak} onClose={() => setAreaAt(null)} onOpenIncident={selectIncident} />
        )}
      </div>

      <aside className="flex min-h-0 flex-1 flex-col border-t border-stone bg-card md:w-[420px] md:flex-none md:border-l md:border-t-0">
        <div className="flex border-b border-stone" role="tablist">
          {tabBtn("feed", t("liveFeed"))}
          {tabBtn("route", t("safeRoute"))}
          {tabBtn("filters", t("filters"))}
        </div>
        <div className="min-h-0 flex-1">
          {tab === "feed" && <FeedPanel onOpen={selectIncident} onReplay={replay} replaying={!!replayHidden} />}
          {tab === "route" && (
            <RoutePanel
              pointA={pointA}
              pointB={pointB}
              setPointA={setPointA}
              setPointB={setPointB}
              picking={picking}
              setPicking={setPicking}
              mode={mode}
              setMode={(m) => {
                setMode(m);
                if (pointA && pointB && routes.length) void findRoutes(pointA, pointB, m);
              }}
              hour={hour}
              setHour={setHour}
              routes={routes}
              busy={routeBusy}
              error={routeError}
              onFind={() => pointA && pointB && findRoutes(pointA, pointB, mode)}
              selected={activeIdx}
              setSelected={setSelectedRoute}
              navigating={navActive || !!nav}
              onStartNav={beginNav}
              onStopNav={endNav}
            />
          )}
          {tab === "filters" && (
            <div className="h-full space-y-6 overflow-y-auto p-4">
              <section>
                <h3 className="sign-label mb-2 text-muted">{t("types")}</h3>
                <div className="flex flex-wrap gap-2">
                  {INCIDENT_TYPES.map((ty) => (
                    <button key={ty} className="chip" aria-pressed={types.includes(ty)} onClick={() => setTypes(toggle(types, ty).length ? toggle(types, ty) : INCIDENT_TYPES)}>
                      <TypeIcon type={ty} /> {TYPE_LABEL[ty][lang]}
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="sign-label mb-2 text-muted">{t("timeOfDay")}</h3>
                <div className="flex flex-wrap gap-2">
                  {(["any", "day", "night"] as const).map((x) => (
                    <button key={x} className="chip" aria-pressed={tod === x} onClick={() => setTod(x)}>{t(x)}</button>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="sign-label mb-2 text-muted">{t("status")}</h3>
                <div className="flex flex-wrap gap-2">
                  {STATUSES.map((s) => (
                    <button key={s} className="chip" aria-pressed={statuses.includes(s)} onClick={() => setStatuses(toggle(statuses, s))}>
                      <span className={s === "debunked" ? "line-through" : ""}>{t(s)}</span>
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <button className="chip" aria-pressed={heat} onClick={() => setHeat(!heat)}>
                  <Flame className="h-4 w-4" /> {t("heatmap")}
                </button>
              </section>
              <button className="btn btn-paper w-full" onClick={() => { setTypes(INCIDENT_TYPES); setPeriod(720); setStatuses(["verified", "likely", "unverified"]); setTod("any"); }}>
                <X className="h-4 w-4" /> {t("clearFilters")}
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
