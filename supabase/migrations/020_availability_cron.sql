-- Notification « les dispos sont ouvertes » : à l'heure prévue même appli fermée, et ciblée en mode Sélection.
--
-- Qui reçoit quoi :
--   - « Automatique » (à l'heure d'ouverture) et « Ouvrir maintenant » : tout le groupe ;
--   - « Sélection » : seulement les joueurs cochés (et ceux ajoutés ensuite, une fois chacun).
-- Personne ne reçoit deux fois l'annonce pour la même ouverture : un joueur déjà prévenu par la
-- Sélection ne l'est pas de nouveau quand le groupe entier est ouvert.
-- La notification part ensuite comme les autres (notifications_feed → send-push), seulement vers les
-- membres qui ont activé ce type de notification. Une annonce ciblée n'est visible que de ses destinataires.

-- Destinataires d'une notification (vide = tout le groupe)
alter table public.notifications_feed add column recipient_ids uuid[];

drop policy notifications_read on public.notifications_feed;
create policy notifications_read on public.notifications_feed for select to authenticated
  using (is_approved_member(group_id)
         and (recipient_ids is null or current_player_id(group_id) = any (recipient_ids)));

-- Joueurs déjà prévenus de l'ouverture en cours (mode Sélection)
alter table public.matches add column availability_notified_ids uuid[] not null default '{}';

create or replace function private.announce_open_availability() returns integer
language plpgsql security definer set search_path = public as $$
declare
  m record;
  recipients uuid[];
  announced integer := 0;
begin
  for m in
    select id, group_id, scheduled_at, availability_mode, availability_notified_ids from matches
    where cancelled_at is null and scheduled_at > now() and availability_announced_at is null
      and (availability_mode in ('all', 'players')
           or (availability_mode = 'default' and availability_opens_at <= now()))
    for update skip locked
  loop
    if m.availability_mode = 'players' then
      -- Sélection : les joueurs cochés qui n'ont pas encore été prévenus
      select coalesce(array_agg(p.id order by p.id), '{}') into recipients
      from match_early_access e join players p on p.id = e.player_id
      where e.match_id = m.id and p.deleted_at is null and p.anonymized_at is null
        and not p.id = any (m.availability_notified_ids);
      if cardinality(recipients) = 0 then continue; end if;
      update matches set availability_notified_ids = availability_notified_ids || recipients where id = m.id;
    else
      -- Tout le groupe, sauf ceux déjà prévenus par une Sélection
      if cardinality(m.availability_notified_ids) = 0 then
        recipients := null;
      else
        select coalesce(array_agg(p.id order by p.id), '{}') into recipients from players p
        where p.group_id = m.group_id and p.deleted_at is null and p.anonymized_at is null
          and not p.id = any (m.availability_notified_ids);
      end if;
      update matches set availability_announced_at = now() where id = m.id;
      if cardinality(recipients) = 0 then continue; end if;
    end if;
    insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
    values (m.group_id, m.id, 'availability_opened', jsonb_build_object('scheduled_at', m.scheduled_at), recipients);
    announced := announced + 1;
  end loop;
  return announced;
end
$$;

-- Quand les dispos sont refermées (ou l'ouverture repoussée), la prochaine ouverture sera annoncée.
-- Passer de « tout le groupe » à « Sélection » ne referme rien pour ceux déjà prévenus.
create or replace function private.reset_availability_announcement() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.availability_mode is distinct from old.availability_mode
      or new.availability_opens_at is distinct from old.availability_opens_at)
     and new.availability_mode = 'default' and not new.availability_opens_at <= now() then
    new.availability_announced_at := null;
    new.availability_notified_ids := '{}';
  end if;
  return new;
end
$$;

-- Joueurs ajoutés à la Sélection : prévenus dès l'enregistrement
create trigger early_access_announce after insert on public.match_early_access
  for each statement execute function private.announce_after_open_change();

-- Tâche planifiée : crée le match de la semaine à venir s'il manque (sinon pas d'heure d'ouverture
-- à surveiller), puis annonce les ouvertures arrivées. Même règle de semaine que l'appli (upcomingWeekKey).
create function private.availability_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  today date;
  week date;
  kickoff timestamptz;
begin
  for g in select * from groups loop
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
  end loop;
  return private.announce_open_availability();
end
$$;
revoke execute on function private.availability_tick() from public;

-- Toutes les 2 minutes (Supabase, extension pg_cron). Si pg_cron n'est pas disponible, la migration
-- passe quand même : l'appli continue d'annoncer quand quelqu'un l'ouvre, comme avant.
do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('annonce-dispos', '*/2 * * * *', 'select private.availability_tick()');
exception when others then
  raise notice 'pg_cron indisponible : annonce faite par l''appli seulement (%)', sqlerrm;
end
$cron$;
