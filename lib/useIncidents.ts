"use client";

import { createClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Incident } from "./types";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/rest\/v1\/?$|\/+$/g, "");
const SB_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// One browser client for the whole app: the map remounts often, and each createClient adds another auth instance.
let browserClient: ReturnType<typeof createClient> | null = null;
const getBrowserClient = () => (browserClient ??= createClient(SB_URL!, SB_ANON!, { auth: { persistSession: false } }));

/**
 * Incidents for the map, kept live: Supabase Realtime when configured, otherwise polling every 15 s.
 * `fresh` holds ids that arrived or changed status since the page loaded (for the ripple animation).
 */
export function useIncidents(hours: number) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [fresh, setFresh] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const known = useRef<Map<string, string>>(new Map()); // id -> status
  const first = useRef(true);

  const merge = useCallback((list: Incident[]) => {
    const newFresh: Record<string, number> = {};
    for (const i of list) {
      const prev = known.current.get(i.id);
      if (!first.current && prev !== i.status) newFresh[i.id] = Date.now();
      known.current.set(i.id, i.status);
    }
    first.current = false;
    if (Object.keys(newFresh).length) setFresh((f) => ({ ...f, ...newFresh }));
    setIncidents((cur) => {
      const byId = new Map(cur.map((i) => [i.id, i]));
      for (const i of list) byId.set(i.id, i);
      return [...byId.values()].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/incidents?hours=${hours}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { incidents: Incident[] };
      merge(data.incidents);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [hours, merge]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load() only sets state after the fetch resolves
    load();
    if (SB_URL && SB_ANON) {
      const sb = getBrowserClient();
      const ch = sb
        .channel("incidents-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "incidents" }, (payload) => {
          if (payload.new && "id" in payload.new) merge([payload.new as Incident]);
        })
        .subscribe();
      return () => void sb.removeChannel(ch);
    }
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load, merge]);

  // Forget ripple markers after 12 s.
  useEffect(() => {
    if (!Object.keys(fresh).length) return;
    const timer = setTimeout(() => setFresh((f) => Object.fromEntries(Object.entries(f).filter(([, t]) => Date.now() - t < 12000))), 12500);
    return () => clearTimeout(timer);
  }, [fresh]);

  return { incidents, fresh, setFresh, loading, error, reload: load };
}
