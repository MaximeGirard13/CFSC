-- Une fois la compo définitive choisie, plus personne ne vote ni ne propose de compo pour ce match.
-- L'administrateur peut annuler la compo définitive pour rouvrir les votes.

-- Votes : fermés dès qu'une compo du match est définitive
drop policy votes_insert on public.composition_votes;
drop policy votes_delete on public.composition_votes;

create policy votes_insert on public.composition_votes for insert to authenticated
  with check (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)
      and not exists (select 1 from public.compositions f where f.match_id = c.match_id and f.is_final)));
create policy votes_delete on public.composition_votes for delete to authenticated
  using (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)
      and not exists (select 1 from public.compositions f where f.match_id = c.match_id and f.is_final)));

-- Propositions : une proposition ajoute automatiquement un vote, donc fermées aussi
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
    select count(*) + 1 into num from compositions where match_id = m.id and author_player_id = me.id;
    insert into compositions (match_id, title, author_player_id, team_turquoise, team_noire,
                              signature, selection_signature)
    values (m.id, coalesce(nullif(left(trim(p_title), 60), ''), 'Compo de ' || me.first_name || ' ' || num),
            me.id, p_turquoise, p_noire, sig, everyone)
    returning id into cid;
  end if;
  insert into composition_votes (composition_id, player_id) values (cid, me.id) on conflict do nothing;
  return jsonb_build_object('id', cid, 'duplicate', duplicate);
end
$$;

-- Annulation de la compo définitive (administrateurs, avant le coup d'envoi)
create function public.unset_final_composition(p_composition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() then raise exception 'Match verrouillé'; end if;
  update compositions set is_final = false where id = c.id;
end
$$;

revoke execute on function public.unset_final_composition(uuid) from public, anon;
grant execute on function public.unset_final_composition(uuid) to authenticated;
