-- Publier des 10 différents efface les compos du match (définitive comprise) et leurs votes,
-- puis repropose au nom du système celles déjà jouées avec ces 10 (après 031 et 032).
-- Republier la même liste (ordre ou remplaçants changés seulement) ne touche pas aux compos.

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
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;
  before := private.starter_signature(m.id);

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

  -- Les 10 ont changé : les compos (définitive comprise) ne collent plus, on les efface avec leurs votes,
  -- puis on repropose celles déjà jouées avec ces 10. Republier la même liste ne change rien.
  if before is distinct from private.starter_signature(m.id) then
    delete from compositions where match_id = m.id;
    update matches set past_compositions_for = null where id = m.id;
    perform public.suggest_past_compositions(m.id);
  end if;
end
$$;
