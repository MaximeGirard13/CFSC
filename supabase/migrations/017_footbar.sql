-- Stats Footbar : chaque joueur peut connecter son compte Footbar et retrouver sa séance du match.
-- Les jetons de connexion sont chiffrés par la fonction Edge « footbar » ; les stats ne sont visibles que de leur propriétaire.

create table public.footbar_connections (
  user_id uuid primary key references auth.users on delete cascade,
  footbar_user_id text,
  tokens_enc text not null,              -- jetons chiffrés (AES-GCM) : illisibles depuis l'appli
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz
);

create table public.footbar_sessions (
  user_id uuid not null references auth.users on delete cascade,
  session_id bigint not null,
  match_id uuid references public.matches on delete set null,
  start_date timestamptz not null,
  data jsonb not null,
  fetched_at timestamptz not null default now(),
  primary key (user_id, session_id)
);
create index footbar_sessions_match_idx on public.footbar_sessions (user_id, match_id);

alter table public.footbar_connections enable row level security;
alter table public.footbar_sessions enable row level security;
revoke all on public.footbar_connections, public.footbar_sessions from anon, authenticated;
-- Seules colonnes lisibles : jamais les jetons
grant select (user_id, connected_at, last_sync_at) on public.footbar_connections to authenticated;
grant select on public.footbar_sessions to authenticated;
create policy footbar_connection_own on public.footbar_connections for select to authenticated
  using (user_id = auth.uid());
create policy footbar_session_own on public.footbar_sessions for select to authenticated
  using (user_id = auth.uid());

-- Déconnexion : supprime la connexion et toutes les stats importées (droit à l'effacement)
create function public.disconnect_footbar() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from footbar_sessions where user_id = auth.uid();
  delete from footbar_connections where user_id = auth.uid();
end
$$;
revoke execute on function public.disconnect_footbar() from public, anon;
grant execute on function public.disconnect_footbar() to authenticated;
