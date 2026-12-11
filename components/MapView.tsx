"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { Fragment, useEffect, useMemo } from "react";
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import { TYPE_LABEL, type Incident } from "@/lib/types";
import { TRUST } from "@/lib/route/score";
import type { LngLat } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { COLOR } from "./ui";
import { abIcon, incidentIcon, meIcon, rippleIcon } from "./pins";

export interface MapRoute {
  idx: number;
  coords: LngLat[];
  role: "safest" | "fastest" | "other"; // a route that is both safest and fastest is "safest"
  selected: boolean;
}

interface Props {
  incidents: Incident[];
  fresh: Record<string, number>;
  heat: boolean;
  routes: MapRoute[];
  pointA: [number, number] | null;
  pointB: [number, number] | null;
  me?: [number, number] | null;
  selectedId?: string | null;
  picking: "A" | "B" | null;
  flyTo: { lat: number; lng: number; zoom?: number; key: string } | null;
  onPick: (lat: number, lng: number) => void;
  onMapClick: (lat: number, lng: number) => void;
  onSelectIncident: (id: string) => void;
  onSelectRoute: (idx: number) => void;
}

function HeatLayer({ incidents }: { incidents: Incident[] }) {
  const map = useMap();
  useEffect(() => {
    let layer: L.Layer | null = null;
    let cancelled = false;
    (async () => {
      const { HeatLayer: Heat } = await import("leaflet.heat"); // leaflet.heat 1.x is an ES module exporting a class
      if (cancelled) return;
      // District-level guesses would paint a false hotspot at each district centre, so they stay out of the heatmap.
      const pts = incidents.filter((i) => i.geo_conf >= 0.5).map((i) => [i.lat, i.lng, (i.severity / 5) * TRUST[i.status]] as [number, number, number]);
      // Own pane below the markers (markerPane is z-index 600, overlayPane 400) so the heat never hides a pin or route.
      if (!map.getPane("heat")) map.createPane("heat").style.zIndex = "350";
      // Its bundled typings describe Leaflet 2's Layer; at runtime it extends the installed Leaflet 1.9 Layer.
      const heat = new Heat(pts, { pane: "heat", radius: 30, blur: 24, maxZoom: 15, minOpacity: 0.15, gradient: { 0.25: "#ffe28a", 0.55: COLOR.signal, 0.8: "#f08c2e", 1: COLOR.danger } }) as unknown as L.Layer;
      heat.addTo(map);
      layer = heat;
    })();
    return () => {
      cancelled = true;
      if (layer) map.removeLayer(layer);
    };
  }, [incidents, map]);
  return null;
}

function Events({ picking, onPick, onMapClick }: { picking: Props["picking"]; onPick: Props["onPick"]; onMapClick: Props["onMapClick"] }) {
  useMapEvents({ click: (e) => (picking ? onPick : onMapClick)(e.latlng.lat, e.latlng.lng) });
  const map = useMap();
  useEffect(() => {
    map.getContainer().style.cursor = picking ? "crosshair" : "";
  }, [picking, map]);
  return null;
}

function Fly({ flyTo }: { flyTo: Props["flyTo"] }) {
  const map = useMap();
  useEffect(() => {
    if (flyTo) map.flyTo([flyTo.lat, flyTo.lng], flyTo.zoom ?? 15, { duration: 0.8 });
  }, [flyTo, map]);
  return null;
}

