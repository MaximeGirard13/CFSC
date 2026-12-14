-- Vidéos des matchs : les administrateurs rattachent à chaque match les liens des vidéos
-- (une vidéo par caméra et par partie), et le dossier de partage du club au groupe.
-- Les vidéos elles-mêmes restent sur le serveur du club : l'appli ne stocke que les liens,
-- visibles des seuls membres du groupe (droit à l'image : jamais publics).

alter table public.groups add column video_share_url text
  check (video_share_url is null or video_share_url ~ '^https://');
grant update (video_share_url) on public.groups to authenticated;

create table public.match_videos (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 80),
  url text not null check (url ~ '^https://' and length(url) <= 2000),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);
create index match_videos_match_idx on public.match_videos (match_id, position);

alter table public.match_videos enable row level security;
revoke all on public.match_videos from anon;
create policy match_videos_read on public.match_videos for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy match_videos_write on public.match_videos for all to authenticated
  using (is_admin(match_group_id(match_id))) with check (is_admin(match_group_id(match_id)));

alter publication supabase_realtime add table public.match_videos;
