-- Un administrateur peut corriger les équipes d'un match archivé (en plus du score).
-- Les équipes sont données en clés : identifiant d'un joueur du groupe, ou « guest:Prénom » pour un invité.
create function public.update_history_teams(p_history_id uuid, p_turquoise jsonb, p_noire jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  h composition_history;
  k text;
  everyone text[];
begin
  select * into h from composition_history where id = p_history_id for update;
  if h.id is null or not is_admin(h.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if jsonb_typeof(p_turquoise) <> 'array' or jsonb_typeof(p_noire) <> 'array' then
    raise exception 'Équipes invalides';
  end if;
  if jsonb_array_length(p_turquoise) not between 1 and 5 or jsonb_array_length(p_noire) not between 1 and 5 then
    raise exception 'Chaque équipe doit compter de 1 à 5 joueurs';
  end if;

  select array_agg(v) into everyone
  from jsonb_array_elements_text(p_turquoise || p_noire) v;
  if (select count(distinct x) from unnest(everyone) x) <> cardinality(everyone) then
    raise exception 'Un joueur ne peut figurer qu''une seule fois';
  end if;
  foreach k in array everyone loop
    if k like 'guest:%' then
      if char_length(trim(substr(k, 7))) not between 1 and 40 then raise exception 'Nom d''invité invalide'; end if;
    elsif not exists (select 1 from players where id::text = k and group_id = h.group_id) then
      raise exception 'Joueur inconnu dans ce groupe';
    end if;
  end loop;

  update composition_history set
    turquoise = private.team_snapshot(p_turquoise),
    noire = private.team_snapshot(p_noire)
  where id = h.id;

  -- Un vote « homme du match » ne peut concerner que des joueurs encore présents dans la compo
  delete from mvp_votes
  where match_id = h.match_id
    and (voter_player_id::text <> all (everyone) or voted_player_id::text <> all (everyone));

  perform private.log_audit(h.group_id, 'history_teams_updated', h.id);
end
$$;

revoke execute on function public.update_history_teams(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.update_history_teams(uuid, jsonb, jsonb) to authenticated;