function FitRoutes({ routes }: { routes: MapRoute[] }) {
  const map = useMap();
  const key = routes.map((r) => r.coords.length).join(",");
  useEffect(() => {
    if (!routes.length) return;
    const b = L.latLngBounds(routes.flatMap((r) => r.coords.map(([lng, lat]) => [lat, lng] as [number, number])));
    // Extra room at the top for the filter chips and at the bottom for the route key.
    map.fitBounds(b, { paddingTopLeft: [32, 110], paddingBottomRight: [32, 80] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Older incidents fade so one bad week doesn't brand a street forever. */
const isOld = (iso: string) => Date.now() - Date.parse(iso) > 21 * 86400000;
const stop = (fn: () => void) => ({ click: (e: L.LeafletMouseEvent) => (L.DomEvent.stopPropagation(e), fn()) });

export default function MapView(p: Props) {
  const { lang } = useI18n();
  const iconA = useMemo(() => abIcon("A"), []);
  const iconB = useMemo(() => abIcon("B"), []);
  // Alternatives first, then the unselected main routes, then the selected route on top.
  const rank = (r: MapRoute) => (r.selected ? 2 : r.role === "other" ? 0 : 1);
  const drawOrder = [...p.routes].sort((a, b) => rank(a) - rank(b));
  const pos = (r: MapRoute) => r.coords.map(([lng, lat]) => [lat, lng] as [number, number]);
  const districtSpots = useMemo(() => {
    const spots = new Map<string, { key: string; lat: number; lng: number; first: Incident; count: number }>();
    for (const i of p.incidents) {
      if (i.geo_conf >= 0.5) continue;
      const key = `${i.lat.toFixed(3)},${i.lng.toFixed(3)}`;
      const s = spots.get(key);
      if (s) s.count++;
      else spots.set(key, { key, lat: i.lat, lng: i.lng, first: i, count: 1 });
    }
    return [...spots.values()];
  }, [p.incidents]);

  return (
    <MapContainer center={[23.78, 90.4]} zoom={12} minZoom={6} className="h-full w-full" zoomControl={false}>
      <TileLayer className="map-tiles" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
      <ZoomControl position="bottomleft" />
      <Events picking={p.picking} onPick={p.onPick} onMapClick={p.onMapClick} />
      <Fly flyTo={p.flyTo} />
      <FitRoutes routes={p.routes} />
      {p.heat && <HeatLayer incidents={p.incidents.filter((i) => i.status !== "debunked")} />}

      {/* Safest: thick dark olive with a dusty-blue outline. Fastest: dashed dusty blue. Others: thin grey dots. */}
      {drawOrder.map((r) => {
        const fade = r.selected ? 1 : 0.6;
        const round = { lineCap: "round", lineJoin: "round" } as const;
        return (
          <Fragment key={`${r.role}-${r.idx}-${r.selected}`}>
            {r.role === "safest" ? (
              <>
                <Polyline positions={pos(r)} pathOptions={{ color: COLOR.dusty, weight: r.selected ? 14 : 12, opacity: fade, ...round }} interactive={false} />
                <Polyline positions={pos(r)} pathOptions={{ color: COLOR.oliveDark, weight: r.selected ? 8 : 7, opacity: fade, ...round }} interactive={false} />
              </>
            ) : r.role === "fastest" ? (
              <>
                {r.selected && <Polyline positions={pos(r)} pathOptions={{ color: "#ffffff", weight: 12, opacity: 0.9, ...round }} interactive={false} />}
                <Polyline positions={pos(r)} pathOptions={{ color: COLOR.dusty, weight: r.selected ? 7 : 6, opacity: r.selected ? 1 : 0.85, dashArray: "12 10", lineJoin: "round" }} interactive={false} />
              </>
            ) : (
              <Polyline positions={pos(r)} pathOptions={{ color: r.selected ? COLOR.ink : COLOR.grey, weight: 4, opacity: r.selected ? 0.9 : 0.6, dashArray: "2 8", ...round }} interactive={false} />
            )}
            {/* Wide invisible line on top: thin routes are easy to tap on a phone */}
            <Polyline positions={pos(r)} pathOptions={{ color: "#000000", weight: 26, opacity: 0 }} eventHandlers={stop(() => p.onSelectRoute(r.idx))} />
          </Fragment>
        );
      })}

      {/* District-level guesses: one faint circle per location (many stack on the same district centre). */}
      {districtSpots.map(({ key, lat, lng, first, count }) => (
        <Circle key={key} center={[lat, lng]} radius={1800} pathOptions={{ color: COLOR.grey, weight: 1.5, opacity: 0.55, fillOpacity: 0.05, dashArray: "3 6" }} eventHandlers={stop(() => p.onSelectIncident(first.id))}>
          <Tooltip>{placeLabel(first.place_text, lang)} · {count} {lang === "bn" ? "টি ঘটনা (আনুমানিক অবস্থান)" : count === 1 ? "incident (approximate location)" : "incidents (approximate location)"}</Tooltip>
        </Circle>
      ))}

      {p.incidents.map((i) => {
        const label = `${TYPE_LABEL[i.type][lang]} · ${placeLabel(i.place_text, lang)}`;
        if (i.geo_conf < 0.5) return null;
        return (
          <Marker key={i.id} position={[i.lat, i.lng]} icon={incidentIcon(i.type, i.status, { old: isOld(i.occurred_at), selected: p.selectedId === i.id, dropDelayMs: p.fresh[i.id] ? 0 : undefined })} eventHandlers={stop(() => p.onSelectIncident(i.id))} zIndexOffset={p.selectedId === i.id ? 1000 : 0} keyboard alt={label}>
            <Tooltip direction="top" offset={[0, -12]}>{label}</Tooltip>
          </Marker>
        );
      })}

      {Object.keys(p.fresh).map((id) => {
        const i = p.incidents.find((x) => x.id === id);
        return i ? <Marker key={`r-${id}-${p.fresh[id]}`} position={[i.lat, i.lng]} icon={rippleIcon} interactive={false} /> : null;
      })}

      {p.pointA && <Marker position={p.pointA} icon={iconA} />}
      {p.pointB && <Marker position={p.pointB} icon={iconB} />}
      {p.me && <Marker position={p.me} icon={meIcon} zIndexOffset={2000} />}
    </MapContainer>
  );
}
