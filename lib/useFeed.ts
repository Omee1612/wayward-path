"use client";

import { useEffect, useRef, useState } from "react";
import type { IncidentType, Status } from "./types.ts";


export interface FeedItem {
  id: string;
  url: string;
  kind: string;
  outlet: string;
  title: string;
  published_at: string;
  created_at: string;
  outcome: string;
  post_score: number | null;
  incident: { id: string; type: IncidentType; status: Status; place_text: string; lat: number; lng: number; source_count: number } | null;
}

/** Latest processed items, one row per incident, polled every 15 s. `fresh` = rows that arrived after the first load. */
export function useFeed() {
  const [rows, setRows] = useState<FeedItem[] | null>(null);
  const [error, setError] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/feed", { cache: "no-store" });
        const { items } = (await res.json()) as { items: FeedItem[] };
        if (!alive) return;
        const byIncident = new Map<string, FeedItem>();
        for (const it of items) if (it.incident && !byIncident.has(it.incident.id)) byIncident.set(it.incident.id, it);
        const next = [...byIncident.values()];
        if (seen.current) {
          const added = next.filter((r) => !seen.current!.has(r.id)).map((r) => r.id);
          if (added.length) {
            setFresh(new Set(added));
            setTimeout(() => setFresh(new Set()), 1500);
          }
        }
        seen.current = new Set(next.map((r) => r.id));
        setRows(next);
        setError(false);
      } catch {
        if (alive) setError(true);
      }
    };
    load();
    const timer = setInterval(load, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return { rows, error, fresh };
}
