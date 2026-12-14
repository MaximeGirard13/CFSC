-- Corrections RGPD (audit du 14/12/2026)
-- 1. Le statut « blessé » est une donnée de santé : seul le joueur concerné peut l'activer
--    ou le modifier. Un administrateur peut seulement le retirer, et utilise « Absent longue durée ».
-- 2. Un joueur retiré par un administrateur ne garde plus ses coordonnées (téléphone, adresse,
--    position GPS, date de naissance), ni son compte de connexion s'il ne sert à rien d'autre.

create function private.guard_injury() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or not new.is_injured then
    return new;
  end if;
  if tg_op = 'INSERT'
     or new.user_id is distinct from auth.uid()
        and (not old.is_injured or new.injured_until is distinct from old.injured_until) then
    raise exception 'Seul le joueur concerné peut indiquer une blessure';
  end if;
  return new;
end
$$;

-- Nom choisi pour passer après players_guard (ordre alphabétique des triggers)
create trigger players_guard_injury before insert or update on public.players
  for each row execute function private.guard_injury();

-- Retrait d'un joueur : on garde le prénom pour l'historique, on efface le reste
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
    share_contact_with_group = false, allow_external_geocoding = false
  where id = p.id;
  perform private.log_audit(p.group_id, 'player_removed', p.id, jsonb_build_object('reason', left(p_reason, 200)));

  -- Compte de connexion (et stats Footbar liées) supprimé s'il ne sert à aucun autre groupe
  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;
end
$$;

-- Rattrapage des joueurs déjà retirés : mêmes effacements
update players set birth_date = null, phone = null, home_address = null, home_lat = null,
  home_lon = null, is_injured = false, is_long_absent = false,
  share_contact_with_group = false, allow_external_geocoding = false
where deleted_at is not null;

-- Blessures posées sur des fiches sans compte (donc par un administrateur) :
-- converties en « absent longue durée » aux mêmes dates, pour ne rien changer aux sélections.
update players set is_long_absent = true,
  long_absent_since = least(long_absent_since, injured_since),
  long_absent_until = case when injured_until is null or (is_long_absent and long_absent_until is null) then null
                           else greatest(long_absent_until, injured_until) end,
  is_injured = false
where is_injured and user_id is null and deleted_at is null;
