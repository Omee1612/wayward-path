"use client";

import L from "leaflet";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IncidentType, Status } from "@/lib/types";
import { TYPE_ICON } from "./ui";

/** Leaflet DivIcon HTML for an incident: status colour + type glyph (status is never colour alone — see the badge/label). */
const glyph = new Map<IncidentType, string>();
const svgFor = (type: IncidentType) => {
  if (!glyph.has(type)) glyph.set(type, renderToStaticMarkup(createElement(TYPE_ICON[type], { strokeWidth: 2.6, "aria-hidden": true })));
  return glyph.get(type)!;
};

const cache = new Map<string, L.DivIcon>();
export function incidentIcon(type: IncidentType, status: Status, opts: { old?: boolean; selected?: boolean; dropDelayMs?: number } = {}): L.DivIcon {
  const key = `${type}|${status}|${opts.old ? 1 : 0}|${opts.selected ? 1 : 0}|${opts.dropDelayMs ?? "-"}`;
  let icon = cache.get(key);
  if (!icon) {
    const cls = ["pin-incident", `pin-${status}`, opts.old ? "pin-old" : "", opts.selected ? "pin-selected" : "", opts.dropDelayMs !== undefined ? "pin-drop" : ""].join(" ");
    const style = opts.dropDelayMs !== undefined ? ` style="animation-delay:${opts.dropDelayMs}ms"` : "";
    icon = L.divIcon({ className: "", html: `<div class="${cls}"${style}>${svgFor(type)}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
    cache.set(key, icon);
  }
  return icon;
}

export const abIcon = (label: "A" | "B") => L.divIcon({ className: "", html: `<div class="pin-ab pin-${label.toLowerCase()}">${label}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
export const meIcon = L.divIcon({ className: "", html: '<div class="pin-me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
export const rippleIcon = L.divIcon({ className: "", html: '<div class="ripple"></div>', iconSize: [26, 26], iconAnchor: [13, 13] });
