-- Triggers métier

-- Protection des colonnes sensibles. SECURITY INVOKER : current_user vaut 'authenticated'
-- pour un appel direct du client, et le propriétaire à l'intérieur d'une RPC de confiance.
create function public.guard_player() returns trigger
language plpgsql set search_path = public as $$
declare
  client boolean := current_user in ('authenticated', 'anon');
begin
  new.email := nullif(lower(trim(new.email)), '');
  new.first_name := trim(new.first_name);
  new.updated_at := now();

  if tg_op = 'INSERT' then
    if client and (new.is_protected_default or new.user_id is not null) then
      raise exception 'Champ réservé au système';
    end if;
  else
    if client then
      if new.group_id <> old.group_id or new.user_id is distinct from old.user_id
         or new.is_protected_default <> old.is_protected_default
         or new.anonymized_at is distinct from old.anonymized_at
         or new.deleted_at is distinct from old.deleted_at
         or new.deleted_reason is distinct from old.deleted_reason then
        raise exception 'Champ réservé au système';
      end if;
      if (new.is_admin <> old.is_admin or new.email is distinct from old.email)
         and not is_admin(old.group_id) then
        raise exception 'Réservé aux administrateurs';
      end if;
      if old.is_protected_default and new.email is distinct from old.email then
        raise exception 'L''email de l''administrateur principal est verrouillé';
      end if;
    end if;
    if old.is_protected_default and (not new.is_admin or new.deleted_at is not null or new.anonymized_at is not null) then
      raise exception 'L''administrateur principal est protégé';
    end if;
    -- Changement d'email : l'ancien compte perd l'accès à la fiche
    if new.email is distinct from old.email then
      new.user_id := null;
    end if;
  end if;

  if new.is_long_absent then
    new.long_absent_since := coalesce(new.long_absent_since, current_date);
  else
    new.long_absent_since := null;
    new.long_absent_until := null;
  end if;
  if new.is_injured then
    new.injured_since := coalesce(new.injured_since, current_date);
  else
    new.injured_since := null;
    new.injured_until := null;
  end if;
  return new;
end
$$;

create trigger players_guard before insert or update on public.players
  for each row execute function public.guard_player();

-- Retire un joueur des sélections futures concernées et promeut le 1er remplaçant
create function private.remove_from_future_selections(pid uuid, from_day date, to_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  e record;
  promoted uuid;
begin
  for e in
    select s.id, s.selection_id, s.slot_type, s.rank
    from selection_entries s
    join weekly_selections w on w.id = s.selection_id
    join matches m on m.id = w.match_id
    join groups g on g.id = m.group_id
    where s.player_id = pid and m.scheduled_at > now()
      and (m.scheduled_at at time zone g.timezone)::date >= coalesce(from_day, '-infinity'::date)
      and (m.scheduled_at at time zone g.timezone)::date <= coalesce(to_day, 'infinity'::date)
  loop
    delete from selection_entries where id = e.id;
    if e.slot_type = 'starter' then
      select id into promoted from selection_entries
        where selection_id = e.selection_id and slot_type = 'substitute' order by rank limit 1;
      if promoted is not null then
        update selection_entries set slot_type = 'starter', rank = e.rank where id = promoted;
      end if;
    end if;
    with ordered as (
      select id, row_number() over (order by rank) as position
      from selection_entries where selection_id = e.selection_id and slot_type = 'substitute'
    )
    update selection_entries s set rank = o.position from ordered o where s.id = o.id;
  end loop;
end
$$;

create function private.after_player_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gid uuid := coalesce(new.group_id, old.group_id);
  linked uuid;
begin
  if tg_op = 'UPDATE' then
    if new.is_long_absent and (not old.is_long_absent or new.long_absent_until is distinct from old.long_absent_until) then
      perform private.remove_from_future_selections(new.id, new.long_absent_since, new.long_absent_until);
    end if;
    if new.is_injured and (not old.is_injured or new.injured_until is distinct from old.injured_until) then
      perform private.remove_from_future_selections(new.id, new.injured_since, new.injured_until);
    end if;
    if new.is_admin <> old.is_admin then
      perform private.log_audit(gid, case when new.is_admin then 'admin_granted' else 'admin_revoked' end, new.id);
    end if;
  end if;

  -- Jamais zéro administrateur actif
  if tg_op <> 'INSERT' and old.is_admin and old.deleted_at is null
     and exists (select 1 from groups where id = gid)
     and not exists (select 1 from players where group_id = gid and is_admin and deleted_at is null) then
    raise exception 'Le groupe doit conserver au moins un administrateur';
  end if;

  -- Email ajouté ou modifié par un admin : rattacher un compte déjà inscrit
  if tg_op <> 'DELETE' and new.email is not null and new.user_id is null and new.deleted_at is null then
    select id into linked from auth.users where lower(email) = new.email and email_confirmed_at is not null;
    if linked is not null then
      perform private.link_auth_user(linked);
    end if;
  end if;

  update groups set roster_version = roster_version + 1 where id = gid;
  return null;
end
$$;

-- pg_trigger_depth évite la récursion lors du rattachement automatique
create trigger players_after_insert_delete after insert or delete on public.players
  for each row execute function private.after_player_change();
create trigger players_after_update after update on public.players
  for each row when (pg_trigger_depth() < 2) execute function private.after_player_change();

create function public.guard_match() returns trigger
language plpgsql set search_path = public as $$
declare
  g record;
  local_day date;
  client boolean := current_user in ('authenticated', 'anon');
begin
  select timezone, max_matches_per_week, default_open_weekday, default_open_time
    into g from groups where id = new.group_id;

  local_day := (new.scheduled_at at time zone g.timezone)::date;
  if local_day < new.week_key - 2 or local_day > new.week_key + 4 then
    raise exception 'Le match doit rester dans la même semaine (lundi à dimanche)';
  end if;

  if tg_op = 'UPDATE' and (new.scheduled_at <> old.scheduled_at or new.week_key <> old.week_key
      or new.duration_min <> old.duration_min or new.group_id <> old.group_id
      or new.cancelled_at is distinct from old.cancelled_at) then
    if old.scheduled_at <= now() then
      raise exception 'Match passé : date et heure verrouillées';
    end if;
  end if;
  if client and (tg_op = 'INSERT' or new.scheduled_at <> old.scheduled_at) and new.scheduled_at <= now() then
    raise exception 'La date du match doit être dans le futur';
  end if;

  if new.cancelled_at is null and (tg_op = 'INSERT' or old.cancelled_at is not null) then
    if (select count(*) from matches where group_id = new.group_id and week_key = new.week_key
          and cancelled_at is null and id <> new.id) >= g.max_matches_per_week then
      raise exception 'Nombre maximum de matchs atteint pour cette semaine';
    end if;
  end if;

  if tg_op = 'INSERT' and new.availability_opens_at is null then
    new.availability_opens_at :=
      ((new.week_key - 3 + g.default_open_weekday) + g.default_open_time) at time zone g.timezone;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;

create trigger matches_guard before insert or update on public.matches
  for each row execute function public.guard_match();

create function private.notify_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.scheduled_at <> old.scheduled_at or new.cancelled_at is distinct from old.cancelled_at then
    insert into notifications_feed (group_id, match_id, type, payload)
    values (new.group_id, new.id, 'match_rescheduled', jsonb_build_object(
      'old', old.scheduled_at, 'new', new.scheduled_at, 'cancelled', new.cancelled_at is not null));
  end if;
  return null;
end
$$;

create trigger matches_notify after update on public.matches
  for each row execute function private.notify_match_change();
