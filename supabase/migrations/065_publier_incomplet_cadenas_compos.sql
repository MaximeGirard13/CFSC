-- 065 : Les 10 peuvent être publiés incomplets, c'est le cadenas qui ouvre les compos (règle de Maxime, 16/12/2026).
-- À lancer après la 064. Peut être relancée sans risque.
--  1. Publier moins de 10 titulaires n'efface plus les compos : un titulaire retiré sans remplaçant reste à sa
--     place dans les compos (comme un blessé, 063) jusqu'à ce qu'un joueur ajouté la reprenne. Comme pour un
--     remplacement (062) : la compo définitive redevient une proposition et les votes repartent de zéro.
--     Au-delà de 4 joueurs retirés ou changés, c'est une autre équipe : compos effacées (inchangé).
--  2. Les compos ne s'ouvrent (proposer, voter, choisir la définitive) que quand les 10 sont verrouillés.
--     Le cadenas ne se pose qu'avec 10 titulaires publiés (inchangé).
--  3. Premier verrouillage d'une liste des 10 : les joueurs du match sont prévenus que les compos sont ouvertes
--     (notification composition_revote avec payload.opened, même réglage que « vote à nouveau »).
--  4. « Publier et verrouiller » en une fois (10 titulaires) : une seule notification « Les 10 sont publiés et
--     verrouillés : les compos sont ouvertes » (selection_published avec payload.locked, et payload.revote
--     après un remplacement) au lieu de deux.
--  5. Publier une liste vide = vider les 10 (réinitialiser) : retour à « pas encore publiés », compos et votes
--     effacés, brouillon supprimé, aucune notification. Impossible quand les 10 sont verrouillés.
--  6. Un titulaire retiré automatiquement sans remplaçant (départ du groupe) alors que les 10 sont verrouillés :
--     les 10 se rouvrent (il en manque un), définitive annulée et votes remis à zéro.

alter table public.weekly_selections add column if not exists compos_opened_for text;

-- 1. Publier les 10 -----------------------------------------------------------------------------------
-- Nouveau paramètre p_lock : on remplace l'ancienne version (sinon deux fonctions du même nom)
drop function if exists public.publish_selection(uuid, jsonb);
create or replace function public.publish_selection(p_match_id uuid, p_entries jsonb, p_lock boolean default false)
returns void language plpgsql security definer set search_path = public as $$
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
  revote boolean;
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;
  -- Liste vide = vider les 10 : retour à « pas encore publiés », compos effacées, personne n'est prévenu
  if jsonb_array_length(coalesce(p_entries, '[]'::jsonb)) = 0 then
    if p_lock then raise exception 'Il faut 10 titulaires pour verrouiller'; end if;
    if exists (select 1 from weekly_selections where match_id = m.id and locked_at is not null) then
      raise exception 'Les 10 sont verrouillés : un admin doit d''abord ouvrir le cadenas';
    end if;
    delete from compositions where match_id = m.id;
    update matches set past_compositions_for = null where id = m.id;
    delete from weekly_selections where match_id = m.id;
    delete from selection_drafts where match_id = m.id;
    return;
  end if;
  before := private.starter_signature(m.id);
  select coalesce(array_agg(coalesce(e.player_id::text, 'guest:' || e.guest_name) order by e.rank), '{}')
    into old_keys
    from selection_entries e join weekly_selections w on w.id = e.selection_id
    where w.match_id = m.id and e.slot_type = 'starter';
  -- Un titulaire retiré sans remplaçant est encore dans les compos : il compte parmi les « anciens » 10 (063)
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

  if p_lock and starters <> 10 then raise exception 'Il faut 10 titulaires pour verrouiller'; end if;

  -- Republier la même liste (ordre ou remplaçants changés seulement) ne change rien aux compos
  if before is distinct from private.starter_signature(m.id) then
    select coalesce(array_agg(coalesce(e.player_id::text, 'guest:' || e.guest_name) order by e.rank), '{}')
      into new_keys
      from selection_entries e where e.selection_id = sid and e.slot_type = 'starter';
    select coalesce(array_agg(k order by o), '{}') into outgoing
      from unnest(old_keys) with ordinality u(k, o) where k <> all(new_keys);
    select coalesce(array_agg(k order by o), '{}') into incoming
      from unnest(new_keys) with ordinality u(k, o) where k <> all(old_keys);

    if cardinality(old_keys) = 10 and cardinality(outgoing) between 1 and 4
       and cardinality(incoming) <= cardinality(outgoing) then
      -- Remplacement, complet ou non : chaque entrant prend la place exacte d'un sortant (dans l'ordre de la
      -- liste) ; les sortants sans remplaçant restent à leur place dans les compos en attendant un joueur
      if cardinality(incoming) > 0 then
        perform private.replace_in_compositions(m.id, outgoing[1:cardinality(incoming)], incoming);
      end if;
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
  end if;

  if p_lock then
    -- Publier et verrouiller : les compos s'ouvrent, une seule notification pour les deux
    select revote_pending into revote from weekly_selections where id = sid;
    update weekly_selections
      set locked_at = now(), locked_by = current_player_id(m.group_id), revote_pending = false,
          compos_opened_for = private.starter_signature(m.id)
      where id = sid;
    insert into notifications_feed (group_id, match_id, type, payload)
    values (m.group_id, m.id, 'selection_published',
            jsonb_build_object('starters', starters, 'locked', true, 'revote', coalesce(revote, false)));
  else
    insert into notifications_feed (group_id, match_id, type, payload)
    values (m.group_id, m.id, 'selection_published', jsonb_build_object('starters', starters));
  end if;
