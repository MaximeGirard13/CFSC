-- 061 : remplacer un joueur dans « Les 10 » garde les compos (règle de Maxime, 16/12/2026). À lancer après la 060.
-- Peut être relancée sans risque.
--
-- Avant (033) : dès que les 10 changeaient, toutes les compos du match étaient effacées, définitive comprise.
-- Maintenant, quand un admin ouvre le cadenas, remplace 1 à 4 des 10 puis republie (match pas commencé) :
--  * dans chaque compo (propositions et définitive), le joueur sortant est remplacé par l'entrant,
--    à sa place exacte (même équipe, même position) ;
--  * plusieurs remplacements : le sortant le plus haut dans la liste des 10 est remplacé par l'entrant
--    le plus haut, et ainsi de suite (retirer un titulaire fait monter le 1er remplaçant à sa place : appariement exact) ;
--  * les votes des sortants sur les compos du match sont retirés, ceux des autres restent ;
--  * les compos proposées par le système (celles d'un match déjà joué, non choisies comme définitive)
--    ne collent plus à l'Historique : elles sont retirées puis recalculées pour les nouveaux 10 ;
--  * s'il reste une compo définitive, les 10 se reverrouillent tout seuls à la publication.
-- 5 changements ou plus, ou une liste qui n'a pas 10 titulaires avant et après : c'est une autre équipe,
-- les compos sont effacées comme avant.
-- Le cadenas ne se pose qu'avec 10 titulaires publiés, et ne s'ouvre plus une fois le match commencé.
-- Un blessé / absent / départ du groupe remplacé par le 1er remplaçant suit la même règle dans les compos.

-- 1. Remplacer des joueurs dans toutes les compos d'un match (p_out[i] est remplacé par p_in[i])
create or replace function private.replace_in_compositions(p_match_id uuid, p_out text[], p_in text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  everyone text := private.starter_signature(p_match_id);
begin
  if cardinality(p_out) = 0 or cardinality(p_out) <> cardinality(p_in) then return; end if;

  delete from compositions where match_id = p_match_id and is_system and not is_final;

  with mapped as (
    select c.id,
      (select jsonb_agg(coalesce(p_in[array_position(p_out, x)], x) order by o)
         from jsonb_array_elements_text(c.team_turquoise) with ordinality t(x, o)) turquoise,
      (select jsonb_agg(coalesce(p_in[array_position(p_out, x)], x) order by o)
         from jsonb_array_elements_text(c.team_noire) with ordinality t(x, o)) noire
    from compositions c where c.match_id = p_match_id
  )
  update compositions c
    set team_turquoise = m.turquoise, team_noire = m.noire,
        signature = (select string_agg(v, ',' order by v) from jsonb_array_elements_text(m.turquoise) v) || '|' ||
                    (select string_agg(v, ',' order by v) from jsonb_array_elements_text(m.noire) v),
        selection_signature = coalesce(everyone, c.selection_signature)
  from mapped m where m.id = c.id;

  delete from composition_votes v using compositions c
    where v.composition_id = c.id and c.match_id = p_match_id and v.player_id::text = any(p_out);
end
$$;

revoke execute on function private.replace_in_compositions(uuid, text[], text[]) from public, anon, authenticated;

-- 2. Publier les 10 : remplacement (1 à 4 changements, 10 titulaires avant et après) ou nouvelle équipe
create or replace function public.publish_selection(p_match_id uuid, p_entries jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  sid uuid;
  item jsonb;
  kind slot_type;
  pid uuid;
  guest text;
  starters integer := 0;
  subs integer := 0;
  before text;
  old_keys text[];
  new_keys text[];
  outgoing text[];
  incoming text[];
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;
  before := private.starter_signature(m.id);
  select coalesce(array_agg(coalesce(e.player_id::text, 'guest:' || e.guest_name) order by e.rank), '{}')
    into old_keys
    from selection_entries e join weekly_selections w on w.id = e.selection_id
    where w.match_id = m.id and e.slot_type = 'starter';

  insert into weekly_selections (match_id, published_by) values (m.id, current_player_id(m.group_id))
  on conflict (match_id) do update set published_at = now(), published_by = excluded.published_by
  returning id into sid;
  delete from selection_entries where selection_id = sid;

  for item in select * from jsonb_array_elements(p_entries) loop
    kind := (item ->> 'slot_type')::slot_type;
    pid := (item ->> 'player_id')::uuid;
    guest := nullif(left(trim(item ->> 'guest_name'), 40), '');
    if pid is not null and not exists (
      select 1 from players p, groups g
      where p.id = pid and p.group_id = m.group_id and g.id = m.group_id and p.deleted_at is null
        and not (p.is_injured and (m.scheduled_at at time zone g.timezone)::date
                  between p.injured_since and coalesce(p.injured_until, 'infinity'::date))
        and not (p.is_long_absent and (m.scheduled_at at time zone g.timezone)::date
                  between p.long_absent_since and coalesce(p.long_absent_until, 'infinity'::date))
    ) then
      raise exception 'Un joueur sélectionné est absent, blessé ou inconnu';
    end if;
    if kind = 'starter' then starters := starters + 1; else subs := subs + 1; end if;
    if starters > 10 then raise exception '10 titulaires maximum'; end if;
    insert into selection_entries (selection_id, slot_type, rank, player_id, guest_name)
    values (sid, kind, case when kind = 'starter' then starters else subs end, pid, guest);
  end loop;

  insert into notifications_feed (group_id, match_id, type, payload)
  values (m.group_id, m.id, 'selection_published', jsonb_build_object('starters', starters));

  -- Republier la même liste (ordre ou remplaçants changés seulement) ne change rien aux compos
  if before is not distinct from private.starter_signature(m.id) then return; end if;

  select coalesce(array_agg(coalesce(e.player_id::text, 'guest:' || e.guest_name) order by e.rank), '{}')
    into new_keys
    from selection_entries e where e.selection_id = sid and e.slot_type = 'starter';
  select coalesce(array_agg(k order by o), '{}') into outgoing
    from unnest(old_keys) with ordinality u(k, o) where k <> all(new_keys);
  select coalesce(array_agg(k order by o), '{}') into incoming
    from unnest(new_keys) with ordinality u(k, o) where k <> all(old_keys);

  if cardinality(old_keys) = 10 and cardinality(new_keys) = 10 and cardinality(outgoing) between 1 and 4 then
    -- Remplacement : chaque compo garde sa forme, l'entrant prend la place exacte du sortant
    perform private.replace_in_compositions(m.id, outgoing, incoming);
    update matches set past_compositions_for = null where id = m.id;
    perform public.suggest_past_compositions(m.id);
    -- La compo définitive est toujours là : les 10 se referment
    if exists (select 1 from compositions where match_id = m.id and is_final) then
      update weekly_selections set locked_at = now(), locked_by = current_player_id(m.group_id)
        where id = sid and locked_at is null;
    end if;
  else
    -- Autre équipe : les compos ne collent plus, on les efface avec leurs votes (033)
    delete from compositions where match_id = m.id;
    update matches set past_compositions_for = null where id = m.id;
    perform public.suggest_past_compositions(m.id);
  end if;
end
$$;

-- 3. Cadenas : 10 titulaires publiés pour le fermer, plus d'ouverture une fois le match commencé
create or replace function public.set_selection_lock(p_match_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
begin
  select * into m from matches where id = p_match_id;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if not exists (select 1 from weekly_selections where match_id = m.id) then
    raise exception 'Publie d''abord les 10 avant de les verrouiller';
  end if;
  if not p_locked and m.scheduled_at <= now() then
    raise exception 'Le match a commencé : les 10 ne peuvent plus être déverrouillés';
  end if;
  if p_locked and (select count(*) from selection_entries e join weekly_selections w on w.id = e.selection_id
                   where w.match_id = m.id and e.slot_type = 'starter') <> 10 then
    raise exception 'Il faut 10 titulaires publiés pour verrouiller';
  end if;
  update weekly_selections
    set locked_at = case when p_locked then coalesce(locked_at, now()) end,
        locked_by = case when p_locked then coalesce(locked_by, current_player_id(m.group_id)) end
    where match_id = m.id;
end
$$;

revoke execute on function public.set_selection_lock(uuid, boolean) from public, anon;
grant execute on function public.set_selection_lock(uuid, boolean) to authenticated;

-- 4. Blessure / absence durable / départ : le 1er remplaçant qui monte prend aussi la place dans les compos
create or replace function private.remove_from_future_selections(pid uuid, from_day date, to_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  e record;
  promoted selection_entries;
begin
  for e in
    select s.id, s.selection_id, s.slot_type, s.rank, w.match_id
    from selection_entries s
    join weekly_selections w on w.id = s.selection_id
    join matches m on m.id = w.match_id
    join groups g on g.id = m.group_id
    where s.player_id = pid and m.scheduled_at > now()
      and (w.locked_at is null or (from_day is null and to_day is null))
      and (m.scheduled_at at time zone g.timezone)::date >= coalesce(from_day, '-infinity'::date)
      and (m.scheduled_at at time zone g.timezone)::date <= coalesce(to_day, 'infinity'::date)
  loop
    delete from selection_entries where id = e.id;
    promoted := null;
    if e.slot_type = 'starter' then
      select * into promoted from selection_entries
        where selection_id = e.selection_id and slot_type = 'substitute' order by rank limit 1;
      if promoted.id is not null then
        update selection_entries set slot_type = 'starter', rank = e.rank where id = promoted.id;
        perform private.replace_in_compositions(e.match_id, array[pid::text], array[promoted.player_id::text]);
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
