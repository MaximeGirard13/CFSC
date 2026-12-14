-- Ouverture automatique : règle commune à tous les matchs (« X jours avant, à telle heure »),
-- avec une exception possible sur un match précis (date d'ouverture propre à ce match).
-- Un match « réglé à part » n'est plus recalculé quand la règle commune change. Décocher l'exception
-- le remet sur la règle commune. Dans tous les cas, jamais avant la fin du match précédent.

alter table public.matches add column availability_opens_custom boolean not null default false;

create or replace function private.apply_opening_rule() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  floor_at timestamptz;
begin
  if tg_op = 'INSERT' then
    if not new.availability_opens_custom or new.availability_opens_at is null then
      new.availability_opens_custom := false;
      new.availability_opens_at := private.rule_opening(new.group_id, new.scheduled_at);
    end if;
  elsif new.availability_opens_custom and new.availability_opens_at is null then
    new.availability_opens_custom := false;
    new.availability_opens_at := private.rule_opening(new.group_id, new.scheduled_at);
  elsif not new.availability_opens_custom
        and (old.availability_opens_custom
             or (new.availability_mode = 'default' and old.availability_mode <> 'default')
             or (new.scheduled_at <> old.scheduled_at and old.availability_opens_at > now())) then
    new.availability_opens_at := private.rule_opening(new.group_id, new.scheduled_at);
  end if;

  floor_at := private.previous_match_end(new.group_id, new.scheduled_at, new.id);
  if floor_at is not null and (new.availability_opens_at is null or new.availability_opens_at < floor_at) then
    new.availability_opens_at := floor_at;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;

-- L'exception d'un match n'est jamais écrasée par la règle commune
create or replace function private.recompute_openings(p_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  for m in
    select id, group_id, scheduled_at from matches
    where group_id = p_group_id and availability_mode = 'default' and cancelled_at is null
      and not availability_opens_custom
      and scheduled_at > now() and availability_announced_at is null and availability_opens_at > now()
      and availability_opens_at is distinct from least(scheduled_at, greatest(
        private.rule_opening(group_id, scheduled_at), private.previous_match_end(group_id, scheduled_at, id)))
    order by scheduled_at
  loop
    update matches set availability_opens_at = private.rule_opening(m.group_id, m.scheduled_at) where id = m.id;
  end loop;
end
$$;
