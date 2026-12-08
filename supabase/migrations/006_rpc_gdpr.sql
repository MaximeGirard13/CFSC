-- RPC RGPD : droit à l'oubli (art. 17), portabilité (art. 20), purges

create function private.rename_in_snapshot(list jsonb, pid uuid) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(
    case when item ->> 'key' = pid::text then jsonb_set(item, '{name}', '"Joueur anonymisé"') else item end
    order by ord), '[]'::jsonb)
  from jsonb_array_elements(list) with ordinality as t(item, ord)
$$;

create function public.anonymize_player(p_player_id uuid) returns void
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

  update players set first_name = 'Joueur anonymisé', nickname = null, email = null, user_id = null,
    birth_date = null, phone = null, home_address = null, home_lat = null, home_lon = null,
    position = 'Polyvalent', is_admin = false, is_long_absent = false, is_injured = false,
    share_contact_with_group = false, allow_external_geocoding = false, gdpr_consent_at = null,
    anonymized_at = now(), deleted_at = now(), deleted_reason = null
  where id = p.id;

  -- Supprime aussi le compte de connexion s'il ne sert à aucun autre groupe
  if p.user_id is not null and not exists (select 1 from players where user_id = p.user_id) then
    delete from auth.users where id = p.user_id;
  end if;
end
$$;

create function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ids uuid[];
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  select coalesce(array_agg(id), '{}') into ids from players where user_id = auth.uid();
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', email, 'created_at', created_at)
                from auth.users where id = auth.uid()),
    'profiles', coalesce((select jsonb_agg(to_jsonb(p)) from players p where p.id = any(ids)), '[]'),
    'access_requests', coalesce((select jsonb_agg(to_jsonb(r)) from account_requests r
                                 where r.user_id = auth.uid()), '[]'),
    'availabilities', coalesce((select jsonb_agg(jsonb_build_object(
        'match', m.scheduled_at, 'status', a.status, 'updated_at', a.updated_at))
        from availabilities a join matches m on m.id = a.match_id where a.player_id = any(ids)), '[]'),
    'selections', coalesce((select jsonb_agg(jsonb_build_object(
        'match', m.scheduled_at, 'slot', e.slot_type, 'rank', e.rank))
        from selection_entries e join weekly_selections w on w.id = e.selection_id
        join matches m on m.id = w.match_id where e.player_id = any(ids)), '[]'),
    'compositions', coalesce((select jsonb_agg(to_jsonb(c)) from compositions c
                              where c.author_player_id = any(ids)), '[]'),
    'composition_votes', coalesce((select jsonb_agg(to_jsonb(v)) from composition_votes v
                                   where v.player_id = any(ids)), '[]'),
    'mvp_votes', coalesce((select jsonb_agg(to_jsonb(v)) from mvp_votes v
                           where v.voter_player_id = any(ids)), '[]')
  );
end
$$;

create function public.purge_gdpr_data(p_group_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  requests integer;
  logs integer;
begin
  if not is_admin(p_group_id) then raise exception 'Réservé aux administrateurs'; end if;
  delete from account_requests where group_id = p_group_id and created_at < now() - interval '30 days';
  get diagnostics requests = row_count;
  delete from gdpr_audit_logs where group_id = p_group_id and created_at < now() - interval '90 days';
  get diagnostics logs = row_count;
  perform private.log_audit(p_group_id, 'purge', null, jsonb_build_object('requests', requests, 'logs', logs));
  return jsonb_build_object('requests', requests, 'logs', logs);
end
$$;
