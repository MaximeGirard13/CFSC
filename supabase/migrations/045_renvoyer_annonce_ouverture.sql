-- 045 : chaque ouverture enregistrée dans Administration › Match & dispos renvoie la notification,
-- même si une annonce vient déjà de partir pour ce match (ex. Automatique → Ouvrir maintenant → Sélection).
-- Garde-fou : au moins 2 minutes entre deux notifications d'ouverture pour un même match.
-- Règles inchangées : Automatique / Ouvrir maintenant = tout le groupe, Sélection = seulement les joueurs cochés.

create or replace function public.reannounce_availability(p_match_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  last_sent timestamptz;
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.cancelled_at is not null or m.scheduled_at <= now() then return 'closed'; end if;
  -- Automatique pas encore ouvert : la notification partira à l'heure prévue
  if m.availability_mode = 'default' and not coalesce(m.availability_opens_at <= now(), false) then
    return 'scheduled';
  end if;
  select max(created_at) into last_sent from notifications_feed
  where match_id = m.id and type = 'availability_opened';
  if last_sent > now() - interval '2 minutes' then return 'cooldown'; end if;
  -- Nouvelle annonce : tout le monde (ou les joueurs cochés) est prévenu à nouveau
  update matches set availability_announced_at = null, availability_notified_ids = '{}' where id = m.id;
  perform private.announce_open_availability();
  return 'sent';
end
$$;
revoke execute on function public.reannounce_availability(uuid) from public, anon;
grant execute on function public.reannounce_availability(uuid) to authenticated;
