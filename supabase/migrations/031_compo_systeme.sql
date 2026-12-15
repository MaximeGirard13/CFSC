-- Compos proposées par le système : quand les 10 publiés sont exactement ceux d'un match archivé,
-- sa compo est ajoutée aux propositions du match, sans auteur (elle ne compte dans la limite de personne)
-- et avec 0 vote. Une même répartition (même avec les maillots inversés) n'est proposée qu'une fois,
-- la plus récente, et pas du tout si elle est déjà proposée. Une seule fois par liste des 10 :
-- si un admin la supprime, elle ne revient pas.

alter table public.compositions add column if not exists is_system boolean not null default false;
alter table public.matches add column if not exists past_compositions_for text;

create or replace function public.suggest_past_compositions(p_match_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  everyone text;
  tz text;
  added integer;
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or current_player_id(m.group_id) is null then raise exception 'Accès refusé'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then return 0; end if;
  if exists (select 1 from compositions where match_id = m.id and is_final) then return 0; end if;
  everyone := private.starter_signature(m.id);
  if everyone is null or everyone is not distinct from m.past_compositions_for then return 0; end if;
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

-- Archivage : une compo du système est créditée « le système », pas « Joueur anonymisé »
create or replace function public.archive_composition(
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
    coalesce((select first_name from players where id = c.author_player_id),
             case when c.is_system then 'le système' else 'Joueur anonymisé' end),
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

revoke execute on function public.suggest_past_compositions(uuid) from anon;
