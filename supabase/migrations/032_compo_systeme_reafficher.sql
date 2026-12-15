-- À lancer après 031. Un admin peut réafficher les compos du système qu'il a supprimées :
-- suggest_past_compositions(match, true) les recrée même si elles ont déjà été proposées
-- pour cette liste des 10 (0 vote, toujours sans auteur).

drop function if exists public.suggest_past_compositions(uuid);

create or replace function public.suggest_past_compositions(p_match_id uuid, p_force boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  everyone text;
  tz text;
  added integer;
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or current_player_id(m.group_id) is null then raise exception 'Accès refusé'; end if;
  if p_force and not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then return 0; end if;
  if exists (select 1 from compositions where match_id = m.id and is_final) then return 0; end if;
  everyone := private.starter_signature(m.id);
  if everyone is null or (not p_force and everyone is not distinct from m.past_compositions_for) then return 0; end if;
  if (select count(*) from selection_entries e join weekly_selections w on w.id = e.selection_id
      where w.match_id = m.id and e.slot_type = 'starter') <> 10 then return 0; end if;
  select timezone into tz from groups where id = m.group_id;

  insert into compositions (match_id, title, author_player_id, team_turquoise, team_noire,
                            signature, selection_signature, is_system)
  select distinct on (least(p.sig, p.flipped)) m.id, 'Compo du ' || to_char(p.played_at at time zone tz, 'DD/MM/YYYY'), null,
         p.turquoise, p.noire, p.sig, everyone, true
  from (
    select h.played_at,
           (select jsonb_agg(x->>'key' order by o) from jsonb_array_elements(h.turquoise) with ordinality t(x, o)) turquoise,
           (select jsonb_agg(x->>'key' order by o) from jsonb_array_elements(h.noire) with ordinality t(x, o)) noire,
           (select string_agg(x->>'key', ',' order by x->>'key') from jsonb_array_elements(h.turquoise) x) || '|' ||
           (select string_agg(x->>'key', ',' order by x->>'key') from jsonb_array_elements(h.noire) x) sig,
           (select string_agg(x->>'key', ',' order by x->>'key') from jsonb_array_elements(h.noire) x) || '|' ||
           (select string_agg(x->>'key', ',' order by x->>'key') from jsonb_array_elements(h.turquoise) x) flipped,
           (select string_agg(x->>'key', ',' order by x->>'key')
              from jsonb_array_elements(h.turquoise || h.noire) x) players
    from composition_history h
    where h.group_id = m.group_id and h.match_id <> m.id
      and jsonb_array_length(h.turquoise) = 5 and jsonb_array_length(h.noire) = 5
  ) p
  where p.players = everyone
    and not exists (select 1 from compositions c where c.match_id = m.id and c.signature in (p.sig, p.flipped))
  order by least(p.sig, p.flipped), p.played_at desc;
  get diagnostics added = row_count;

  update matches set past_compositions_for = everyone where id = m.id;
  return added;
end
$$;

revoke execute on function public.suggest_past_compositions(uuid, boolean) from anon;
