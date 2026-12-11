export type IncidentType =
  | "snatching"
  | "robbery"
  | "assault"
  | "harassment"
  | "road_accident";

export type Category = "crime" | "harassment" | "accident";

export type Status = "verified" | "likely" | "unverified" | "debunked";

export type SourceKind = "news" | "telegram" | "youtube" | "reddit" | "facebook_submission" | "manual";

export type Mode = "walk" | "motorbike" | "car";

export interface Reason {
  bn: string;
  en: string;
}

export interface Source {
  id: string;
  url: string;
  kind: SourceKind;
  outlet: string; // outlet name or account/channel
  title: string;
  text: string;
  published_at: string; // ISO
  processed: boolean;
  outcome: "pending" | "incident" | "merged" | "skipped" | "debunked";
  incident_id: string | null;
  post_score: number | null; // authenticity score for social posts
  created_at: string;
}

export interface Incident {
  id: string;
  type: IncidentType;
  severity: number; // 1-5
  lat: number;
  lng: number;
  geo_conf: number; // 0-1
  place_text: string;
  district: string;
  occurred_at: string; // ISO
  hour: number | null; // 0-23 local time, null if unknown
  summary_bn: string;
  summary_en: string;
  source_count: number;
  news_count: number;
  social_count: number;
  authenticity_score: number; // 0-100
  status: Status;
  reasons: Reason[];
  debunk_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Factcheck {
  id: string;
  url: string;
  outlet: string;
  title: string;
  summary: string;
  published_at: string;
}

/** What extraction returns for one source text. */
export interface Extracted {
  is_incident: boolean;
  type: IncidentType;
  severity: number;
  place_text: string;
  district: string;
  occurred_at: string; // ISO or ""
  summary_bn: string;
  summary_en: string;
}

export interface AuthenticityResult {
  score: number;
  status: Status;
  reasons: Reason[];
  extracted: Extracted | null;
  matches: { kind: "news" | "factcheck" | "incident"; title: string; url: string }[];
  incident_id: string | null;
}

export const CATEGORY: Record<IncidentType, Category> = {
  snatching: "crime",
  robbery: "crime",
  assault: "crime",
  harassment: "harassment",
  road_accident: "accident",
};

export const TYPE_LABEL: Record<IncidentType, Reason> = {
  snatching: { bn: "ছিনতাই", en: "Snatching" },
  robbery: { bn: "ডাকাতি", en: "Robbery" },
  assault: { bn: "হামলা/খুন", en: "Assault / murder" },
  harassment: { bn: "হয়রানি", en: "Harassment" },
  road_accident: { bn: "সড়ক দুর্ঘটনা", en: "Road accident" },
};

export const INCIDENT_TYPES = Object.keys(CATEGORY) as IncidentType[];

// ---------- Phase 4 ----------

/** A trusted contact who pressed Start on the Telegram bot. `link_code` is a hash of the user's device id. */
export interface ContactLink {
  id: string;
  link_code: string;
  name: string;
  telegram_chat_id: string;
}

export interface SosEvent {
  id: string;
  user_id: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  battery: number | null;
  channel: "online" | "sms" | "sound_relay" | "queued";
  relayed_by: string | null;
  silent: boolean;
  status: "active" | "resolved";
  notified: number;
  created_at: string;
  resolved_at: string | null;
}

export interface SosLocation {
  sos_id: string;
  lat: number;
  lng: number;
  at: string;
}

export interface Safewalk {
  id: string;
  user_id: string;
  due_at: string;
  label: string;
  last_lat: number | null;
  last_lng: number | null;
  last_seen: string | null;
  status: "active" | "checked_in" | "alerted";
  created_at: string;
}

export interface Confirmation {
  incident_id: string;
  device_id: string;
  vote: "saw" | "false";
  created_at: string;
}
