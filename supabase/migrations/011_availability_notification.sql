-- Notification « les dispos sont ouvertes », envoyée une seule fois par match.
-- Elle part quand l'admin ouvre à tout le groupe, ou quand l'heure d'ouverture est atteinte.

alter type public.notification_type add value if not exists 'availability_opened';

alter table public.matches add column availability_announced_at timestamptz;

-- Préférences de notification : nouveau type activé par défaut, y compris pour les fiches existantes
alter table public.players alter column notification_prefs set default
  '{"match_rescheduled":{"push":true,"email":false},"selection_published":{"push":true,"email":false},"composition_final":{"push":true,"email":false},"availability_opened":{"push":true,"email":false}}';
update public.players
  set notification_prefs = notification_prefs || '{"availability_opened":{"push":true,"email":false}}'::jsonb
  where not (notification_prefs ? 'availability_opened');

-- Annonce les matchs dont la saisie est ouverte à tout le groupe et pas encore annoncés
create function private.announce_open_availability() returns integer
language plpgsql security definer set search_path = public as $$
declare
  m record;
  announced integer := 0;
begin
  for m in
    select id, group_id, scheduled_at from matches
    where cancelled_at is null and scheduled_at > now() and availability_announced_at is null
      and (availability_mode = 'all'
           or (availability_mode = 'default' and availability_opens_at <= now()))
    for update skip locked
  loop
    update matches set availability_announced_at = now() where id = m.id;
    insert into notifications_feed (group_id, match_id, type, payload)
    values (m.group_id, m.id, 'availability_opened', jsonb_build_object('scheduled_at', m.scheduled_at));
    announced := announced + 1;
  end loop;
  return announced;
end
$$;

-- Appelable par les membres connectés (l'appli le fait régulièrement) : sans risque, rien ne part deux fois
create function public.announce_open_availability() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  return private.announce_open_availability();
end
$$;
revoke execute on function public.announce_open_availability() from public, anon;
grant execute on function public.announce_open_availability() to authenticated;

-- Si l'ouverture est de nouveau fermée (ou repoussée), une prochaine ouverture sera annoncée
create function private.reset_availability_announcement() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.availability_mode is distinct from old.availability_mode
      or new.availability_opens_at is distinct from old.availability_opens_at)
     and not (new.availability_mode = 'all'
              or (new.availability_mode = 'default' and new.availability_opens_at <= now())) then
    new.availability_announced_at := null;
  end if;
  return new;
end
$$;
create trigger matches_reset_announcement before update on public.matches
  for each row execute function private.reset_availability_announcement();

-- Ouverture décidée par l'admin : annonce immédiate
create function private.announce_after_open_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform private.announce_open_availability();
  return null;
end
$$;
create trigger matches_announce_open after update of availability_mode, availability_opens_at
  on public.matches for each statement execute function private.announce_after_open_change();
