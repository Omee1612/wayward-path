"use client";

import { Clock, MapPin, Newspaper, RotateCcw } from "lucide-react";
import { num, timeAgo, useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { TYPE_LABEL } from "@/lib/types";
import { useFeed } from "@/lib/useFeed";
import { EmptyState, StatusBadge, TypeIcon } from "./ui";

/** The map's live-feed tab: newest verified incidents as cards; a card opens the incident on the map. */
export function FeedPanel({ onOpen, onReplay, replaying }: { onOpen: (incidentId: string) => void; onReplay: () => void; replaying: boolean }) {
  const { t, lang } = useI18n();
  const { rows, error, fresh } = useFeed();

  return (
    <section className="flex h-full flex-col" aria-label={t("justVerified")}>
      <div className="flex items-center justify-between gap-2 border-b border-stone px-4 py-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <span className="live-dot" aria-hidden /> {t("justVerified")}
        </h2>
        <button onClick={onReplay} disabled={replaying} className="btn btn-paper shrink-0 px-3 text-sm">
          <RotateCcw className="h-4 w-4" aria-hidden /> {t("replay")}
        </button>
      </div>

      <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pb-28 md:pb-4">
        {!rows && !error &&
          Array.from({ length: 5 }).map((_, i) => <li key={i} className="panel h-28 animate-pulse bg-sage-tint" aria-hidden />)}
        {error && !rows && <li className="panel p-4 text-base text-danger-dark" role="alert">{t("feedError")}</li>}
        {rows && rows.length === 0 && (
          <li className="panel">
            <EmptyState icon={<Newspaper className="h-5 w-5" />} title={t("noFeed")} body={t("noFeedBody")} />
          </li>
        )}
        {rows?.map((r) => {
          const inc = r.incident!;
          return (
            <li key={r.id} className={fresh.has(r.id) ? "row-new rounded-xl" : ""}>
              <button type="button" onClick={() => onOpen(inc.id)} className="panel flex w-full flex-col gap-2 p-4 text-left transition-shadow hover:shadow-md">
                <span className="flex w-full items-start justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2.5 font-semibold text-ink">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-danger-tint text-danger"><TypeIcon type={inc.type} className="h-4 w-4" /></span>
                    <span className="truncate">{TYPE_LABEL[inc.type][lang]}</span>
                  </span>
                  <StatusBadge status={inc.status} />
                </span>
                <span className="line-clamp-2 text-base leading-snug text-ink">{r.title}</span>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  <span className="inline-flex min-w-0 items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{placeLabel(inc.place_text, lang)}</span></span>
                  <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden /> {timeAgo(r.published_at, lang)}</span>
                  <span className="inline-flex items-center gap-1.5"><Newspaper className="h-4 w-4" aria-hidden /> {num(inc.source_count, lang)} {t("sources")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
