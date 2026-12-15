-- 046 : un match 2 ou 3 retiré puis remis dans Administration › Réglages revient actif.
-- Ses matchs annulés à venir (semaine en cours et suivantes) sont effacés et recréés actifs ; la semaine
-- en cours est recréée même si l'ouverture de ses dispos est déjà passée (le groupe est alors prévenu).
-- Sans ce retrait/remise, un match 2/3 annulé reste annulé (il ne se rétablit pas).

drop function if exists private.ensure_slot_matches(uuid, date);
create or replace function private.ensure_slot_matches(p_group_id uuid, p_week date, p_open_slots integer[] default '{}')
returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  s integer;
  e jsonb;
  wd integer;
  kickoff_at timestamptz;
  created integer := 0;
begin
  select * into g from groups where id = p_group_id;
  if g.id is null or p_week > current_date + 120 then return 0; end if;
  for s in 1 .. least(greatest(coalesce(g.max_matches_per_week, 1), 1), 3) loop
    e := case when s > 1 then g.extra_matches -> (s - 2) end;
    continue when s > 1 and (e is null or jsonb_typeof(e) <> 'object');  -- match 2/3 pas réglé
    wd := coalesce((e ->> 'weekday')::integer, ((g.match_weekday - 1 + s - 1) % 7) + 1);
    kickoff_at := ((p_week - 3 + wd) + coalesce((e ->> 'kickoff')::time, g.default_kickoff)) at time zone g.timezone;
    continue when kickoff_at <= now();
    -- Ce rang existe déjà cette semaine (même annulé), ou un autre match occupe déjà cet horaire
    continue when exists (select 1 from matches m where m.group_id = g.id and m.week_key = p_week
                          and (m.slot = s or m.scheduled_at = kickoff_at));
    -- Match 1 : comme avant, seulement si la semaine n'a encore aucun match
    continue when s = 1 and exists (select 1 from matches m where m.group_id = g.id and m.week_key = p_week);
    -- Pas d'annonce immédiate, sauf pour un match 2/3 que l'admin vient de remettre dans Réglages
    continue when s > 1 and not s = any (p_open_slots) and private.slot_opening(g.id, kickoff_at, s::smallint) <= now();
    insert into matches (group_id, week_key, scheduled_at, duration_min, slot)
    values (g.id, p_week, kickoff_at, coalesce((e ->> 'duration_min')::integer, g.match_duration_min), s);
    created := created + 1;
  end loop;
  return created;
end
$$;
revoke execute on function private.ensure_slot_matches(uuid, date, integer[]) from public;

create or replace function private.sync_slot_matches() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  w date;
  this_week date;
  s integer;
  reopened integer[] := '{}';
begin
  begin
    delete from matches m
    where m.group_id = new.id and m.slot > 1 and m.scheduled_at > now() and m.cancelled_at is null
      and m.availability_announced_at is null
      and not exists (select 1 from availabilities a where a.match_id = m.id)
      and not exists (select 1 from weekly_selections s where s.match_id = m.id)
      and not exists (select 1 from selection_drafts d where d.match_id = m.id)
      and not exists (select 1 from compositions c where c.match_id = m.id)
      and not exists (select 1 from match_early_access x where x.match_id = m.id)
      and (m.slot > least(new.max_matches_per_week, 3)
           or new.extra_matches -> (m.slot - 2) is null
           or m.scheduled_at is distinct from (
             ((m.week_key - 3 + coalesce((new.extra_matches -> (m.slot - 2) ->> 'weekday')::integer,
                                         ((new.match_weekday - 1 + m.slot - 1) % 7) + 1))
              + coalesce((new.extra_matches -> (m.slot - 2) ->> 'kickoff')::time, new.default_kickoff))
             at time zone new.timezone));

    -- Match 2/3 remis dans Réglages (retiré avant) : ses matchs annulés à venir sont effacés puis recréés actifs,
    -- y compris cette semaine même si l'ouverture des dispos est passée
    for s in 2 .. 3 loop
      if s <= least(new.max_matches_per_week, 3) and jsonb_typeof(new.extra_matches -> (s - 2)) = 'object'
         and not (s <= least(old.max_matches_per_week, 3) and jsonb_typeof(old.extra_matches -> (s - 2)) = 'object') then
        delete from matches m
        where m.group_id = new.id and m.slot = s and m.scheduled_at > now() and m.cancelled_at is not null
          and not exists (select 1 from composition_history h where h.match_id = m.id)
          and not exists (select 1 from match_videos v where v.match_id = m.id)
          and not exists (select 1 from footbar_sessions f where f.match_id = m.id);
        reopened := reopened || s;
      end if;
    end loop;

    this_week := (now() at time zone new.timezone)::date;
    this_week := this_week + (3 - extract(isodow from this_week)::integer);
    -- Toutes les semaines déjà préparées (au moins la semaine en cours et la suivante)
    for w in
      select distinct week_key from matches where group_id = new.id and week_key >= this_week
      union select this_week union select this_week + 7
    loop
      perform private.ensure_slot_matches(new.id, w, reopened);
    end loop;
  exception when others then
    -- Réglages incohérents (fuseau inconnu…) : on enregistre quand même, la tâche planifiée réessaiera
    raise warning 'matchs 2/3 non synchronisés pour le groupe % (%)', new.id, sqlerrm;
  end;
  return null;
end
$$;
revoke execute on function private.sync_slot_matches() from public;
