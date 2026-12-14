-- Ouverture automatique des dispos : une règle unique pour tous les matchs du groupe,
-- « X jours avant le match, à telle heure » (au lieu d'une date saisie match par match).
-- Garde-fou : jamais d'ouverture avant la fin du match précédent du groupe.
--   - Automatique : l'heure d'ouverture est repoussée à la fin du match précédent si besoin ;
--   - Ouvrir maintenant / Sélection : refusés tant que le match précédent n'est pas terminé.
-- Les matchs à venir pas encore ouverts suivent la nouvelle règle dès cette migration (les dates
-- saisies à la main sur ces matchs sont remplacées). Les dispos déjà ouvertes ne bougent pas.

alter table public.groups add column open_days_before smallint not null default 2
  check (open_days_before between 0 and 14);
-- Reprend l'ancien réglage « jour d'ouverture » : lundi pour un match le mercredi → 2 jours avant
update public.groups set open_days_before = ((match_weekday - default_open_weekday + 7) % 7);
grant update (open_days_before) on public.groups to authenticated;

-- Heure d'ouverture donnée par la règle du groupe
create function private.rule_opening(p_group_id uuid, p_scheduled_at timestamptz) returns timestamptz
language sql stable security definer set search_path = public as $$
  select (((p_scheduled_at at time zone g.timezone)::date - g.open_days_before) + g.default_open_time)
         at time zone g.timezone
  from groups g where g.id = p_group_id
$$;

-- Fin du dernier match (non annulé) du groupe avant celui-ci
create function private.previous_match_end(p_group_id uuid, p_scheduled_at timestamptz, p_match_id uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select max(scheduled_at + duration_min * interval '1 minute') from matches
  where group_id = p_group_id and id is distinct from p_match_id and cancelled_at is null
    and scheduled_at < p_scheduled_at
$$;

-- Avant chaque écriture d'un match (après guard_match, avant le remise à zéro de l'annonce)
create function private.apply_opening_rule() returns trigger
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
    if tg_op = 'UPDATE' and new.availability_mode in ('all', 'players')
       and new.availability_mode is distinct from old.availability_mode and floor_at > now() then
      raise exception 'Le match précédent n''est pas terminé : ouverture possible à partir du %',
        to_char(floor_at at time zone (select timezone from groups where id = new.group_id),
                'DD/MM "à" HH24"h"MI');
    end if;
  end if;
  new.availability_opens_at := least(new.availability_opens_at, new.scheduled_at);
  return new;
end
$$;
create trigger matches_opening before insert or update on public.matches
  for each row execute function private.apply_opening_rule();

-- Recalcule l'ouverture des matchs à venir pas encore ouverts (mode Automatique)
create function private.recompute_openings(p_group_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record;
begin
  -- La valeur écrite est ensuite ajustée par apply_opening_rule (plancher, coup d'envoi).
  -- Une seule ligne à la fois et seulement si besoin : pas d'écriture (ni d'annonce) inutile.
  for m in
    select id, group_id, scheduled_at from matches
    where group_id = p_group_id and availability_mode = 'default' and cancelled_at is null
      and scheduled_at > now() and availability_announced_at is null and availability_opens_at > now()
      and availability_opens_at is distinct from least(scheduled_at, greatest(
        private.rule_opening(group_id, scheduled_at), private.previous_match_end(group_id, scheduled_at, id)))
    order by scheduled_at
  loop
    update matches set availability_opens_at = private.rule_opening(m.group_id, m.scheduled_at) where id = m.id;
  end loop;
end
$$;

create function private.recompute_after_group_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform private.recompute_openings(new.id);
  return null;
end
$$;
create trigger groups_recompute_openings after update of open_days_before, default_open_time, timezone
  on public.groups for each row execute function private.recompute_after_group_change();

create function private.recompute_after_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform private.recompute_openings(new.group_id);
  return null;
end
$$;
create trigger matches_recompute_openings after insert or update of scheduled_at, duration_min, cancelled_at
  on public.matches for each row execute function private.recompute_after_match_change();

-- Les matchs à venir pas encore ouverts suivent la règle dès maintenant
do $$
declare g record;
begin
  for g in select id from groups loop perform private.recompute_openings(g.id); end loop;
end
$$;
