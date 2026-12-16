-- 057 : prévenir les administrateurs quand quelqu'un rejoint le groupe (demande de Maxime, 16/12/2026).
-- Une arrivée = une fiche de joueur qui se retrouve liée à un compte : inscription par le lien ou le code
-- d'invitation (join_group, nouvelle fiche ou fiche existante reprise), demande d'accès validée par un admin
-- (approve_account_request) ou fiche rattachée par son adresse email (link_auth_user). Un déclencheur sur
-- players couvre toutes ces voies. Destinataires : les administrateurs actifs du groupe, sauf la personne
-- qui arrive et sauf celui qui fait l'action (l'admin qui valide une demande le sait déjà). Le créateur
-- d'un groupe est seul dans son groupe : personne n'est prévenu. Groupe gelé par une suppression en cours
-- (052) : la notification est étouffée par notifications_mute_frozen. Réglable dans Mon compte
-- (préférence member_joined, activée par défaut : clé absente = activée).

alter type public.notification_type add value if not exists 'member_joined';

create or replace function private.notify_member_joined() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  admins uuid[];
begin
  if new.user_id is null or new.deleted_at is not null or new.anonymized_at is not null then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id then
    return null;
  end if;

  select coalesce(array_agg(id order by id), '{}') into admins from players
    where group_id = new.group_id and is_admin and deleted_at is null and id <> new.id
      and user_id is distinct from new.user_id and user_id is distinct from auth.uid();

  if cardinality(admins) > 0 then
    insert into notifications_feed (group_id, type, payload, recipient_ids)
      values (new.group_id, 'member_joined', jsonb_build_object(
        'name', trim(new.first_name || coalesce(' ' || nullif(trim(new.last_name), ''), ''))), admins);
  end if;
  return null;
end
$$;

revoke execute on function private.notify_member_joined() from public;

drop trigger if exists players_member_joined on public.players;
create trigger players_member_joined after insert or update of user_id on public.players
  for each row execute function private.notify_member_joined();

-- Nouvelles fiches : la préférence figure dans la valeur par défaut (les fiches existantes n'ont pas la clé,
-- ce qui vaut « activée »)
alter table public.players alter column notification_prefs set default
  '{"match_rescheduled":{"push":true,"email":false},"selection_published":{"push":true,"email":false},"composition_final":{"push":true,"email":false},"availability_opened":{"push":true,"email":false},"member_joined":{"push":true,"email":false}}';
