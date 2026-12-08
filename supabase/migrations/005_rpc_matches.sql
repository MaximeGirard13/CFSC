-- RPC : matchs, sélection, compositions, archivage

-- Crée le match par défaut d'une semaine (courante ou future) s'il n'en existe aucun
create function public.ensure_week_matches(p_group_id uuid, p_week_key date) returns void
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  kickoff timestamptz;
begin
  if not is_approved_member(p_group_id) then raise exception 'Accès refusé'; end if;
  select * into g from groups where id = p_group_id for update;
  if exists (select 1 from matches where group_id = p_group_id and week_key = p_week_key) then return; end if;
  kickoff := ((p_week_key - 3 + g.match_weekday) + g.default_kickoff) at time zone g.timezone;
  if kickoff <= now() or p_week_key > current_date + 120 then return; end if;
  insert into matches (group_id, week_key, scheduled_at, duration_min)
  values (p_group_id, p_week_key, kickoff, g.match_duration_min);
end
$$;

create function private.starter_signature(mid uuid) returns text
language sql stable security definer set search_path = public as $$
  select string_agg(coalesce(e.player_id::text, 'guest:' || e.guest_name), ','
                    order by coalesce(e.player_id::text, 'guest:' || e.guest_name))
  from selection_entries e join weekly_selections w on w.id = e.selection_id
  where w.match_id = mid and e.slot_type = 'starter'
$$;

-- Publication atomique des 10 + remplaçants. L'ordre du tableau fixe les rangs.
create function public.publish_selection(p_match_id uuid, p_entries jsonb) returns void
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
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;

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
end
$$;

create function public.propose_composition(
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

create function public.set_final_composition(p_composition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() then raise exception 'Match verrouillé'; end if;
  update compositions set is_final = false where match_id = m.id and is_final;
  update compositions set is_final = true where id = c.id;
  insert into notifications_feed (group_id, match_id, type, payload)
  values (m.group_id, m.id, 'composition_final', jsonb_build_object('title', c.title));
end
$$;

create function private.team_snapshot(team jsonb) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_agg(jsonb_build_object('key', k, 'name',
           case when k like 'guest:%' then substr(k, 7)
                else coalesce((select coalesce(nickname, first_name) from players where id::text = k), '?') end)
         order by ord)
  from jsonb_array_elements_text(team) with ordinality as t(k, ord)
$$;

create function public.archive_composition(
  p_composition_id uuid, p_score_turquoise smallint default null, p_score_noire smallint default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.cancelled_at is not null or now() < m.scheduled_at + make_interval(mins => m.duration_min) then
    raise exception 'Archivage possible uniquement une fois le match joué';
  end if;

  insert into composition_history (group_id, match_id, week_key, played_at, title, turquoise, noire,
    score_turquoise, score_noire, author_player_id, author_name, voters, archived_by)
  values (m.group_id, m.id, m.week_key, m.scheduled_at, c.title,
    private.team_snapshot(c.team_turquoise), private.team_snapshot(c.team_noire),
    p_score_turquoise, p_score_noire, c.author_player_id,
    coalesce((select first_name from players where id = c.author_player_id), 'Joueur anonymisé'),
    coalesce((select jsonb_agg(jsonb_build_object('key', p.id, 'name', coalesce(p.nickname, p.first_name)))
              from composition_votes v join players p on p.id = v.player_id where v.composition_id = c.id), '[]'),
    current_player_id(m.group_id))
  on conflict (match_id) do update set
    title = excluded.title, turquoise = excluded.turquoise, noire = excluded.noire,
    score_turquoise = excluded.score_turquoise, score_noire = excluded.score_noire,
    author_player_id = excluded.author_player_id, author_name = excluded.author_name,
    voters = excluded.voters, archived_by = excluded.archived_by, archived_at = now();
end
$$;

-- Homme du match : option du groupe, réservé aux 10, pendant 48 h après le match
create function public.can_vote_mvp(mid uuid, voter uuid, voted uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matches m join groups g on g.id = m.group_id
    where m.id = mid and g.mvp_vote_enabled and m.cancelled_at is null
      and voter = current_player_id(m.group_id)
      and now() >= m.scheduled_at + make_interval(mins => m.duration_min)
      and now() < m.scheduled_at + make_interval(mins => m.duration_min) + interval '48 hours'
      and (select count(*) from selection_entries e join weekly_selections w on w.id = e.selection_id
           where w.match_id = m.id and e.slot_type = 'starter' and e.player_id in (voter, voted)) = 2
  )
$$;
