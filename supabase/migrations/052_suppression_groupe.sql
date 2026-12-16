-- 052 : suppression d'un groupe, avec un délai de 30 jours annulable (choix de Maxime, 16/12/2026).
-- Qui : le président du groupe ou l'administrateur principal, en tapant le nom du groupe.
-- Pendant les 30 jours : le groupe est gelé (plus de match, de dispo, de compo, de vote…), chaque membre
-- est prévenu et peut encore exporter ses données ou supprimer son compte. Le président ou
-- l'administrateur principal peut annuler. Ensuite, la tâche de nuit efface tout le groupe, les photos,
-- et le compte de connexion des membres qui ne font partie d'aucun autre groupe.

-- 1. État de la demande sur le groupe (lisible par les membres, modifiable seulement par les fonctions)
alter table public.groups
  add column if not exists deletion_requested_at timestamptz,
  add column if not exists deletion_scheduled_for timestamptz,
  add column if not exists deletion_requested_by uuid references public.players on delete set null;

-- Notification envoyée aux membres (demande et annulation)
alter type public.notification_type add value if not exists 'group_deletion';

create or replace function private.group_frozen(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups where id = gid and deletion_scheduled_for is not null)
$$;
revoke execute on function private.group_frozen(uuid) from public;

-- 2. Droit de supprimer : président du groupe ou administrateur principal
create or replace function private.can_delete_group(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from players where id = current_player_id(gid)
      and (is_president or (is_protected_default and is_admin))
  )
$$;
revoke execute on function private.can_delete_group(uuid) from public;

