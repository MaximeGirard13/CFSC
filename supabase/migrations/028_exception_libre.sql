-- Un match « réglé à part » garde exactement la date choisie, même avant la fin du match précédent.
-- Le garde-fou « jamais avant la fin du match précédent » ne vaut plus que pour la règle commune.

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

  -- Règle commune seulement : un match réglé à part garde exactement sa date
  floor_at := case when new.availability_opens_custom then null
                   else private.previous_match_end(new.group_id, new.scheduled_at, new.id) end;
  if floor_at is not null and (new.availability_opens_at is null or new.availability_opens_at < floor_at) then
    new.availability_opens_at := floor_at;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;
