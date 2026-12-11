"use client";

import { Clock, MapPin, Newspaper } from "lucide-react";
import Link from "next/link";
import { num, timeAgo, useI18n } from "@/lib/i18n";
import { placeLabel } from "@/lib/places";
import { TYPE_LABEL } from "@/lib/types";
import { useFeed } from "@/lib/useFeed";
import { EmptyState, StatusBadge, TypeIcon } from "./ui";

/** "Just verified" as a card grid: 1 column on phones, 2 on tablets, 3–4 on desktop (6 cards, or 8 on wide screens so rows stay full). */
export function VerifiedCards({ limit = 8 }: { limit?: number }) {
  const { t, lang } = useI18n();
  const { rows, error, fresh } = useFeed();
  const list = rows?.slice(0, limit);
  const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

  if (!list && !error)
    return (
      <div className={grid} aria-busy="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="panel h-44 animate-pulse bg-sage-tint" />
        ))}
      </div>
    );
  if (error && !list) return <p className="panel p-5 text-base text-danger-dark">{t("feedError")}</p>;
  if (!list?.length)
    return (
      <div className="panel">
        <EmptyState icon={<Newspaper className="h-5 w-5" />} title={t("noFeed")} body={t("noFeedBody")} />
      </div>
    );

  return (
    <ul className={grid}>
      {list.map((r, i) => {
        const inc = r.incident!;
        return (
          <li key={r.id} className={`${fresh.has(r.id) ? "row-new rounded-card" : ""} ${i >= 6 ? "hidden 2xl:block" : ""}`}>
            <Link href={`/map?incident=${inc.id}`} className="panel flex h-full flex-col gap-3 p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-2.5 font-semibold text-ink">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-danger-tint text-danger"><TypeIcon type={inc.type} className="h-5 w-5" /></span>
                  {TYPE_LABEL[inc.type][lang]}
                </span>
                <StatusBadge status={inc.status} />
              </div>
              <p className="line-clamp-2 text-base leading-snug text-ink">{r.title}</p>
              <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-base text-muted">
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden /> {placeLabel(inc.place_text, lang)}</span>
                <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4" aria-hidden /> {timeAgo(r.published_at, lang)}</span>
                <span className="inline-flex items-center gap-1.5"><Newspaper className="h-4 w-4" aria-hidden /> {num(inc.source_count, lang)} {t("sources")}</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
