-- 040 : vote « Homme du match » réglable match par match (à lancer après la 039).
-- Valeur par défaut selon le rang : match 1 = groups.mvp_vote_enabled, matchs 2 et 3 = extra_matches[n].mvp_vote
-- (sinon celle du match 1). matches.mvp_vote : null = valeur par défaut, true/false = choix pour ce match.

alter table public.matches add column if not exists mvp_vote boolean;

create or replace function private.mvp_enabled(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(m.mvp_vote,
    case when m.slot > 1 then (g.extra_matches -> (m.slot - 2) ->> 'mvp_vote')::boolean end,
    g.mvp_vote_enabled)
  from matches m join groups g on g.id = m.group_id
  where m.id = mid
$$;
revoke execute on function private.mvp_enabled(uuid) from public;

-- Reprise de 037 : l'option est lue pour le match, et plus pour tout le groupe
create or replace function public.can_vote_mvp(mid uuid, voter uuid, voted uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matches m join groups g on g.id = m.group_id
    where m.id = mid and coalesce(private.mvp_enabled(m.id), false) and m.cancelled_at is null
      and voter = current_player_id(m.group_id)
      and now() >= m.scheduled_at + make_interval(mins => m.duration_min)
      and now() < private.mvp_vote_deadline(m.scheduled_at, g.timezone)
      and (select count(*) from selection_entries e join weekly_selections w on w.id = e.selection_id
           where w.match_id = m.id and e.slot_type = 'starter' and e.player_id in (voter, voted)) = 2
  )
$$;
