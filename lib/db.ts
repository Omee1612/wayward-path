import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Confirmation, ContactLink, Factcheck, Incident, IncidentType, Safewalk, SosEvent, SosLocation, Source, Status } from "./types.ts";

/**
 * Data layer. Uses Supabase when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set,
 * otherwise a local JSON file so the app runs with zero setup.
 * shortcut: the file store rewrites the whole file per write and has no locking — dev only, use Supabase for deploys.
 */

interface Store {
  sources: Source[];
  incidents: Incident[];
  factchecks: Factcheck[];
  contacts?: ContactLink[];
  sos_events?: SosEvent[];
  sos_locations?: SosLocation[];
  safewalks?: Safewalk[];
  confirmations?: Confirmation[];
}

// Accept the "API URL" as copied from the dashboard (…supabase.co/rest/v1/) as well as the bare project URL.
const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL)?.replace(/\/rest\/v1\/?$|\/+$/g, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const sb: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;

export const usingSupabase = !!sb;

const FILE = path.join(process.cwd(), "data", "local-db.json");

function load(): Store {
  if (!existsSync(FILE)) return { sources: [], incidents: [], factchecks: [] };
  return JSON.parse(readFileSync(FILE, "utf8"));
}
function save(s: Store) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(s));
}

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const nowIso = () => new Date().toISOString();

// ---------- sources ----------

export async function sourceExists(url: string): Promise<boolean> {
  if (sb) return (must(await sb.from("sources").select("id").eq("url", url).limit(1)) as unknown[]).length > 0;
  return load().sources.some((s) => s.url === url);
}

export async function getSourceByUrl(url: string): Promise<Source | null> {
  if (sb) return (must(await sb.from("sources").select("*").eq("url", url).limit(1)) as Source[])[0] ?? null;
  return load().sources.find((s) => s.url === url) ?? null;
}

export async function insertSource(s: Omit<Source, "id" | "created_at" | "processed" | "outcome" | "incident_id" | "post_score">): Promise<Source> {
  const row: Source = { ...s, id: crypto.randomUUID(), created_at: nowIso(), processed: false, outcome: "pending", incident_id: null, post_score: null };
  if (sb) {
    must(await sb.from("sources").insert(row));
    return row;
  }
  const st = load();
  st.sources.push(row);
  save(st);
  return row;
}

export async function updateSource(id: string, patch: Partial<Source>) {
  if (sb) return void must(await sb.from("sources").update(patch).eq("id", id));
  const st = load();
  const s = st.sources.find((x) => x.id === id);
  if (s) Object.assign(s, patch);
  save(st);
}

export async function pendingSources(limit: number): Promise<Source[]> {
  if (sb) return must(await sb.from("sources").select("*").eq("processed", false).order("published_at", { ascending: false }).limit(limit));
  return load()
    .sources.filter((s) => !s.processed)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, limit);
}

export async function recentSources(limit: number): Promise<Source[]> {
  if (sb) return must(await sb.from("sources").select("*").eq("processed", true).neq("outcome", "skipped").order("published_at", { ascending: false }).limit(limit));
  return load()
    .sources.filter((s) => s.processed && s.outcome !== "skipped")
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, limit);
}

/** Many incidents in one round-trip (the feed needs ~30; one query each took seconds against a remote database). */
export async function getIncidents(ids: string[]): Promise<Incident[]> {
  if (!ids.length) return [];
  if (sb) return must(await sb.from("incidents").select("*").in("id", ids));
  const want = new Set(ids);
  return load().incidents.filter((i) => want.has(i.id));
}

export async function sourcesForIncident(incidentId: string): Promise<Source[]> {
  if (sb) return must(await sb.from("sources").select("*").eq("incident_id", incidentId).order("published_at"));
  return load().sources.filter((s) => s.incident_id === incidentId);
}

// ---------- incidents ----------

export async function insertIncident(i: Omit<Incident, "id" | "created_at" | "updated_at">): Promise<Incident> {
  const row: Incident = { ...i, id: crypto.randomUUID(), created_at: nowIso(), updated_at: nowIso() };
  if (sb) {
    must(await sb.from("incidents").insert(row));
    return row;
  }
  const st = load();
  st.incidents.push(row);
  save(st);
  return row;
}

export async function updateIncident(id: string, patch: Partial<Incident>) {
  const p = { ...patch, updated_at: nowIso() };
  if (sb) return void must(await sb.from("incidents").update(p).eq("id", id));
  const st = load();
  const i = st.incidents.find((x) => x.id === id);
  if (i) Object.assign(i, p);
  save(st);
}

export async function getIncident(id: string): Promise<Incident | null> {
  if (sb) return (must(await sb.from("incidents").select("*").eq("id", id).limit(1)) as Incident[])[0] ?? null;
  return load().incidents.find((i) => i.id === id) ?? null;
}

export interface IncidentQuery {
  sinceHours?: number;
  bbox?: { s: number; w: number; n: number; e: number };
  type?: IncidentType;
  from?: string; // occurred_at range
  to?: string;
  statuses?: Status[];
  limit?: number;
}

