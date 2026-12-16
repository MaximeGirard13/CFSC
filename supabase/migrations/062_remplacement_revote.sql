-- 062 : remplacement dans Les 10 = la compo définitive est annulée et les votes repartent de zéro
-- (règle de Maxime, 16/12/2026). À lancer après la 061. Peut être relancée sans risque.
--  * 1 à 4 remplacements publiés : les compos restent (l'entrant à la place exacte du sortant, 061),
--    mais la compo définitive redevient une compo proposée et TOUS les votes des compos du match sont effacés.
--    Les 10 restent ouverts : ils se referment à la main (10 titulaires) ou au choix d'une nouvelle définitive.
--  * Quand un admin referme le cadenas après un remplacement, les joueurs du match (titulaires et
--    remplaçants) reçoivent « Les 10 ont changé : vote à nouveau » (type composition_revote, réglable).
--  * Notifications : le départ d'un membre et la fiche modifiée deviennent réglables dans Mon compte ;
--    seule la suppression du groupe reste toujours envoyée (information obligatoire). Rien à faire en base
--    pour ça : c'est la fonction send-push et l'appli qui lisent les réglages.

alter type public.notification_type add value if not exists 'composition_revote';

alter table public.weekly_selections add column if not exists revote_pending boolean not null default false;

-- 1. Toutes les compos gardent leur forme, celles proposées par le système aussi (une définitive annulée
--    peut en être une : elle ne doit pas disparaître au remplacement suivant)
create or replace function private.replace_in_compositions(p_match_id uuid, p_out text[], p_in text[])
returns void language plpgsql security definer set search_path = public as $$
declare
  everyone text := private.starter_signature(p_match_id);
begin
  if cardinality(p_out) = 0 or cardinality(p_out) <> cardinality(p_in) then return; end if;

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

-- 2. Publier les 10 : remplacement = définitive annulée + votes remis à zéro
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
    -- La compo définitive redevient une proposition et tout le monde revote
    update compositions set is_final = false where match_id = m.id and is_final;
    delete from composition_votes v using compositions c where v.composition_id = c.id and c.match_id = m.id;
    update matches set past_compositions_for = null where id = m.id;
    perform public.suggest_past_compositions(m.id);
    update weekly_selections set revote_pending = exists (select 1 from compositions where match_id = m.id)
      where id = sid;
  else
    -- Autre équipe : les compos ne collent plus, on les efface avec leurs votes (033)
    delete from compositions where match_id = m.id;
    update matches set past_compositions_for = null where id = m.id;
    perform public.suggest_past_compositions(m.id);
    update weekly_selections set revote_pending = false where id = sid;
  end if;
end
$$;

-- 3. Cadenas refermé à la main après un remplacement : on demande aux joueurs du match de revoter
create or replace function public.set_selection_lock(p_match_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  w weekly_selections;
  players_of_match uuid[];
begin
  select * into m from matches where id = p_match_id;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  select * into w from weekly_selections where match_id = m.id;
  if w.id is null then raise exception 'Publie d''abord les 10 avant de les verrouiller'; end if;
  if not p_locked and m.scheduled_at <= now() then
    raise exception 'Le match a commencé : les 10 ne peuvent plus être déverrouillés';
  end if;
  if p_locked and (select count(*) from selection_entries e
                   where e.selection_id = w.id and e.slot_type = 'starter') <> 10 then
    raise exception 'Il faut 10 titulaires publiés pour verrouiller';
  end if;
  update weekly_selections
    set locked_at = case when p_locked then coalesce(locked_at, now()) end,
        locked_by = case when p_locked then coalesce(locked_by, current_player_id(m.group_id)) end,
        revote_pending = case when p_locked then false else revote_pending end
    where id = w.id;

  if p_locked and w.locked_at is null and w.revote_pending and m.scheduled_at > now()
     and exists (select 1 from compositions where match_id = m.id)
     and not exists (select 1 from compositions where match_id = m.id and is_final) then
    select coalesce(array_agg(distinct e.player_id), '{}') into players_of_match
      from selection_entries e where e.selection_id = w.id and e.player_id is not null;
    if cardinality(players_of_match) > 0 then
      insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
        values (m.group_id, m.id, 'composition_revote', '{}'::jsonb, players_of_match);
    end if;
  end if;
end
$$;

revoke execute on function public.set_selection_lock(uuid, boolean) from public, anon;
grant execute on function public.set_selection_lock(uuid, boolean) to authenticated;

-- 4. Nouvelle compo définitive : les 10 se ferment (051), plus besoin de demander un nouveau vote
create or replace function private.lock_on_final_composition() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_final then
    update weekly_selections
      set locked_at = coalesce(locked_at, now()),
          locked_by = coalesce(locked_by, current_player_id(match_group_id(new.match_id))),
          revote_pending = false
      where match_id = new.match_id;
  end if;
  return null;
end
$$;

-- Supabase relit la liste des fonctions tout de suite
notify pgrst, 'reload schema';