end
$$;

revoke execute on function public.publish_selection(uuid, jsonb, boolean) from public, anon;
grant execute on function public.publish_selection(uuid, jsonb, boolean) to authenticated;

-- 2. Compos ouvertes seulement quand les 10 sont verrouillés -----------------------------------------
create or replace function private.compos_open(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from weekly_selections where match_id = mid and locked_at is not null)
$$;
revoke execute on function private.compos_open(uuid) from public, anon;
grant execute on function private.compos_open(uuid) to authenticated;

create or replace function public.propose_composition(p_match_id uuid, p_turquoise jsonb, p_noire jsonb,
  p_title text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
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
  if not private.compos_open(m.id) then
    raise exception 'Les compos s''ouvrent quand un admin verrouille les 10';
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
    select greatest(num, coalesce(max((regexp_match(title, ' (\d+)$'))[1]::integer), 0)) + 1 into num
      from compositions where match_id = m.id and author_player_id = me.id
        and title like 'Compo de ' || me.first_name || ' %';
    insert into compositions (match_id, title, author_player_id, team_turquoise, team_noire,
                              signature, selection_signature)
    values (m.id, coalesce(nullif(left(trim(p_title), 60), ''), 'Compo de ' || me.first_name || ' ' || num),
            me.id, p_turquoise, p_noire, sig, everyone)
    returning id into cid;
  end if;
  if duplicate then
    insert into composition_votes (composition_id, player_id) values (cid, me.id) on conflict do nothing;
  end if;
  return jsonb_build_object('id', cid, 'duplicate', duplicate);
end
$$;

create or replace function public.set_final_composition(p_composition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() then raise exception 'Match verrouillé'; end if;
  if not private.compos_open(m.id) then
    raise exception 'Verrouille d''abord les 10 pour choisir la compo définitive';
  end if;
  update compositions set is_final = false where match_id = m.id and is_final;
  update compositions set is_final = true where id = c.id;
  insert into notifications_feed (group_id, match_id, type, payload)
  values (m.group_id, m.id, 'composition_final', jsonb_build_object('title', c.title));
end
$$;

drop policy if exists votes_insert on public.composition_votes;
create policy votes_insert on public.composition_votes for insert to authenticated with check (
  exists (select 1 from compositions c join matches m on m.id = c.match_id
          where c.id = composition_votes.composition_id and m.scheduled_at > now()
            and composition_votes.player_id = current_player_id(m.group_id)
            and private.compos_open(c.match_id)
            and not exists (select 1 from compositions f where f.match_id = c.match_id and f.is_final)));

drop policy if exists votes_delete on public.composition_votes;
create policy votes_delete on public.composition_votes for delete to authenticated using (
  exists (select 1 from compositions c join matches m on m.id = c.match_id
          where c.id = composition_votes.composition_id and m.scheduled_at > now()
            and composition_votes.player_id = current_player_id(m.group_id)
            and private.compos_open(c.match_id)
            and not exists (select 1 from compositions f where f.match_id = c.match_id and f.is_final)));

-- 3. Cadenas : 10 titulaires pour le poser ; il ouvre les compos -------------------------------------
create or replace function public.set_selection_lock(p_match_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
  w weekly_selections;
  players_of_match uuid[];
  everyone text;
  opened boolean := false;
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
  everyone := private.starter_signature(m.id);
  -- Premier verrouillage de cette liste des 10 : on annonce l'ouverture des compos
  opened := p_locked and w.locked_at is null and not w.revote_pending and m.scheduled_at > now()
            and w.compos_opened_for is distinct from everyone
            and not exists (select 1 from compositions where match_id = m.id and is_final);
  update weekly_selections
    set locked_at = case when p_locked then coalesce(locked_at, now()) end,
        locked_by = case when p_locked then coalesce(locked_by, current_player_id(m.group_id)) end,
        revote_pending = case when p_locked then false else revote_pending end,
        compos_opened_for = case when p_locked then everyone else compos_opened_for end
    where id = w.id;

  if p_locked and w.locked_at is null and m.scheduled_at > now() and (opened or (w.revote_pending
     and exists (select 1 from compositions where match_id = m.id)
     and not exists (select 1 from compositions where match_id = m.id and is_final))) then
    select coalesce(array_agg(distinct e.player_id), '{}') into players_of_match
      from selection_entries e where e.selection_id = w.id and e.player_id is not null;
    if cardinality(players_of_match) > 0 then
      insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
        values (m.group_id, m.id, 'composition_revote',
                case when w.revote_pending then '{}'::jsonb else jsonb_build_object('opened', true) end,
                players_of_match);
    end if;
  end if;
end
$$;

revoke execute on function public.set_selection_lock(uuid, boolean) from public, anon;
grant execute on function public.set_selection_lock(uuid, boolean) to authenticated;

-- 4. Titulaire retiré automatiquement : remplacé par le 1er remplaçant (064) ou, sans remplaçant,
--    les 10 se rouvrent s'ils étaient verrouillés --------------------------------------------------------
create or replace function private.remove_from_future_selections(pid uuid, from_day date, to_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  e record;
  promoted selection_entries;
  sel weekly_selections;
  game matches;
  players_of_match uuid[];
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
      select * into sel from weekly_selections where id = e.selection_id;
      -- Même règle qu'un remplacement publié : définitive annulée, tout le monde revote
      if exists (select 1 from compositions where match_id = e.match_id) then
        update compositions set is_final = false where match_id = e.match_id and is_final;
        delete from composition_votes v using compositions c
          where v.composition_id = c.id and c.match_id = e.match_id;
        if sel.locked_at is null or promoted.id is null then
          -- Les 10 ouverts (ou rouverts faute de remplaçant) : la demande de revote attend le cadenas (062)
          update weekly_selections set revote_pending = true where id = sel.id;
        else
          select * into game from matches where id = e.match_id;
          select coalesce(array_agg(distinct x.player_id), '{}') into players_of_match
            from selection_entries x where x.selection_id = sel.id and x.player_id is not null;
          if cardinality(players_of_match) > 0 then
            insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
              values (game.group_id, game.id, 'composition_revote', '{}'::jsonb, players_of_match);
          end if;
        end if;
      end if;
      -- Plus que 9 titulaires : le cadenas (qui demande 10 titulaires) s'ouvre
      if promoted.id is null and sel.locked_at is not null then
        update weekly_selections set locked_at = null, locked_by = null where id = sel.id;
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
revoke execute on function private.remove_from_future_selections(uuid, date, date) from public, anon, authenticated;

select private.record_migration(65);

-- Supabase relit la liste des fonctions tout de suite
notify pgrst, 'reload schema';
