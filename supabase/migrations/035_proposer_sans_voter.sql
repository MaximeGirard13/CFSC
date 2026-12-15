-- Proposer une compo n'ajoute plus automatiquement le vote de son auteur (0 vote à la création).
-- Proposer une répartition qui existe déjà reste un vote pour la compo existante.

create or replace function public.propose_composition(
  p_match_id uuid, p_turquoise jsonb, p_noire jsonb, p_title text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  m matches;
  me players;
  turquoise text;
  noire text;
  everyone text;
  sig text;
  cid uuid;
  num integer;
  duplicate boolean := true;
begin
  select * into m from matches where id = p_match_id for update;
  select * into me from players where id = current_player_id(m.group_id);
  if me.id is null then raise exception 'Accès refusé'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;
  if exists (select 1 from compositions where match_id = m.id and is_final) then
    raise exception 'La compo définitive est choisie : les propositions et les votes sont fermés';
  end if;
  if jsonb_array_length(p_turquoise) <> 5 or jsonb_array_length(p_noire) <> 5 then
    raise exception 'Chaque équipe doit compter 5 joueurs';
  end if;

  select string_agg(v, ',' order by v) into turquoise from jsonb_array_elements_text(p_turquoise) v;
  select string_agg(v, ',' order by v) into noire from jsonb_array_elements_text(p_noire) v;
  select string_agg(v, ',' order by v) into everyone
    from jsonb_array_elements_text(p_turquoise || p_noire) v;
  if everyone is distinct from private.starter_signature(m.id) then
    raise exception 'La composition doit reprendre exactement les 10 sélectionnés';
  end if;
  sig := turquoise || '|' || noire;

  select id into cid from compositions where match_id = m.id and signature = sig;
  if cid is null then
    duplicate := false;
    select count(*) into num from compositions where match_id = m.id and author_player_id = me.id;
    if num >= 3 and not is_admin(m.group_id) then
      raise exception 'Tu as déjà proposé 3 compos pour ce match : supprimes-en une pour en proposer une autre';
    end if;
    -- Numéro du titre : après une suppression, on ne réutilise pas un numéro déjà pris
    select greatest(num, coalesce(max((regexp_match(title, ' (\d+)$'))[1]::integer), 0)) + 1 into num
      from compositions where match_id = m.id and author_player_id = me.id
        and title like 'Compo de ' || me.first_name || ' %';
    insert into compositions (match_id, title, author_player_id, team_turquoise, team_noire,
                              signature, selection_signature)
    values (m.id, coalesce(nullif(left(trim(p_title), 60), ''), 'Compo de ' || me.first_name || ' ' || num),
            me.id, p_turquoise, p_noire, sig, everyone)
    returning id into cid;
  end if;
  -- Nouvelle compo : 0 vote, l'auteur vote lui-même s'il le veut.
  -- Répartition déjà proposée : « Voter pour cette compo » ajoute son vote.
  if duplicate then
    insert into composition_votes (composition_id, player_id) values (cid, me.id) on conflict do nothing;
  end if;
  return jsonb_build_object('id', cid, 'duplicate', duplicate);
end
$$;
