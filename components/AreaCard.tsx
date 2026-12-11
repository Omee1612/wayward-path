"use client";

import { Clock, Compass, MapPin, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { hourLabel, num, timeAgo, useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { TYPE_LABEL, type IncidentType, type Status } from "@/lib/types";
import { speak } from "@/lib/voice";
import { sheet } from "./IncidentDrawer";
import { COLOR, EmptyState, Sparkline, StatusBadge, TypeIcon } from "./ui";

interface Area {
  place: string;
  total: number;
  previous: number;
  byType: [IncidentType, number][];
  hours: number[];
  worst: number | null;
  verified: number;
  brief: { bn: string; en: string };
  incidents: { id: string; type: IncidentType; summary_bn: string; summary_en: string; occurred_at: string; status: Status }[];
}

/** Safety card for the area around a tapped point (or "is this area safe?" by voice, which reads the brief aloud). */
export function AreaCard({ lat, lng, onClose, onOpenIncident, speakBrief }: { lat: number; lng: number; onClose: () => void; onOpenIncident: (id: string) => void; speakBrief?: boolean }) {
  const { t, lang } = useI18n();
  const [a, setA] = useState<Area | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/area?lat=${lat}&lng=${lng}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((x: Area) => {
        if (!alive) return;
        setA(x);
        if (speakBrief) speak(x.brief, lang);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- speak once per opened card, in the language at that moment
  }, [lat, lng]);

  const trend = a && (a.total > a.previous ? t("trendUp") : a.total < a.previous ? t("trendDown") : t("trendSame"));
  return (
    <div className={sheet} role="dialog" aria-label={t("areaTitle")}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b-2 border-stone bg-olive-dark px-3 py-2 text-on-sign">
        <span className="flex min-w-0 items-center gap-2">
          <MapPin className="h-5 w-5 shrink-0 text-peach" />
          <span className="sign-head truncate text-xl">{a ? placeLabel(a.place, lang) : t("areaTitle")}</span>
        </span>
        <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-sign-dark active:bg-olive-dark" aria-label={t("close")}>
          <X className="h-5 w-5" />
        </button>
      </div>
      {failed && <p className="p-4 text-sm font-semibold text-danger-dark">{t("loadError")}</p>}
      {!a && !failed && (
        <div className="space-y-2 p-4">
          <div className="h-8 w-24 animate-pulse rounded bg-grey-tint" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-grey-tint" />
        </div>
      )}
      {a && (
        <div className="p-4">
          <p className="sign-label text-muted">{t("areaLast30")}</p>
          {a.total === 0 ? (
            <EmptyState icon={<ShieldCheck className="h-5 w-5 text-olive-dark" />} title={t("noAreaData")} />
          ) : (
            <>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="sign-head text-5xl">{num(a.total, lang)}</span>
                <span className="font-semibold text-muted">{t("incidents")}</span>
              </p>
              <p className="text-sm text-muted">{num(a.previous, lang)} → {num(a.total, lang)} · {trend}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {a.byType.map(([type, n]) => (
                  <span key={type} className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-stone px-1.5 py-0.5 text-sm font-bold">
                    <TypeIcon type={type} className="h-3.5 w-3.5" /> {TYPE_LABEL[type][lang]} · {num(n, lang)}
                  </span>
                ))}
              </div>
              {a.worst !== null && (
                <div className="mt-3">
                  <p className="flex items-center gap-1.5 text-sm"><Clock className="h-4 w-4 text-muted" /> {t("worstHours")}: <b>{hourLabel(a.worst, lang)} – {hourLabel((a.worst + 3) % 24, lang)}</b></p>
                  <Sparkline values={a.hours} hour={a.worst} color={COLOR.danger} />
                </div>
              )}
            </>
          )}
          <p className="mt-3 flex gap-2 rounded-xl border border-olive-dark bg-olive-tint p-3 text-sm font-medium leading-snug">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-olive-dark" /> {a.brief[lang]}
          </p>
          {a.incidents.length > 0 && (
            <ul className="mt-3 divide-y divide-line rounded-xl border-[1.5px] border-stone">
              {a.incidents.map((i) => (
                <li key={i.id}>
                  <button onClick={() => onOpenIncident(i.id)} className="w-full p-2.5 text-left transition-colors hover:bg-sage-tint active:bg-peach-tint">
                    <span className="flex items-center gap-2"><StatusBadge status={i.status} /><span className="text-sm text-muted">{timeAgo(i.occurred_at, lang)}</span></span>
                    <span className="mt-1 block text-sm font-medium leading-snug">{(lang === "bn" ? i.summary_bn : i.summary_en) || i.summary_bn || i.summary_en}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
