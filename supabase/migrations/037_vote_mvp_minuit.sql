-- Homme du match : le vote ferme à minuit le soir du match (heure du groupe), au lieu de 48 h après.
-- Le vote s'ouvre toujours à la fin du match ; seuls les 10 titulaires votent, pour un autre des 10.
-- Les votes déjà enregistrés restent ; passé minuit, ils ne peuvent plus être ajoutés ni modifiés.
create or replace function private.mvp_vote_deadline(scheduled_at timestamptz, tz text) returns timestamptz
language sql immutable set search_path = public as $$
  select ((scheduled_at at time zone tz)::date + 1)::timestamp at time zone tz
$$;

create or replace function public.can_vote_mvp(mid uuid, voter uuid, voted uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matches m join groups g on g.id = m.group_id
    where m.id = mid and g.mvp_vote_enabled and m.cancelled_at is null
      and voter = current_player_id(m.group_id)
      and now() >= m.scheduled_at + make_interval(mins => m.duration_min)
      and now() < private.mvp_vote_deadline(m.scheduled_at, g.timezone)
      and (select count(*) from selection_entries e join weekly_selections w on w.id = e.selection_id
           where w.match_id = m.id and e.slot_type = 'starter' and e.player_id in (voter, voted)) = 2
  )
$$;
