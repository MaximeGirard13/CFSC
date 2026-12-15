-- 044 : les matchs 2 et 3 réglés dans Administration › Réglages sont créés automatiquement chaque semaine,
-- comme le match 1, dans la limite de « Nombre de matchs max / semaine » (seulement s'ils sont réglés).
--
-- - Un match 2 ou 3 n'est créé que si l'ouverture de ses dispos est encore à venir : jamais d'annonce
--   immédiate à tout le groupe juste parce qu'un réglage a changé.
-- - Un match annulé n'est jamais recréé (il garde sa place).
-- - Baisser le maximum, ou changer le jour/l'heure d'un match 2 ou 3, supprime les matchs 2/3 à venir encore
--   vierges (dispos pas annoncées, aucune réponse, aucune sélection ni compo), puis recrée ceux qui manquent.
-- - Seul le match 1 peut être rétabli après une annulation.

-- Crée les matchs par défaut (1 à 3) qui manquent dans une semaine
create or replace function private.ensure_slot_matches(p_group_id uuid, p_week date) returns integer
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
    continue when s > 1 and private.slot_opening(g.id, kickoff_at, s::smallint) <= now();
    insert into matches (group_id, week_key, scheduled_at, duration_min, slot)
    values (g.id, p_week, kickoff_at, coalesce((e ->> 'duration_min')::integer, g.match_duration_min), s);
    created := created + 1;
  end loop;
  return created;
end
$$;
revoke execute on function private.ensure_slot_matches(uuid, date) from public;

-- Appelé par l'appli quand on ouvre une semaine à venir
create or replace function public.ensure_week_matches(p_group_id uuid, p_week_key date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_approved_member(p_group_id) then raise exception 'Accès refusé'; end if;
  perform 1 from groups where id = p_group_id for update;
  perform private.ensure_slot_matches(p_group_id, p_week_key);
end
$$;

-- Tâche planifiée (reprise de 029) : crée les matchs de la semaine à venir, puis annonce
create or replace function private.availability_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  today date;
  week date;
begin
  for g in select * from groups loop
    begin
      today := (now() at time zone g.timezone)::date;
      week := today + (3 - extract(isodow from today)::integer); -- la clé d'une semaine est son mercredi
      perform private.ensure_slot_matches(g.id, week);
      perform private.ensure_slot_matches(g.id, week + 7);
    exception when others then
      raise warning 'annonce-dispos : matchs de la semaine non créés pour le groupe % (%)', g.id, sqlerrm;
    end;
  end loop;
  return private.announce_open_availability();
end
$$;

-- Réglages des matchs changés : retire les matchs 2/3 vierges qui ne correspondent plus, puis complète
create or replace function private.sync_slot_matches() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  w date;
  this_week date;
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

    this_week := (now() at time zone new.timezone)::date;
    this_week := this_week + (3 - extract(isodow from this_week)::integer);
    -- Toutes les semaines déjà préparées (au moins la semaine en cours et la suivante)
    for w in
      select distinct week_key from matches where group_id = new.id and week_key >= this_week
      union select this_week union select this_week + 7
    loop
      perform private.ensure_slot_matches(new.id, w);
    end loop;
  exception when others then
    -- Réglages incohérents (fuseau inconnu…) : on enregistre quand même, la tâche planifiée réessaiera
    raise warning 'matchs 2/3 non synchronisés pour le groupe % (%)', new.id, sqlerrm;
  end;
  return null;
end
$$;
revoke execute on function private.sync_slot_matches() from public;

drop trigger if exists groups_sync_slot_matches on public.groups;
create trigger groups_sync_slot_matches
  after update of max_matches_per_week, extra_matches, match_weekday, default_kickoff, timezone
  on public.groups for each row execute function private.sync_slot_matches();

-- Seul le match 1 se rétablit : un match 2 ou 3 annulé le reste
create or replace function private.guard_restore_slot() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.cancelled_at is not null and new.cancelled_at is null and old.slot > 1 then
    raise exception 'Seul le match 1 peut être rétabli';
  end if;
  return new;
end
$$;
drop trigger if exists matches_guard_restore_slot on public.matches;
create trigger matches_guard_restore_slot before update of cancelled_at on public.matches
  for each row execute function private.guard_restore_slot();

-- Rattrapage : crée tout de suite les matchs 2/3 des semaines déjà préparées
do $$
declare
  g groups;
  w date;
begin
  for g in select * from groups where max_matches_per_week > 1 loop
    for w in select distinct week_key from matches where group_id = g.id and scheduled_at > now() loop
      perform private.ensure_slot_matches(g.id, w);
    end loop;
  end loop;
end
$$;
