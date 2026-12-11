"use client";

import { Crosshair, LocateFixed } from "lucide-react";
import { useState } from "react";
import placesJson from "@/data/places.json";
import { getPosition } from "@/lib/device";
import { useI18n } from "@/lib/i18n";
import { toast } from "./ui";

export const AREA_PLACES = (placesJson as { name: string; aliases: string[]; kind: string; lat: number; lng: number }[]).filter((p) => p.kind === "area");

export function PlacesDatalist() {
  return (
    <datalist id="places">
      {AREA_PLACES.map((pl) => (
        <option key={pl.name} value={pl.name}>{pl.aliases.find((a) => /[ঀ-৿]/.test(a)) ?? ""}</option>
      ))}
    </datalist>
  );
}

/** Text box with Dhaka place suggestions (English or Bangla), plus "my location" and optional "pick on map". */
export function PlaceInput({ label, value, onChange, onPick, picking, tone = "paper" }: {
  label: string;
  value: [number, number] | null;
  onChange: (p: [number, number] | null) => void;
  onPick?: () => void;
  picking?: boolean;
  tone?: "paper" | "sign";
}) {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const [locating, setLocating] = useState(false);
  const known = value && AREA_PLACES.find((p) => p.lat === value[0] && p.lng === value[1]);
  const shown = value ? (known?.name ?? (text || `${value[0].toFixed(4)}, ${value[1].toFixed(4)}`)) : text;

  async function useMine() {
    setLocating(true);
    const f = await getPosition(8000);
    setLocating(false);
    if (!f) return toast(t("noLocation"), "error");
    setText(t("myLocation"));
    onChange([f.lat, f.lng]);
  }

  return (
    <label className="block">
      <span className={`sign-label mb-1 block ${tone === "sign" ? "text-on-sign" : "text-muted"}`}>{label}</span>
      <div className="flex gap-1.5">
        <input
          list="places"
          value={shown}
          placeholder={lang === "bn" ? "যেমন: ফার্মগেট / Farmgate" : "e.g. Farmgate / ফার্মগেট"}
          onChange={(e) => {
            setText(e.target.value);
            const v = e.target.value.trim().toLowerCase();
            const hit = AREA_PLACES.find((p) => p.aliases.some((a) => a.toLowerCase() === v));
            onChange(hit ? [hit.lat, hit.lng] : null);
          }}
          className="field min-w-0 flex-1"
          aria-label={label}
        />
        <button type="button" onClick={useMine} className="btn btn-paper shrink-0 px-3" aria-label={t("myLocation")} title={t("myLocation")}>
          {locating ? <span className="spinner" /> : <LocateFixed className="h-5 w-5" />}
        </button>
        {onPick && (
          <button type="button" onClick={onPick} aria-pressed={picking} className={`btn shrink-0 px-3 ${picking ? "btn-signal" : "btn-paper"}`} aria-label={t("pickOnMap")} title={t("pickOnMap")}>
            <Crosshair className="h-5 w-5" />
          </button>
        )}
      </div>
    </label>
  );
}
