-- « Ouvrir maintenant » et « Sélection » ouvrent tout de suite, sans tenir compte de l'ouverture
-- automatique : ni de la règle « X jours avant », ni de la fin du match précédent.
-- Ce garde-fou ne s'applique plus qu'au mode Automatique (heure d'ouverture repoussée si besoin).

create or replace function private.apply_opening_rule() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  floor_at timestamptz;
begin
  if tg_op = 'INSERT'
     or (new.availability_mode = 'default' and old.availability_mode <> 'default')
     or (new.scheduled_at <> old.scheduled_at and old.availability_opens_at > now()) then
    new.availability_opens_at := private.rule_opening(new.group_id, new.scheduled_at);
  end if;

  floor_at := private.previous_match_end(new.group_id, new.scheduled_at, new.id);
  if floor_at is not null then
    if new.availability_opens_at is null or new.availability_opens_at < floor_at then
      new.availability_opens_at := floor_at;
    end if;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;
