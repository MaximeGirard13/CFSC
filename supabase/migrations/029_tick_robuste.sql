-- Tâche planifiée « annonce-dispos » plus robuste : un problème en créant le match de la semaine à venir
-- d'un groupe (réglages incohérents, match supprimé, groupe d'essai…) ne bloque plus les annonces.
-- Avant, une seule erreur annulait tout le passage, donc aucune annonce ne partait, pour aucun groupe.

create or replace function private.availability_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  today date;
  week date;
  kickoff timestamptz;
begin
  for g in select * from groups loop
    begin
      today := (now() at time zone g.timezone)::date;
      week := today + (3 - extract(isodow from today)::integer); -- la clé d'une semaine est son mercredi
      if today > week - 3 + g.match_weekday then week := week + 7; end if;
      if not exists (select 1 from matches where group_id = g.id and week_key = week) then
        kickoff := ((week - 3 + g.match_weekday) + g.default_kickoff) at time zone g.timezone;
        if kickoff > now() then
          insert into matches (group_id, week_key, scheduled_at, duration_min)
          values (g.id, week, kickoff, g.match_duration_min);
        end if;
      end if;
    exception when others then
      raise warning 'annonce-dispos : match de la semaine non créé pour le groupe % (%)', g.id, sqlerrm;
    end;
  end loop;
  return private.announce_open_availability();
end
$$;
revoke execute on function private.availability_tick() from public;