export async function listIncidents(q: IncidentQuery = {}): Promise<Incident[]> {
  const since = q.sinceHours ? new Date(Date.now() - q.sinceHours * 3600000).toISOString() : q.from;
  if (sb) {
    let query = sb.from("incidents").select("*");
    if (since) query = query.gte("occurred_at", since);
    if (q.to) query = query.lte("occurred_at", q.to);
    if (q.type) query = query.eq("type", q.type);
    if (q.statuses) query = query.in("status", q.statuses);
    if (q.bbox) query = query.gte("lat", q.bbox.s).lte("lat", q.bbox.n).gte("lng", q.bbox.w).lte("lng", q.bbox.e);
    return must(await query.order("occurred_at", { ascending: false }).limit(q.limit ?? 2000));
  }
  return load()
    .incidents.filter(
      (i) =>
        (!since || i.occurred_at >= since) &&
        (!q.to || i.occurred_at <= q.to) &&
        (!q.type || i.type === q.type) &&
        (!q.statuses || q.statuses.includes(i.status)) &&
        (!q.bbox || (i.lat >= q.bbox.s && i.lat <= q.bbox.n && i.lng >= q.bbox.w && i.lng <= q.bbox.e)),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, q.limit ?? 2000);
}

// ---------- fact-checks ----------

export async function upsertFactcheck(f: Omit<Factcheck, "id">): Promise<boolean> {
  if (sb) {
    const exists = (must(await sb.from("factchecks").select("id").eq("url", f.url).limit(1)) as unknown[]).length > 0;
    if (exists) return false;
    must(await sb.from("factchecks").insert({ ...f, id: crypto.randomUUID() }));
    return true;
  }
  const st = load();
  if (st.factchecks.some((x) => x.url === f.url)) return false;
  st.factchecks.push({ ...f, id: crypto.randomUUID() });
  save(st);
  return true;
}

export async function listFactchecks(limit: number): Promise<Factcheck[]> {
  if (sb) return must(await sb.from("factchecks").select("*").order("published_at", { ascending: false }).limit(limit));
  return load()
    .factchecks.sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, limit);
}

export async function counts() {
  if (sb) {
    const c = async (t: string) => (await sb.from(t).select("*", { count: "exact", head: true })).count ?? 0;
    return { incidents: await c("incidents"), sources: await c("sources"), factchecks: await c("factchecks") };
  }
  const st = load();
  return { incidents: st.incidents.length, sources: st.sources.length, factchecks: st.factchecks.length };
}

// ---------- Phase 4: SOS, contacts, safe-walk ----------

type Table = "contacts" | "sos_events" | "sos_locations" | "safewalks" | "confirmations";

async function insertRow<T extends object>(table: Table, row: T): Promise<T> {
  if (sb) {
    must(await sb.from(table).insert(row));
    return row;
  }
  const st = load();
  ((st[table] ??= []) as T[]).push(row);
  save(st);
  return row;
}

async function selectRows<T>(table: Table, match: Partial<Record<string, string>>): Promise<T[]> {
  if (sb) {
    let q = sb.from(table).select("*");
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v!);
    return must(await q);
  }
  return ((load()[table] ?? []) as unknown as Record<string, unknown>[]).filter((r) => Object.entries(match).every(([k, v]) => r[k] === v)) as T[];
}

async function updateRows(table: Table, match: Record<string, string>, patch: object) {
  if (sb) {
    let q = sb.from(table).update(patch);
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
    return void must(await q);
  }
  const st = load();
  for (const r of (st[table] ?? []) as unknown as Record<string, unknown>[]) if (Object.entries(match).every(([k, v]) => r[k] === v)) Object.assign(r, patch);
  save(st);
}

export async function upsertContactLink(c: Omit<ContactLink, "id">) {
  const existing = await selectRows<ContactLink>("contacts", { link_code: c.link_code, telegram_chat_id: c.telegram_chat_id });
  if (!existing.length) await insertRow("contacts", { ...c, id: crypto.randomUUID() });
}
export const contactLinks = (link_code: string) => selectRows<ContactLink>("contacts", { link_code });

export const insertSos = (e: SosEvent) => insertRow("sos_events", e);
export const getSos = async (id: string) => (await selectRows<SosEvent>("sos_events", { id }))[0] ?? null;
export const updateSos = (id: string, patch: Partial<SosEvent>) => updateRows("sos_events", { id }, patch);
export const addSosLocation = (l: SosLocation) => insertRow("sos_locations", l);
export async function sosTrail(sos_id: string): Promise<SosLocation[]> {
  return (await selectRows<SosLocation>("sos_locations", { sos_id })).sort((a, b) => a.at.localeCompare(b.at));
}
export async function recentSosFor(user_id: string, sinceMs: number): Promise<SosEvent[]> {
  const since = new Date(Date.now() - sinceMs).toISOString();
  return (await selectRows<SosEvent>("sos_events", { user_id })).filter((e) => e.created_at >= since);
}

export const insertSafewalk = (w: Safewalk) => insertRow("safewalks", w);
export const getSafewalk = async (id: string) => (await selectRows<Safewalk>("safewalks", { id }))[0] ?? null;
export const updateSafewalk = (id: string, patch: Partial<Safewalk>) => updateRows("safewalks", { id }, patch);
export async function overdueSafewalks(): Promise<Safewalk[]> {
  const now = new Date().toISOString();
  return (await selectRows<Safewalk>("safewalks", { status: "active" })).filter((w) => w.due_at < now);
}

export async function addConfirmation(c: Confirmation): Promise<boolean> {
  const dup = await selectRows<Confirmation>("confirmations", { incident_id: c.incident_id, device_id: c.device_id });
  if (dup.length) return false;
  await insertRow("confirmations", c);
  return true;
}
export const confirmationsFor = (incident_id: string) => selectRows<Confirmation>("confirmations", { incident_id });
