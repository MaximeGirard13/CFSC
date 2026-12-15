-- 038 : jusqu'à 3 matchs par semaine, avec des valeurs par défaut pour les matchs 2 et 3.
-- Le match 1 garde ses réglages (match_weekday, default_kickoff, match_duration_min) et reste
-- le seul créé automatiquement. Les matchs 2 et 3 sont ajoutés par un admin (« Ajouter un match »)
-- et prennent alors leurs valeurs par défaut : [{ "weekday": 1-7, "kickoff": "HH:MM", "duration_min": 30-240 }, …]

update public.groups set max_matches_per_week = 3 where max_matches_per_week > 3;

alter table public.groups drop constraint if exists groups_max_matches_per_week_check;
alter table public.groups add constraint groups_max_matches_per_week_check
  check (max_matches_per_week between 1 and 3);

alter table public.groups add column if not exists extra_matches jsonb not null default '[]'::jsonb;
alter table public.groups drop constraint if exists groups_extra_matches_check;
alter table public.groups add constraint groups_extra_matches_check check (
  jsonb_typeof(extra_matches) = 'array' and jsonb_array_length(extra_matches) <= 2
);

grant update (extra_matches) on public.groups to authenticated;
