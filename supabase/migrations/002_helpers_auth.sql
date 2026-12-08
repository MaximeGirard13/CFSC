-- Fonctions d'autorisation et rattachement des comptes Supabase Auth

create function public.current_player_id(gid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from players
  where group_id = gid and user_id = auth.uid() and deleted_at is null and anonymized_at is null
$$;

create function public.is_approved_member(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select current_player_id(gid) is not null
$$;

create function public.is_admin(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from players where id = current_player_id(gid) and is_admin)
$$;

create function public.match_group_id(mid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select group_id from matches where id = mid
$$;

-- Fenêtre de saisie des disponibilités (même règle que src/domain/availabilityWindow.ts)
create function public.can_edit_availability(mid uuid, pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matches m
    join players p on p.id = pid and p.group_id = m.group_id and p.deleted_at is null
    where m.id = mid and m.cancelled_at is null and now() < m.scheduled_at
      and (
        is_admin(m.group_id)
        or (pid = current_player_id(m.group_id) and (
              m.availability_mode = 'all'
              or (m.availability_mode = 'default' and now() >= coalesce(m.availability_opens_at, m.scheduled_at))
              or (m.availability_mode = 'players' and exists (
                    select 1 from match_early_access e where e.match_id = m.id and e.player_id = pid))
        ))
      )
  )
$$;

create function private.hash_id(value uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when value is null then null else
    substr(encode(sha256(convert_to(value::text || (select salt from private.audit_salt limit 1), 'UTF8')), 'hex'), 1, 16)
  end
$$;

create function private.log_audit(gid uuid, action text, target uuid, details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into gdpr_audit_logs (group_id, actor_hash, action, target_hash, details)
  values (gid, private.hash_id(auth.uid()), action, private.hash_id(target), details)
$$;

-- Rattache un compte à sa fiche, ou crée une demande d'accès.
-- Sécurité : uniquement pour un email CONFIRMÉ (sinon usurpation possible).
create function private.link_auth_user(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  u record;
  gid uuid;
begin
  select id, lower(email) as email, email_confirmed_at, coalesce(raw_user_meta_data, '{}'::jsonb) as meta
    into u from auth.users where id = uid;
  if u.id is null or u.email is null or u.email_confirmed_at is null then
    return;
  end if;

  update players p set user_id = u.id
  where p.email = u.email and p.user_id is null and p.deleted_at is null and p.anonymized_at is null
    and not exists (select 1 from players o where o.group_id = p.group_id and o.user_id = u.id);

  if exists (select 1 from players where user_id = u.id and deleted_at is null) then
    delete from account_requests where user_id = u.id and status = 'pending';
    return;
  end if;

  if exists (select 1 from account_requests where user_id = u.id) then
    return;
  end if;

  select id into gid from groups where invite_code = u.meta ->> 'invite_code';
  if gid is null then
    select id into gid from groups where is_default;
  end if;
  if gid is null then
    return;
  end if;

  insert into account_requests (group_id, user_id, email, first_name)
  values (gid, u.id, u.email,
          left(coalesce(u.meta ->> 'given_name', u.meta ->> 'first_name',
                        split_part(u.meta ->> 'full_name', ' ', 1), ''), 60));
end
$$;

create function private.on_auth_user_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform private.link_auth_user(new.id);
  return new;
end
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.on_auth_user_change();

create trigger on_auth_user_confirmed
  after update of email_confirmed_at, email on auth.users
  for each row execute function private.on_auth_user_change();