create or replace function public.request_group_deletion(p_group_id uuid, p_confirm_name text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  g groups;
  me uuid := current_player_id(p_group_id);
  due timestamptz := now() + interval '30 days';
begin
  if not private.can_delete_group(p_group_id) then
    raise exception 'Réservé au président et à l''administrateur principal';
  end if;
  select * into g from groups where id = p_group_id for update;
  if g.deletion_scheduled_for is not null then
    raise exception 'La suppression de ce groupe est déjà prévue';
  end if;
  if lower(trim(coalesce(p_confirm_name, ''))) <> lower(trim(g.name)) then
    raise exception 'Le nom tapé ne correspond pas au nom du groupe';
  end if;

  update groups set deletion_requested_at = now(), deletion_scheduled_for = due, deletion_requested_by = me
    where id = p_group_id;
  insert into notifications_feed (group_id, type, payload)
    values (p_group_id, 'group_deletion', jsonb_build_object('scheduled_for', due, 'group_name', g.name));
  perform private.log_audit(p_group_id, 'group_deletion_requested', me, jsonb_build_object('scheduled_for', due));
  return due;
end
$$;

create or replace function public.cancel_group_deletion(p_group_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  g groups;
  me uuid := current_player_id(p_group_id);
begin
  if not private.can_delete_group(p_group_id) then
    raise exception 'Réservé au président et à l''administrateur principal';
  end if;
  select * into g from groups where id = p_group_id for update;
  if g.deletion_scheduled_for is null then return; end if;

  update groups set deletion_requested_at = null, deletion_scheduled_for = null, deletion_requested_by = null
    where id = p_group_id;
  insert into notifications_feed (group_id, type, payload)
    values (p_group_id, 'group_deletion', jsonb_build_object('cancelled', true, 'group_name', g.name));
  perform private.log_audit(p_group_id, 'group_deletion_cancelled', me);
end
$$;

revoke execute on function public.request_group_deletion(uuid, text), public.cancel_group_deletion(uuid)
  from public, anon;
grant execute on function public.request_group_deletion(uuid, text), public.cancel_group_deletion(uuid)
  to authenticated;

-- 3. Gel : pendant le délai, les membres ne modifient plus rien dans le groupe.
--    Exceptions : les tâches planifiées (sans utilisateur connecté) et l'effacement RGPD d'un joueur
--    (anonymize_player, remove_player), qui posent app.group_freeze_bypass le temps de l'appel.
create or replace function private.guard_group_frozen() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  gid uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if auth.uid() is null or coalesce(current_setting('app.group_freeze_bypass', true), '') = 'on' then
    return r;
  end if;
  -- Groupe concerné par la ligne (chaque table le donne à sa façon)
  if tg_table_name in ('matches', 'composition_history', 'players') then
    gid := r.group_id;
  elsif tg_table_name = 'selection_entries' then
    select match_group_id(w.match_id) into gid from weekly_selections w
      where w.id = r.selection_id;
  elsif tg_table_name = 'composition_votes' then
    select match_group_id(c.match_id) into gid from compositions c
      where c.id = r.composition_id;
  else
    gid := match_group_id(r.match_id);
  end if;
  if private.group_frozen(gid) then
    raise exception 'Ce groupe va être supprimé : plus aucune modification n''est possible';
  end if;
  return r;
end
$$;
revoke execute on function private.guard_group_frozen() from public;

do $$
declare
  t text;
begin
  foreach t in array array['matches', 'availabilities', 'match_early_access', 'weekly_selections',
    'selection_entries', 'selection_drafts', 'compositions', 'composition_votes', 'composition_history',
    'mvp_votes', 'match_videos']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_group_frozen', t);
      execute format('create trigger %I before insert or update or delete on public.%I
        for each row execute function private.guard_group_frozen()', t || '_group_frozen', t);
    end if;
  end loop;
end
$$;
-- Plus de nouveau membre dans un groupe qui va disparaître
drop trigger if exists players_group_frozen on public.players;
create trigger players_group_frozen before insert on public.players
  for each row execute function private.guard_group_frozen();

-- Supprimer son compte ou retirer un joueur reste possible pendant le gel (reprise de 023,
-- avec app.group_freeze_bypass posé le temps de l'appel ; Supabase refuse « alter function … set app.… »).
create or replace function public.anonymize_player(p_player_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id;
  if p.id is null or not (p.user_id = auth.uid() or is_admin(p.group_id)) then
    raise exception 'Accès refusé';
  end if;
  if p.is_protected_default then raise exception 'L''administrateur principal ne peut pas être supprimé'; end if;
  if p.is_admin and not exists (
    select 1 from players where group_id = p.group_id and is_admin and deleted_at is null and id <> p.id
  ) then
    raise exception 'Impossible de supprimer le dernier administrateur';
  end if;
  perform set_config('app.group_freeze_bypass', 'on', true);
  perform private.anonymize_player_core(p.id);
  perform set_config('app.group_freeze_bypass', 'off', true);
end
$$;

create or replace function public.remove_player(p_player_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id and deleted_at is null;
  if p.id is null or not is_admin(p.group_id) then raise exception 'Joueur introuvable'; end if;
  if p.is_protected_default then raise exception 'L''administrateur principal est protégé'; end if;

  perform set_config('app.group_freeze_bypass', 'on', true);
  perform private.remove_from_future_selections(p.id, null, null);
  delete from availabilities a using matches m
    where a.match_id = m.id and a.player_id = p.id and m.scheduled_at > now();
  delete from match_early_access where player_id = p.id;
  delete from account_requests where player_id = p.id or (user_id = p.user_id and group_id = p.group_id);
  update players set deleted_at = now(), deleted_reason = left(p_reason, 200), is_admin = false,
    email = null, user_id = null, birth_date = null, phone = null, home_address = null,
    home_lat = null, home_lon = null, is_injured = false, is_long_absent = false,
    share_contact_with_group = false, allow_external_geocoding = false,
    last_name = null, nickname = null
  where id = p.id;
  perform set_config('app.group_freeze_bypass', 'off', true);
  perform private.log_audit(p.group_id, 'player_removed', p.id, jsonb_build_object('reason', left(p_reason, 200)));
  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;
end
$$;

-- Plus d'annonce ni de rappel pendant le délai : seules les notifications de suppression partent
create or replace function private.mute_frozen_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.type <> 'group_deletion' and private.group_frozen(new.group_id) then
    return null;
  end if;
  return new;
end
$$;
revoke execute on function private.mute_frozen_group() from public;
drop trigger if exists notifications_mute_frozen on public.notifications_feed;
create trigger notifications_mute_frozen before insert on public.notifications_feed
  for each row execute function private.mute_frozen_group();

-- 4. Tâche planifiée (reprise de 047) : pas de nouveau match pour un groupe gelé
create or replace function private.availability_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  today date;
  week date;
  pending uuid;
begin
  for g in select * from groups where deletion_scheduled_for is null loop
    begin
      today := (now() at time zone g.timezone)::date;
      week := today + (3 - extract(isodow from today)::integer); -- la clé d'une semaine est son mercredi
      perform private.ensure_slot_matches(g.id, week);
      perform private.ensure_slot_matches(g.id, week + 7);
    exception when others then
      raise warning 'annonce-dispos : matchs de la semaine non créés pour le groupe % (%)', g.id, sqlerrm;
    end;
  end loop;
  for pending in select id from matches where availability_reannounce_at <= now() loop
    begin
      perform private.reannounce_match(pending);
    exception when others then
      raise warning 'annonce-dispos : annonce en attente non envoyée pour le match % (%)', pending, sqlerrm;
    end;
  end loop;
  return private.announce_open_availability();
end
$$;
revoke execute on function private.availability_tick() from public;

-- 5. Effacement définitif d'un groupe dont le délai est passé
create or replace function private.delete_group_now(gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  accounts uuid[];
begin
  select coalesce(array_agg(distinct user_id) filter (where user_id is not null), '{}') into accounts
    from players where group_id = gid;

  -- Photos de profil et logo du groupe (chemins « {group_id}/… »)
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects
    where bucket_id in ('avatars', 'group-logos') and public.storage_group_id(name) = gid;
  perform set_config('storage.allow_delete_query', 'false', true);

  -- Tout le reste suit le groupe (fiches, matchs, dispos, compos, votes, historique, vidéos, notifications…)
  delete from groups where id = gid;

  -- Comptes de connexion qui ne servent à aucun autre groupe (et leurs stats Footbar avec eux)
  delete from auth.users u
    where u.id = any(accounts) and not exists (select 1 from players p where p.user_id = u.id);
end
$$;
revoke execute on function private.delete_group_now(uuid) from public;

create or replace function private.delete_expired_groups() returns integer
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
  done integer := 0;
begin
  for gid in select id from groups where deletion_scheduled_for <= now() loop
    begin
      perform private.delete_group_now(gid);
      done := done + 1;
    exception when others then
      raise warning 'suppression de groupe : échec pour % (%)', gid, sqlerrm;
    end;
  end loop;
  return done;
end
$$;
revoke execute on function private.delete_expired_groups() from public;

-- 6. Tâche de nuit (reprise de 049) : efface aussi les groupes arrivés au bout du délai
create or replace function private.gdpr_nightly() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  requests integer;
  logs integer;
  inactive integer := 0;
  groups_deleted integer;
  pid uuid;
begin
  groups_deleted := private.delete_expired_groups();

  delete from account_requests where created_at < now() - interval '30 days';
  get diagnostics requests = row_count;
  delete from gdpr_audit_logs where created_at < now() - interval '90 days';
  get diagnostics logs = row_count;

  for pid in
    select p.id from players p
    where p.deleted_at is null and p.anonymized_at is null
      and not p.is_admin and not p.is_protected_default and not p.is_president
      and private.player_last_activity(p) < now() - interval '2 years'
  loop
    perform private.anonymize_player_core(pid);
    inactive := inactive + 1;
  end loop;

  return jsonb_build_object('requests', requests, 'logs', logs, 'inactive', inactive, 'groups', groups_deleted);
end
$$;
revoke execute on function private.gdpr_nightly() from public;
