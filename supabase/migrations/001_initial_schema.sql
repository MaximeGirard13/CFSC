-- Five du Mercredi — schéma relationnel (multi-groupes)

create schema if not exists private; -- non exposé par l'API

create type public.player_position as enum ('Gardien', 'Défenseur', 'Milieu', 'Attaquant', 'Polyvalent');
create type public.availability_status as enum ('available', 'unavailable');
create type public.availability_mode as enum ('default', 'all', 'players');
create type public.request_status as enum ('pending', 'approved', 'rejected');
create type public.slot_type as enum ('starter', 'substitute');
create type public.notification_type as enum ('match_rescheduled', 'selection_published', 'composition_final');

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  venue_name text not null default '',
  venue_address text not null default '',
  venue_lat double precision not null default 0,
  venue_lon double precision not null default 0,
  match_weekday smallint not null default 3 check (match_weekday between 1 and 7),
  default_kickoff time not null default '19:30',
  match_duration_min integer not null default 60 check (match_duration_min between 30 and 240),
  max_matches_per_week smallint not null default 1 check (max_matches_per_week between 1 and 7),
  mvp_vote_enabled boolean not null default false,
  default_open_weekday smallint not null default 1 check (default_open_weekday between 1 and 7),
  default_open_time time not null default '08:00',
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  timezone text not null default 'Europe/Paris',
  is_default boolean not null default false,
  roster_version bigint not null default 0, -- signal temps réel quand l'effectif change
  created_at timestamptz not null default now()
);
create unique index groups_single_default on public.groups (is_default) where is_default;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid references auth.users on delete set null,
  email text,
  first_name text not null check (length(trim(first_name)) between 1 and 60),
  nickname text,
  position public.player_position not null default 'Polyvalent',
  birth_date date,
  phone text,
  home_address text,
  home_lat double precision,
  home_lon double precision,
  is_admin boolean not null default false,
  is_protected_default boolean not null default false,
  is_long_absent boolean not null default false,
  long_absent_since date,
  long_absent_until date,
  is_injured boolean not null default false,
  injured_since date,
  injured_until date,
  share_contact_with_group boolean not null default false,
  allow_external_geocoding boolean not null default false,
  notification_prefs jsonb not null default
    '{"match_rescheduled":{"push":true,"email":false},"selection_published":{"push":true,"email":false},"composition_final":{"push":true,"email":false}}',
  notifications_read_at timestamptz not null default now(),
  gdpr_consent_at timestamptz,
  anonymized_at timestamptz,
  deleted_at timestamptz,
  deleted_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, email),
  unique (group_id, user_id)
);
create index players_user_idx on public.players (user_id);

create table public.account_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  email text not null,
  first_name text not null default '',
  nickname text,
  birth_date date,
  position public.player_position not null default 'Polyvalent',
  gdpr_consent_at timestamptz,
  status public.request_status not null default 'pending',
  reviewed_by uuid references public.players on delete set null,
  reviewed_at timestamptz,
  player_id uuid references public.players on delete set null,
  created_at timestamptz not null default now()
);
create unique index account_requests_one_pending
  on public.account_requests (group_id, user_id) where status = 'pending';

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  week_key date not null check (extract(isodow from week_key) = 3), -- mercredi de la semaine
  scheduled_at timestamptz not null,
  duration_min integer not null default 60 check (duration_min between 30 and 240),
  availability_mode public.availability_mode not null default 'default',
  availability_opens_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index matches_group_week_idx on public.matches (group_id, week_key);

create table public.match_early_access (
  match_id uuid not null references public.matches on delete cascade,
  player_id uuid not null references public.players on delete cascade,
  primary key (match_id, player_id)
);

create table public.availabilities (
  match_id uuid not null references public.matches on delete cascade,
  player_id uuid not null references public.players on delete cascade,
  status public.availability_status not null,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (match_id, player_id)
);

create table public.weekly_selections (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches on delete cascade,
  published_at timestamptz not null default now(),
  published_by uuid references public.players on delete set null
);

create table public.selection_entries (
  id uuid primary key default gen_random_uuid(),
  selection_id uuid not null references public.weekly_selections on delete cascade,
  slot_type public.slot_type not null,
  rank integer not null check (rank >= 1),
  player_id uuid references public.players on delete cascade,
  guest_name text,
  check ((player_id is null) <> (guest_name is null)),
  check (guest_name is null or slot_type = 'starter'), -- un invité n'est jamais remplaçant
  check (slot_type = 'substitute' or rank <= 10),
  unique (selection_id, player_id)
);

create table public.compositions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches on delete cascade,
  title text not null,
  author_player_id uuid references public.players on delete set null,
  team_turquoise jsonb not null,
  team_noire jsonb not null,
  signature text not null,
  selection_signature text not null,
  is_final boolean not null default false,
  created_at timestamptz not null default now(),
  unique (match_id, signature)
);
create unique index compositions_one_final on public.compositions (match_id) where is_final;

create table public.composition_votes (
  composition_id uuid not null references public.compositions on delete cascade,
  player_id uuid not null references public.players on delete cascade,
  created_at timestamptz not null default now(),
  primary key (composition_id, player_id)
);

create table public.composition_history (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  match_id uuid not null unique references public.matches on delete cascade,
  week_key date not null,
  played_at timestamptz not null,
  title text not null,
  turquoise jsonb not null, -- instantané [{key, name}]
  noire jsonb not null,
  score_turquoise smallint check (score_turquoise between 0 and 99),
  score_noire smallint check (score_noire between 0 and 99),
  author_player_id uuid references public.players on delete set null,
  author_name text not null,
  voters jsonb not null default '[]',
  archived_by uuid references public.players on delete set null,
  archived_at timestamptz not null default now()
);

create table public.mvp_votes (
  match_id uuid not null references public.matches on delete cascade,
  voter_player_id uuid not null references public.players on delete cascade,
  voted_player_id uuid not null references public.players on delete cascade,
  created_at timestamptz not null default now(),
  primary key (match_id, voter_player_id),
  check (voter_player_id <> voted_player_id)
);

create table public.notifications_feed (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  match_id uuid references public.matches on delete cascade,
  type public.notification_type not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create index notifications_group_idx on public.notifications_feed (group_id, created_at desc);

create table public.gdpr_audit_logs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups on delete cascade,
  actor_hash text,
  action text not null,
  target_hash text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table private.audit_salt (salt text not null);
insert into private.audit_salt values (gen_random_uuid()::text);
