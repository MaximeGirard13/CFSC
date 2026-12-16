-- 055 : quitter un groupe (demande de Maxime, 16/12/2026).
-- Un membre quitte l'un de ses groupes depuis Mon compte › Données & RGPD. Même effacement que le droit à
-- l'oubli (anonymize_player_core) : dans l'historique des matchs il devient « Joueur anonymisé », ses dispos,
-- votes, places dans Les 10 à venir (même verrouillés), contacts et adresse sont effacés. Son compte de
-- connexion reste s'il fait partie d'un autre groupe ; sinon il est supprimé (comme « Supprimer mon compte »).
-- Garde-fous : l'administrateur principal ne part pas (il supprime le groupe), le président transmet d'abord
-- son titre (049), le dernier administrateur nomme d'abord un remplaçant. Possible même si le groupe est gelé
-- par une suppression en cours (052). Les administrateurs du groupe reçoivent une notification.

alter type public.notification_type add value if not exists 'member_left';

create or replace function public.leave_group(p_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
  admins uuid[];
  who text;
begin
  select * into p from players where id = current_player_id(p_group_id) for update;
  if p.id is null then
    raise exception 'Tu ne fais pas partie de ce groupe';
  end if;
  if p.is_protected_default then
    raise exception 'L''administrateur principal ne peut pas quitter son groupe : pour t''en séparer, utilise « Supprimer le groupe »';
  end if;
  if p.is_president then
    raise exception 'Le titre de président est obligatoire : transmets-le d''abord à un autre membre';
  end if;
  if p.is_admin and not exists (
    select 1 from players where group_id = p.group_id and is_admin and deleted_at is null and id <> p.id
  ) then
    raise exception 'Tu es le dernier administrateur : nomme d''abord un autre administrateur';
  end if;

  who := trim(p.first_name || coalesce(' ' || nullif(trim(p.last_name), ''), ''));
  select coalesce(array_agg(id order by id), '{}') into admins from players
    where group_id = p.group_id and is_admin and deleted_at is null and id <> p.id;

  perform set_config('app.group_freeze_bypass', 'on', true);
  perform private.anonymize_player_core(p.id);
  perform set_config('app.group_freeze_bypass', 'off', true);
  perform private.log_audit(p.group_id, 'member_left', p.id);

  if cardinality(admins) > 0 then
    insert into notifications_feed (group_id, type, payload, recipient_ids)
      values (p.group_id, 'member_left', jsonb_build_object('name', who), admins);
  end if;
end
$$;

revoke execute on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;

-- Retrait par un admin (reprise de 052) : on ne se retire pas soi-même par ce chemin, on « quitte le groupe »
-- (qui vérifie qu'il reste un autre administrateur).
create or replace function public.remove_player(p_player_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id and deleted_at is null;
  if p.id is null or not is_admin(p.group_id) then raise exception 'Joueur introuvable'; end if;
  if p.is_protected_default then raise exception 'L''administrateur principal est protégé'; end if;
  if p.user_id = auth.uid() then
    raise exception 'Pour partir toi-même, utilise « Quitter le groupe » dans Mon compte';
  end if;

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
