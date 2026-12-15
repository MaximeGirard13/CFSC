-- 039 : chaque match de la semaine (1, 2, 3) a sa propre ouverture automatique des dispos.
-- Match 1 : groups.open_days_before / default_open_time (inchangé).
-- Matchs 2 et 3 : extra_matches[n].open_days_before / open_time, sinon ceux du match 1.
-- matches.slot retient le rang du match (1 par défaut : les matchs existants restent des matchs 1).

alter table public.matches add column if not exists slot smallint not null default 1;
alter table public.matches drop constraint if exists matches_slot_check;
alter table public.matches add constraint matches_slot_check check (slot between 1 and 3);

create or replace function private.slot_opening(p_group_id uuid, p_scheduled_at timestamptz, p_slot smallint)
returns timestamptz
language sql stable security definer set search_path = public as $$
  select (((p_scheduled_at at time zone g.timezone)::date
           - coalesce(case when p_slot > 1 then (g.extra_matches -> (p_slot - 2) ->> 'open_days_before')::integer end,
                      g.open_days_before))
          + coalesce(case when p_slot > 1 then (g.extra_matches -> (p_slot - 2) ->> 'open_time')::time end,
                     g.default_open_time))
         at time zone g.timezone
  from groups g where g.id = p_group_id
$$;
revoke execute on function private.slot_opening(uuid, timestamptz, smallint) from public;

-- Reprise de 028, avec le rang du match
create or replace function private.apply_opening_rule() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  floor_at timestamptz;
begin
  if tg_op = 'INSERT' then
    if not new.availability_opens_custom or new.availability_opens_at is null then
      new.availability_opens_custom := false;
      new.availability_opens_at := private.slot_opening(new.group_id, new.scheduled_at, new.slot);
    end if;
  elsif new.availability_opens_custom and new.availability_opens_at is null then
    new.availability_opens_custom := false;
    new.availability_opens_at := private.slot_opening(new.group_id, new.scheduled_at, new.slot);
  elsif not new.availability_opens_custom
        and (old.availability_opens_custom
             or (new.availability_mode = 'default' and old.availability_mode <> 'default')
             or (new.scheduled_at <> old.scheduled_at and old.availability_opens_at > now())) then
    new.availability_opens_at := private.slot_opening(new.group_id, new.scheduled_at, new.slot);
  end if;

  -- Règle par défaut seulement : un match réglé à part garde exactement sa date
  floor_at := case when new.availability_opens_custom then null
                   else private.previous_match_end(new.group_id, new.scheduled_at, new.id) end;
  if floor_at is not null and (new.availability_opens_at is null or new.availability_opens_at < floor_at) then
    new.availability_opens_at := floor_at;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;

-- Reprise de 027, avec le rang du match
create or replace function private.recompute_openings(p_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  for m in
    select id, group_id, scheduled_at, slot from matches
    where group_id = p_group_id and availability_mode = 'default' and cancelled_at is null
      and not availability_opens_custom
      and scheduled_at > now() and availability_announced_at is null and availability_opens_at > now()
      and availability_opens_at is distinct from least(scheduled_at, greatest(
        private.slot_opening(group_id, scheduled_at, slot), private.previous_match_end(group_id, scheduled_at, id)))
    order by scheduled_at
  loop
    update matches set availability_opens_at = private.slot_opening(m.group_id, m.scheduled_at, m.slot) where id = m.id;
  end loop;
end
$$;

-- Changer les réglages des matchs 2 et 3 recalcule aussi les ouvertures
drop trigger if exists groups_recompute_openings on public.groups;
create trigger groups_recompute_openings after update of open_days_before, default_open_time, timezone, extra_matches
  on public.groups for each row execute function private.recompute_after_group_change();
