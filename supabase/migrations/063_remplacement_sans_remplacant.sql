-- 063 : un titulaire retiré sans remplaçant (blessé, absent durable, départ du groupe) laisse 9 titulaires,
-- mais il est encore dans les compos. Quand un admin ajoute un 10e joueur et publie, c'est un remplacement
-- (règle 061/062 : le nouveau prend sa place exacte dans les compos, définitive annulée, votes à zéro,
-- demande de revote quand le cadenas est refermé) et plus une « autre équipe » qui effaçait les compos.
-- À lancer après la 062. Peut être relancée sans risque.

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
  -- Un titulaire retiré sans remplaçant (blessé, absent, départ) est encore dans les compos :
  -- on le compte parmi les « anciens » 10, pour que le joueur ajouté prenne sa place
  select old_keys || coalesce(array_agg(k order by o), '{}') into old_keys
    from (select c.team_turquoise || c.team_noire as keys from compositions c
          where c.match_id = m.id order by c.is_final desc, c.created_at limit 1) c,
         jsonb_array_elements_text(c.keys) with ordinality t(k, o)
    where k <> all(old_keys);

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
