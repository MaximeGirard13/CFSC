-- 051 : les 10 se verrouillent tout seuls quand la compo définitive est choisie (à lancer après la 050).
-- Peut être relancée sans risque. Un admin peut toujours déverrouiller ensuite à la main.
-- Rattrapage : les matchs à venir qui ont déjà une compo définitive sont verrouillés tout de suite.

create or replace function private.lock_on_final_composition() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_final then
    update weekly_selections
      set locked_at = now(), locked_by = current_player_id(match_group_id(new.match_id))
      where match_id = new.match_id and locked_at is null;
  end if;
  return null;
end
$$;

drop trigger if exists lock_on_final_composition on public.compositions;
create trigger lock_on_final_composition after insert or update of is_final on public.compositions
  for each row execute function private.lock_on_final_composition();

update public.weekly_selections w
  set locked_at = now()
  from public.matches m
  where m.id = w.match_id and w.locked_at is null and m.scheduled_at > now()
    and exists (select 1 from public.compositions c where c.match_id = w.match_id and c.is_final);
