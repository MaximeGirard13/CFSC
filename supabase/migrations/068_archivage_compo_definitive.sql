-- Archivage dans l'Historique : seulement la compo définitive, et une seule fois par match (Max, 17/12)
--  1. archive_composition refuse une compo qui n'est pas la compo définitive (is_final),
--     et refuse un match déjà présent dans l'Historique. Si un administrateur retire le match de
--     l'Historique (suppression de la carte), l'archivage redevient possible.
--  2. Le rappel « Match terminé : pense à l'archiver » suit la même règle : pas de rappel sans
--     compo définitive (le match déjà archivé était déjà exclu).
-- Aucune donnée modifiée.

create or replace function public.archive_composition(
  p_composition_id uuid, p_score_turquoise smallint default null, p_score_noire smallint default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.cancelled_at is not null or now() < m.scheduled_at + make_interval(mins => m.duration_min) then
    raise exception 'Archivage possible uniquement une fois le match joué';
  end if;
  if not c.is_final then
    raise exception 'Seule la compo définitive peut être archivée';
  end if;
  if exists (select 1 from composition_history where match_id = m.id) then
    raise exception 'Ce match est déjà dans l''Historique';
  end if;

  insert into composition_history (group_id, match_id, week_key, played_at, title, turquoise, noire,
    score_turquoise, score_noire, author_player_id, author_name, voters, archived_by)
  values (m.group_id, m.id, m.week_key, m.scheduled_at, c.title,
    private.team_snapshot(c.team_turquoise), private.team_snapshot(c.team_noire),
    p_score_turquoise, p_score_noire, c.author_player_id,
    coalesce((select first_name from players where id = c.author_player_id),
             case when c.is_system then 'le système' else 'Joueur anonymisé' end),
    coalesce((select jsonb_agg(jsonb_build_object('key', p.id, 'name', coalesce(p.nickname, p.first_name)))
              from composition_votes v join players p on p.id = v.player_id where v.composition_id = c.id), '[]'),
    current_player_id(m.group_id));
end
$$;

-- Matchs terminés depuis moins de 3 h, avec une compo définitive, pas encore archivés : un rappel aux admins
create or replace function private.remind_archive() returns integer
language plpgsql security definer set search_path = public as $$
declare
  m record;
  admins uuid[];
  sent integer := 0;
begin
  for m in
    select mt.id, mt.group_id from matches mt join groups g on g.id = mt.group_id
    where mt.cancelled_at is null and g.deletion_scheduled_for is null
      and mt.scheduled_at + make_interval(mins => mt.duration_min) <= now()
      and mt.scheduled_at + make_interval(mins => mt.duration_min) > now() - interval '3 hours'
      and exists (select 1 from compositions c where c.match_id = mt.id and c.is_final)
      and not exists (select 1 from composition_history h where h.match_id = mt.id)
      and not exists (select 1 from private.archive_reminders r where r.match_id = mt.id)
  loop
    insert into private.archive_reminders (match_id) values (m.id) on conflict do nothing;
    select coalesce(array_agg(id order by id), '{}') into admins from players
      where group_id = m.group_id and is_admin and deleted_at is null and anonymized_at is null;
    if cardinality(admins) = 0 then continue; end if;
    insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
      values (m.group_id, m.id, 'archive_reminder',
              jsonb_build_object('mvp', coalesce(private.mvp_enabled(m.id), false)), admins);
    sent := sent + 1;
  end loop;
  return sent;
end
$$;
revoke execute on function private.remind_archive() from public, anon, authenticated;

select private.record_migration(68);
