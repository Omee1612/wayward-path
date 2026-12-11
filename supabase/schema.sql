-- Vigilance schema. Run in the Supabase SQL editor (Phase 0).
-- Tables for Phases 1-3 plus the Phase 4 SOS tables, so the schema is set once.

create table if not exists sources (
  id uuid primary key,
  url text unique not null,
  kind text not null check (kind in ('news','telegram','youtube','reddit','facebook_submission','manual')),
  outlet text not null default '',
  title text not null default '',
  text text not null default '',
  published_at timestamptz not null,
  processed boolean not null default false,
  outcome text not null default 'pending' check (outcome in ('pending','incident','merged','skipped','debunked')),
  incident_id uuid,
  post_score int,
  created_at timestamptz not null default now()
);
create index if not exists sources_pending on sources (processed, published_at desc);
create index if not exists sources_incident on sources (incident_id);

create table if not exists incidents (
  id uuid primary key,
  type text not null check (type in ('snatching','robbery','assault','harassment','road_accident')),
  severity int not null,
  lat double precision not null,
  lng double precision not null,
  geo_conf real not null,
  place_text text not null default '',
  district text not null default '',
  occurred_at timestamptz not null,
  hour int,
  summary_bn text not null default '',
  summary_en text not null default '',
  source_count int not null default 1,
  news_count int not null default 0,
  social_count int not null default 0,
  authenticity_score int not null default 0,
  status text not null check (status in ('verified','likely','unverified','debunked')),
  reasons jsonb not null default '[]',
  debunk_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists incidents_time on incidents (occurred_at desc);
create index if not exists incidents_geo on incidents (lat, lng);

create table if not exists factchecks (
  id uuid primary key,
  url text unique not null,
  outlet text not null,
  title text not null,
  summary text not null default '',
  published_at timestamptz not null
);

create table if not exists confirmations (
  incident_id uuid references incidents(id) on delete cascade,
  device_id text not null,
  vote text check (vote in ('saw','false')),
  created_at timestamptz not null default now(),
  primary key (incident_id, device_id)
);

-- Phase 4 (SOS). Phone numbers never reach the server; contacts link by pressing Start on the Telegram bot.
create table if not exists contacts (
  id uuid primary key,
  link_code text not null,
  name text not null default '',
  telegram_chat_id text not null,
  unique (link_code, telegram_chat_id)
);
create table if not exists sos_events (
  id uuid primary key,
  user_id text not null,
  lat double precision, lng double precision, accuracy double precision, battery int,
  channel text not null check (channel in ('online','sms','sound_relay','queued')),
  relayed_by text,
  silent boolean not null default false,
  status text not null default 'active' check (status in ('active','resolved')),
  notified int not null default 0,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists sos_user on sos_events (user_id, created_at desc);
create table if not exists sos_locations (
  sos_id uuid references sos_events(id) on delete cascade,
  lat double precision not null, lng double precision not null,
  at timestamptz not null default now()
);
create table if not exists safewalks (
  id uuid primary key,
  user_id text not null,
  due_at timestamptz not null,
  label text not null default '',
  last_lat double precision, last_lng double precision, last_seen timestamptz,
  status text not null default 'active' check (status in ('active','checked_in','alerted')),
  created_at timestamptz not null default now()
);

-- The browser only reads incidents (anon key); all writes go through the server with the service-role key.
alter table incidents enable row level security;
drop policy if exists "public read incidents" on incidents;
create policy "public read incidents" on incidents for select using (true);
alter table sources enable row level security;
alter table factchecks enable row level security;
alter table confirmations enable row level security;
alter table contacts enable row level security;
alter table sos_events enable row level security;
alter table sos_locations enable row level security;
alter table safewalks enable row level security;

-- Live pin drops
alter publication supabase_realtime add table incidents;
