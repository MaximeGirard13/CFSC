-- Durées de conservation automatiques (audit RGPD du 14/12/2026, art. 5.1.e)
-- 1. Purge chaque nuit : demandes d'inscription après 30 jours, journal d'audit après 90 jours
--    (avant : seulement quand un administrateur cliquait « Purger »).
-- 2. Fiches sans aucune activité depuis 2 ans anonymisées automatiquement (hors administrateurs).
-- 3. Joueur retiré par un administrateur : nom de famille et surnom effacés aussi ; seul le prénom
--    reste sur la fiche (les archives des matchs gardent le nom affiché à l'époque).

-- Effacement commun : appelé par anonymize_player (le joueur ou un admin) et par la tâche de nuit.
-- Ne vérifie aucun droit : réservé aux fonctions de confiance (schéma privé).
create function private.anonymize_player_core(p_player_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id;
  if p.id is null then return; end if;

  perform private.log_audit(p.group_id, 'player_anonymized', p.id);
  perform private.remove_from_future_selections(p.id, null, null);
  delete from availabilities where player_id = p.id;
  delete from match_early_access where player_id = p.id;
  delete from composition_votes where player_id = p.id;
  delete from mvp_votes where voter_player_id = p.id;
  delete from account_requests where player_id = p.id or (user_id = p.user_id and group_id = p.group_id);
  update compositions set title = 'Compo de Joueur anonymisé' where author_player_id = p.id;
  update composition_history set
    turquoise = private.rename_in_snapshot(turquoise, p.id),
    noire = private.rename_in_snapshot(noire, p.id),
    voters = private.rename_in_snapshot(voters, p.id),
    author_name = case when author_player_id = p.id then 'Joueur anonymisé' else author_name end,
    title = case when author_player_id = p.id then 'Compo de Joueur anonymisé' else title end
  where group_id = p.group_id;

  update players set first_name = 'Joueur anonymisé', last_name = null, nickname = null, email = null,
    user_id = null, birth_date = null, phone = null, home_address = null, home_lat = null, home_lon = null,
    position = 'Polyvalent', is_admin = false, is_long_absent = false, is_injured = false,
    share_contact_with_group = false, allow_external_geocoding = false, gdpr_consent_at = null,
    anonymized_at = now(), deleted_at = coalesce(deleted_at, now()), deleted_reason = null
  where id = p.id;

  -- Compte de connexion (et stats Footbar liées) supprimé s'il ne sert à aucun autre groupe
  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;
end
$$;
revoke execute on function private.anonymize_player_core(uuid) from public;

-- Même règles d'accès qu'avant (migration 006), l'effacement passe par la fonction commune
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
  perform private.anonymize_player_core(p.id);
end
$$;

-- Retrait par un admin : en plus de la migration 018, nom de famille et surnom effacés
create or replace function public.remove_player(p_player_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id and deleted_at is null;
  if p.id is null or not is_admin(p.group_id) then raise exception 'Joueur introuvable'; end if;
  if p.is_protected_default then raise exception 'L''administrateur principal est protégé'; end if;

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
  perform private.log_audit(p.group_id, 'player_removed', p.id, jsonb_build_object('reason', left(p_reason, 200)));
  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;
end
$$;

-- Rattrapage des joueurs déjà retirés
update public.players set last_name = null, nickname = null where deleted_at is not null;

-- Dernière activité connue d'une fiche : création ou modification, connexion, dispo, sélection
create function private.player_last_activity(p public.players) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    p.created_at, p.updated_at,
    (select u.last_sign_in_at from auth.users u where u.id = p.user_id),
    (select max(a.updated_at) from availabilities a where a.player_id = p.id),
    (select max(m.scheduled_at) from selection_entries e
       join weekly_selections w on w.id = e.selection_id
       join matches m on m.id = w.match_id
     where e.player_id = p.id))
$$;
revoke execute on function private.player_last_activity(public.players) from public;

-- Tâche de nuit : purge et anonymisation des fiches inactives. Renvoie ce qui a été fait.
create function private.gdpr_nightly() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  requests integer;
  logs integer;
  inactive integer := 0;
  pid uuid;
begin
  delete from account_requests where created_at < now() - interval '30 days';
  get diagnostics requests = row_count;
  delete from gdpr_audit_logs where created_at < now() - interval '90 days';
  get diagnostics logs = row_count;

  for pid in
    select p.id from players p
    where p.deleted_at is null and p.anonymized_at is null
      and not p.is_admin and not p.is_protected_default
      and private.player_last_activity(p) < now() - interval '2 years'
  loop
    perform private.anonymize_player_core(pid);
    inactive := inactive + 1;
  end loop;

  return jsonb_build_object('requests', requests, 'logs', logs, 'inactive', inactive);
end
$$;
revoke execute on function private.gdpr_nightly() from public;

-- Chaque nuit à 3 h 17 (heure UTC). Sans pg_cron, la migration passe quand même :
-- le bouton « Purger » de l'administration reste disponible.
do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('purge-rgpd', '17 3 * * *', 'select private.gdpr_nightly()');
exception when others then
  raise notice 'pg_cron indisponible : purge manuelle seulement (%)', sqlerrm;
end
$cron$;
