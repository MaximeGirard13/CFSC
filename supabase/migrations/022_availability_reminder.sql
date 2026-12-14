-- Rappel des dispos : un admin relance, depuis l'onglet Dispos, les joueurs qui n'ont pas encore répondu.
--
-- Qui reçoit le rappel : les joueurs du groupe qui peuvent déjà répondre (dispos ouvertes à tous, ou
-- cochés en mode Sélection), qui n'ont pas encore de réponse pour ce match, qui ne sont ni blessés ni
-- absents ce jour-là, sauf l'admin qui relance. Le rappel est une notification « dispos » ciblée
-- (notifications_feed.recipient_ids) : elle part comme les autres vers send-push, seulement aux
-- joueurs qui ont laissé ce type de notification activé, et le toucher ouvre l'onglet Dispos.
--
-- Garde-fous : réservé aux admins (vérifié ici, pas seulement en cachant le bouton), match à venir
-- et non annulé, dispos ouvertes, au plus un rappel toutes les 3 heures par match.

alter table public.matches add column availability_reminded_at timestamptz;

create function public.remind_availability(p_match_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m matches;
  tz text;
  match_day date;
  recipients uuid[];
  me uuid;
  cooldown constant interval := interval '3 hours';
begin
  select * into m from matches where id = p_match_id for update;
  if m.id is null then raise exception 'Match introuvable'; end if;
  if not is_admin(m.group_id) then raise exception 'Réservé aux admins'; end if;
  if m.cancelled_at is not null then raise exception 'Ce match est annulé'; end if;
  if m.scheduled_at <= now() then raise exception 'Ce match a déjà commencé'; end if;
  if m.availability_mode = 'default' and now() < coalesce(m.availability_opens_at, m.scheduled_at) then
    raise exception 'Les dispos ne sont pas encore ouvertes';
  end if;
  if m.availability_reminded_at is not null and m.availability_reminded_at > now() - cooldown then
    raise exception 'Un rappel a déjà été envoyé à %. Prochain rappel possible à %.',
      to_char(m.availability_reminded_at at time zone (select timezone from groups where id = m.group_id), 'HH24"h"MI'),
      to_char((m.availability_reminded_at + cooldown) at time zone (select timezone from groups where id = m.group_id), 'HH24"h"MI');
  end if;

  select timezone into tz from groups where id = m.group_id;
  match_day := (m.scheduled_at at time zone tz)::date;
  me := current_player_id(m.group_id);

  select coalesce(array_agg(p.id order by p.id), '{}') into recipients
  from players p
  where p.group_id = m.group_id and p.deleted_at is null and p.anonymized_at is null
    and p.id is distinct from me
    and not exists (select 1 from availabilities a where a.match_id = m.id and a.player_id = p.id)
    -- même règle que absenceOn dans l'appli
    and not (p.is_injured and (p.injured_since is null or match_day >= p.injured_since)
             and (p.injured_until is null or match_day <= p.injured_until))
    and not (p.is_long_absent and (p.long_absent_since is null or match_day >= p.long_absent_since)
             and (p.long_absent_until is null or match_day <= p.long_absent_until))
    and (m.availability_mode <> 'players'
         or exists (select 1 from match_early_access e where e.match_id = m.id and e.player_id = p.id));

  if cardinality(recipients) = 0 then
    return jsonb_build_object('recipients', 0);
  end if;

  update matches set availability_reminded_at = now() where id = m.id;
  insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
  values (m.group_id, m.id, 'availability_opened',
          jsonb_build_object('scheduled_at', m.scheduled_at, 'reminder', true), recipients);
  return jsonb_build_object('recipients', cardinality(recipients));
end
$$;
revoke execute on function public.remind_availability(uuid) from public, anon;
grant execute on function public.remind_availability(uuid) to authenticated;
