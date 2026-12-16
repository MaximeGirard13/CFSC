-- 056 : quitter un groupe garde le passé (règle de Maxime, 16/12/2026).
-- Pour les matchs passés, le joueur qui part garde son prénom et ses votes (compos et homme du match).
-- On n'efface plus comme le droit à l'oubli : on fait comme un retrait par un admin (remove_player) :
-- contacts, adresse, GPS, nom de famille et surnom effacés, dispos / votes / places dans Les 10 À VENIR
-- retirés (même verrouillés), compte de connexion supprimé s'il ne sert à aucun autre groupe.
-- « Supprimer mon compte » (droit à l'oubli) reste l'effacement complet (« Joueur anonymisé »).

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
  -- À venir seulement : le passé (dispos, votes, compos archivées) reste tel quel
  perform private.remove_from_future_selections(p.id, null, null);
  delete from availabilities a using matches m
    where a.match_id = m.id and a.player_id = p.id and m.scheduled_at > now();
  delete from composition_votes v using compositions c, matches m
    where v.composition_id = c.id and c.match_id = m.id and v.player_id = p.id and m.scheduled_at > now();
  delete from match_early_access where player_id = p.id;
  delete from account_requests where player_id = p.id or (user_id = p.user_id and group_id = p.group_id);
  update players set deleted_at = now(), deleted_reason = 'A quitté le groupe', is_admin = false,
    email = null, user_id = null, birth_date = null, phone = null, home_address = null,
    home_lat = null, home_lon = null, is_injured = false, is_long_absent = false,
    share_contact_with_group = false, allow_external_geocoding = false,
    last_name = null, nickname = null
  where id = p.id;
  perform set_config('app.group_freeze_bypass', 'off', true);
  perform private.log_audit(p.group_id, 'member_left', p.id);

  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;

  if cardinality(admins) > 0 then
    insert into notifications_feed (group_id, type, payload, recipient_ids)
      values (p.group_id, 'member_left', jsonb_build_object('name', who), admins);
  end if;
end
$$;

revoke execute on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;

-- Prénom des anciens joueurs (partis ou retirés, pas anonymisés), pour l'afficher dans les matchs passés
create or replace view public.former_players with (security_barrier = true) as
  select id, group_id, first_name
  from public.players
  where deleted_at is not null and anonymized_at is null and is_approved_member(group_id);
revoke all on public.former_players from anon;
grant select on public.former_players to authenticated;
