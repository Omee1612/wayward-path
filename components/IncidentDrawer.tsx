"use client";

import { Ban, Clock, ExternalLink, Eye, MapPin, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { deviceId } from "@/lib/device";
import { num, timeAgo, useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { TYPE_LABEL, type Incident } from "@/lib/types";
import { StatusBadge, toast, TypeIcon } from "./ui";

interface Detail {
  incident: Incident;
  sources: { id: string; url: string; kind: string; outlet: string; title: string; published_at: string; post_score: number | null }[];
  votes: { saw: number; false: number };
}

/** Bottom sheet on phones, side card on desktop. */
export const sheet = "pointer-events-auto absolute inset-x-2 bottom-2 z-[1000] max-h-[62%] overflow-y-auto rounded-xl border border-stone bg-card shadow-[0_4px_0_var(--ink)] md:inset-x-auto md:bottom-4 md:left-4 md:w-[400px]";

export function IncidentDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  const [voting, setVoting] = useState<"saw" | "false" | null>(null);

  async function vote(v: "saw" | "false") {
    setVoting(v);
    const r = await fetch(`/api/incidents/${id}/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device_id: deviceId(), vote: v }) }).catch(() => null);
    setVoting(null);
    if (!r?.ok) return toast(t("voteError"), "error");
    const x = (await r.json()) as { added: boolean; votes: Detail["votes"]; incident: Incident };
    toast(x.added ? t("thanksVote") : t("alreadyVoted"), x.added ? "success" : "info");
    setD((cur) => (cur ? { ...cur, votes: x.votes, incident: x.incident ?? cur.incident } : cur));
  }

  useEffect(() => {
    let alive = true;
    fetch(`/api/incidents/${id}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((x) => alive && setD(x))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [id]);

  return (
    <div className={sheet} role="dialog" aria-label={d ? TYPE_LABEL[d.incident.type][lang] : t("incidents")}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b-2 border-stone bg-olive-dark px-3 py-2 text-on-sign">
        {d ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-on-sign text-olive-dark"><TypeIcon type={d.incident.type} /></span>
            <span className="sign-head truncate text-xl">{TYPE_LABEL[d.incident.type][lang]}</span>
          </span>
        ) : (
          <span className="spinner" />
        )}
        <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-sign-dark active:bg-olive-dark" aria-label={t("close")}>
          <X className="h-5 w-5" />
        </button>
      </div>

      {failed && <p className="p-4 text-sm font-semibold text-danger-dark">{t("loadError")}</p>}
      {!d && !failed && (
        <div className="space-y-2 p-4">
          <div className="h-4 w-2/3 animate-pulse rounded bg-grey-tint" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-grey-tint" />
        </div>
      )}
      {d && (
        <div className="p-4">
          <StatusBadge status={d.incident.status} score={d.incident.authenticity_score} size="md" />
          <p className="mt-3 text-lg font-semibold leading-snug">{(lang === "bn" ? d.incident.summary_bn : d.incident.summary_en) || d.incident.summary_bn || d.incident.summary_en}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /> {placeLabel(d.incident.place_text, lang)}</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" /> {timeAgo(d.incident.occurred_at, lang)}</span>
            <span aria-label={`${t("severity")} ${d.incident.severity}/5`}>
              {t("severity")}{" "}
              {Array.from({ length: 5 }).map((_, k) => (
                <span key={k} className={`ml-0.5 inline-block h-2.5 w-2.5 rounded-[2px] border border-stone ${k < d.incident.severity ? "bg-olive-dark" : "bg-card"}`} />
              ))}
            </span>
          </div>
          {d.incident.geo_conf < 0.5 && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-peach-tint px-2 py-1 text-sm font-semibold"><TriangleAlert className="h-3.5 w-3.5" /> {t("approxLocation")}</p>
          )}

          <h3 className="sign-label mt-5 text-muted">{t("sources")} ({num(d.sources.length, lang)})</h3>
          <ul className="mt-1.5 divide-y divide-line rounded-xl border-[1.5px] border-stone">
            {d.sources.map((s) => (
              <li key={s.id}>
                {s.url.startsWith("http") ? (
                  <a href={s.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 p-2.5 transition-colors hover:bg-sage-tint">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug text-olive-dark underline-offset-2 hover:underline">{s.title}</span>
                      <span className="mt-0.5 block text-sm text-muted">{s.outlet} · {timeAgo(s.published_at, lang)}{s.post_score !== null ? ` · ${s.post_score}/100` : ""}</span>
                    </span>
                    <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                  </a>
                ) : (
                  <span className="block p-2.5">
                    <span className="block font-semibold">{s.title}</span>
                    <span className="text-sm text-muted">{s.outlet} · {timeAgo(s.published_at, lang)}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>

          <h3 className="sign-label mt-5 text-muted">{t("why")}</h3>
          <ul className="mt-1.5 space-y-1 text-sm">
            {d.incident.reasons.map((r, k) => (
              <li key={k} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-olive-dark" />{r[lang]}</li>
            ))}
            {d.incident.debunk_url && (
              <li><a className="font-semibold text-danger-dark underline" href={d.incident.debunk_url} target="_blank" rel="noreferrer">fact-check ↗</a></li>
            )}
          </ul>

          <h3 className="sign-label mt-5 text-muted">{t("communityVotes")}</h3>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button onClick={() => vote("saw")} disabled={!!voting} className="btn btn-paper px-2 text-sm">
              {voting === "saw" ? <span className="spinner" /> : <Eye className="h-4 w-4" />} {t("sawThis")} · {num(d.votes?.saw ?? 0, lang)}
            </button>
            <button onClick={() => vote("false")} disabled={!!voting} className="btn btn-paper px-2 text-sm">
              {voting === "false" ? <span className="spinner" /> : <Ban className="h-4 w-4" />} {t("thisIsFalse")} · {num(d.votes?.false ?? 0, lang)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
