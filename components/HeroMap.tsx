"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, ZoomControl } from "react-leaflet";
import type { LngLat } from "@/lib/geo";
import { useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { TYPE_LABEL, type Incident } from "@/lib/types";
import { abIcon } from "./pins";
import { COLOR } from "./ui";

export interface HeroRoute {
  coords: LngLat[];
  best: boolean;
}

function Fit({ routes }: { routes: HeroRoute[] }) {
  const map = useMap();
  const key = routes.map((r) => r.coords.length).join(",");
  useEffect(() => {
    if (!routes.length) return;
    map.fitBounds(L.latLngBounds(routes.flatMap((r) => r.coords.map(([lng, lat]) => [lat, lng] as [number, number]))), { padding: [40, 40], animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Leaflet measures its box once; re-measure whenever the container is resized (e.g. a stretching grid column). */
export function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/** Incident dot: red for verified/likely (lighter when likely), grey for unverified. Size follows severity. */
export function dotStyle(i: Pick<Incident, "status" | "severity">) {
  const unverified = i.status === "unverified";
  return {
    radius: 5 + i.severity * 1.2,
    pathOptions: {
      color: "#ffffff",
      weight: 2,
      fillColor: unverified ? COLOR.grey : COLOR.danger,
      fillOpacity: i.status === "likely" ? 0.6 : 0.9,
    },
  };
}

/** Landing-page map preview. `animate` draws the route once on load (off under prefers-reduced-motion). */
export default function HeroMap({ incidents, routes, a, b, animate, onOpen }: { incidents: Incident[]; routes: HeroRoute[]; a: [number, number] | null; b: [number, number] | null; animate: boolean; onOpen: (id: string) => void }) {
  const { lang } = useI18n();
  const best = routes.find((r) => r.best);
  const pos = (r: HeroRoute) => r.coords.map(([lng, lat]) => [lat, lng] as [number, number]);
  const draw = animate ? "route-draw" : undefined;
  return (
    <MapContainer center={[23.775, 90.395]} zoom={12} minZoom={10} className="h-full w-full" zoomControl={false} scrollWheelZoom={false}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={18} />
      <ZoomControl position="bottomright" />
      <AutoResize />
      <Fit routes={routes} />
      {routes.filter((r) => !r.best).map((r, i) => (
        <Polyline key={`alt-${i}-${r.coords.length}`} positions={pos(r)} pathOptions={{ color: COLOR.grey, weight: 5, dashArray: "4 10", lineCap: "round", opacity: 0.85 }} interactive={false} />
      ))}
      {best && (
        <>
          {/* Selected route: thick dark olive line with a dusty-blue outline */}
          <Polyline key={`casing-${best.coords.length}`} positions={pos(best)} pathOptions={{ color: COLOR.dusty, weight: 13, lineCap: "round", lineJoin: "round", className: draw }} interactive={false} />
          <Polyline key={`best-${best.coords.length}`} positions={pos(best)} pathOptions={{ color: COLOR.oliveDark, weight: 7, lineCap: "round", lineJoin: "round", className: draw }} interactive={false} />
        </>
      )}
      {incidents.map((i) => {
        const d = dotStyle(i);
        return (
          <CircleMarker key={i.id} center={[i.lat, i.lng]} radius={d.radius} pathOptions={d.pathOptions} eventHandlers={{ click: () => onOpen(i.id) }}>
            <Tooltip direction="top" offset={[0, -6]}>{TYPE_LABEL[i.type][lang]} · {placeLabel(i.place_text, lang)}</Tooltip>
          </CircleMarker>
        );
      })}
      {a && <Marker position={a} icon={abIcon("A")} interactive={false} />}
      {b && <Marker position={b} icon={abIcon("B")} interactive={false} />}
    </MapContainer>
  );
}
