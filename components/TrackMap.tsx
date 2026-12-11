"use client";

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polyline, TileLayer } from "react-leaflet";
import { COLOR } from "./ui";

export default function TrackMap({ points }: { points: { lat: number; lng: number }[] }) {
  const last = points[points.length - 1];
  return (
    <MapContainer center={[last.lat, last.lng]} zoom={16} className="h-full w-full" key={`${last.lat},${last.lng}`}>
      <TileLayer className="map-tiles" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {points.length > 1 && <Polyline positions={points.map((p) => [p.lat, p.lng])} pathOptions={{ color: COLOR.danger, weight: 5, dashArray: "2 9", lineCap: "round" }} />}
      <CircleMarker center={[last.lat, last.lng]} radius={12} pathOptions={{ color: COLOR.paper, weight: 4, fillColor: COLOR.danger, fillOpacity: 1 }} />
      <CircleMarker center={[last.lat, last.lng]} radius={15} pathOptions={{ color: COLOR.ink, weight: 2, fill: false }} />
    </MapContainer>
  );
}
