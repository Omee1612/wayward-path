"use client";

import { BatteryMedium, CheckCircle2, MapPin, Phone, Siren, Volume2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { timeAgo, useI18n } from "@/lib/i18n";

const TrackMap = dynamic(() => import("./TrackMap"), { ssr: false, loading: () => <div className="h-full w-full bg-[var(--map-bg)]" /> });

interface Data {
  sos: { id: string; status: "active" | "resolved"; lat?: number | null; lng?: number | null; accuracy?: number | null; battery?: number | null; channel?: string; created_at: string; resolved_at?: string | null };
  trail: { lat: number; lng: number; at: string }[];
}

/** What a trusted contact sees after tapping the link in the SOS alert. Refreshes every 10 s. */
export function SosTracker() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useI18n();
  const [d, setD] = useState<Data | null>(null);
  const [missing, setMissing] = useState(false);
  // Fresh map after the page returns from a hidden <Activity> (see VigilanceApp for why).
  const [mapEpoch, setMapEpoch] = useState(0);
  useLayoutEffect(() => () => setMapEpoch((e) => e + 1), []);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/sos/${id}`, { cache: "no-store" })
        .then((r) => (r.status === 404 ? null : r.json()))
        .then((x) => {
          if (!alive) return;
          if (x) setD(x);
          else setMissing(true);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [id]);

  if (missing) return <p className="p-8 text-center font-semibold text-muted">{t("notFound")}</p>;
  if (!d) return <p className="p-8 text-center text-muted"><span className="spinner" /></p>;

  if (d.sos.status === "resolved")
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="sign-plate flex max-w-md items-center gap-3 p-6 text-lg font-semibold"><CheckCircle2 className="h-8 w-8 shrink-0 text-peach" /> {t("sosResolved")}</p>
      </div>
    );

  const points = [...(d.sos.lat != null && d.sos.lng != null ? [{ lat: d.sos.lat, lng: d.sos.lng, at: d.sos.created_at }] : []), ...d.trail];
  const last = points[points.length - 1];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b-4 border-stone bg-danger p-4 text-white">
        <h1 className="sign-head flex items-center gap-2 text-3xl"><Siren className="h-7 w-7" /> {t("trackTitle")}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold">
          <span>{t("lastUpdate")}: {last ? timeAgo(last.at, lang) : "—"}</span>
          {d.sos.battery != null && <span className="inline-flex items-center gap-1"><BatteryMedium className="h-4 w-4" /> {d.sos.battery}%</span>}
          {d.sos.channel === "sound_relay" && <span className="inline-flex items-center gap-1"><Volume2 className="h-4 w-4" /> {t("viaSound")}</span>}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <a href="tel:999" className="btn btn-paper"><Phone className="h-4 w-4" /> {t("call999")}</a>
          {last && (
            <a href={`https://maps.google.com/?q=${last.lat},${last.lng}`} target="_blank" rel="noreferrer" className="btn btn-paper">
              <MapPin className="h-4 w-4" /> {t("openInMaps")}
            </a>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1">{points.length ? <TrackMap key={mapEpoch} points={points} /> : <p className="p-8 text-center text-muted">—</p>}</div>
    </div>
  );
}
