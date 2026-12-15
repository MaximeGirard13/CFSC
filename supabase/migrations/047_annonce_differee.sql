-- 047 : une ouverture enregistrée moins de 2 minutes après la notification précédente n'est plus perdue.
-- Avant, « Enregistrer » était simplement refusé (« déjà envoyée il y a moins de 2 min »).
-- Maintenant, la notification est mise en attente et part toute seule dès que les 2 minutes sont écoulées
-- (tâche planifiée « annonce-dispos », toutes les 2 minutes), avec le mode d'ouverture du moment.
-- Une annonce partie il y a moins de 15 s vient de ce même enregistrement : pas de doublon.

alter table public.matches add column if not exists availability_reannounce_at timestamptz;

-- Renvoie l'annonce d'ouverture d'un match (sans contrôle de droits : appelée par la RPC ou la tâche planifiée)
create or replace function private.reannounce_match(p_match_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  last_sent timestamptz;
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or m.cancelled_at is not null or m.scheduled_at <= now() then
    update matches set availability_reannounce_at = null where id = p_match_id;
    return 'closed';
  end if;
  -- Automatique pas encore ouvert : la notification partira à l'heure prévue
  if m.availability_mode = 'default' and not coalesce(m.availability_opens_at <= now(), false) then
    update matches set availability_reannounce_at = null where id = m.id;
    return 'scheduled';
  end if;
  select max(created_at) into last_sent from notifications_feed
  where match_id = m.id and type = 'availability_opened';
  -- Annonce partie à l'instant, par ce même enregistrement (changement de mode, joueurs cochés) : rien à ajouter
  if last_sent > now() - interval '15 seconds' then
    update matches set availability_reannounce_at = null where id = m.id;
    return 'sent';
  end if;
  if last_sent > now() - interval '2 minutes' then
    -- Trop tôt : en attente, la tâche planifiée l'enverra
    update matches set availability_reannounce_at = last_sent + interval '2 minutes' where id = m.id;
    return 'queued';
  end if;
  update matches
  set availability_announced_at = null, availability_notified_ids = '{}', availability_reannounce_at = null
  where id = m.id;
  perform private.announce_open_availability();
  return 'sent';
end
$$;
revoke execute on function private.reannounce_match(uuid) from public;

create or replace function public.reannounce_availability(p_match_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  gid uuid;
begin
  select group_id into gid from matches where id = p_match_id;
  if gid is null or not is_admin(gid) then raise exception 'Réservé aux administrateurs'; end if;
  return private.reannounce_match(p_match_id);
end
$$;
revoke execute on function public.reannounce_availability(uuid) from public, anon;
grant execute on function public.reannounce_availability(uuid) to authenticated;

-- Tâche planifiée (reprise de 044) : crée les matchs, envoie les annonces en attente, puis les ouvertures
create or replace function private.availability_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  today date;
  week date;
  pending uuid;
begin
  for g in select * from groups loop
    begin
      today := (now() at time zone g.timezone)::date;
      week := today + (3 - extract(isodow from today)::integer); -- la clé d'une semaine est son mercredi
      perform private.ensure_slot_matches(g.id, week);
      perform private.ensure_slot_matches(g.id, week + 7);
    exception when others then
      raise warning 'annonce-dispos : matchs de la semaine non créés pour le groupe % (%)', g.id, sqlerrm;
    end;
  end loop;
  for pending in select id from matches where availability_reannounce_at <= now() loop
    begin
      perform private.reannounce_match(pending);
    exception when others then
      raise warning 'annonce-dispos : annonce en attente non envoyée pour le match % (%)', pending, sqlerrm;
    end;
  end loop;
  return private.announce_open_availability();
end
$$;
