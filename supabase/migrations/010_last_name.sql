-- Nom de famille des joueurs (facultatif, modifiable par le joueur et les admins)

alter table public.players add column last_name text
  check (last_name is null or length(last_name) <= 60);
alter table public.account_requests add column last_name text
  check (last_name is null or length(last_name) <= 60);

-- Nettoyage de la saisie, reprise depuis la demande d'accès au rattachement du compte,
-- et effacement à l'anonymisation (RGPD art. 17)
create function private.normalize_last_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.last_name := nullif(trim(new.last_name), '');
  if new.last_name is null and new.user_id is not null
     and (tg_op = 'INSERT' or old.user_id is distinct from new.user_id) then
    select r.last_name into new.last_name from account_requests r
      where r.user_id = new.user_id and r.group_id = new.group_id and r.last_name is not null
      order by r.created_at desc limit 1;
  end if;
  if new.anonymized_at is not null then new.last_name := null; end if;
  return new;
end
$$;
create trigger normalize_last_name before insert or update on public.players
  for each row execute function private.normalize_last_name();

-- Annuaire du groupe : le nom de famille est visible des membres
create or replace view public.players_directory with (security_barrier = true) as
  select id, group_id, first_name, nickname, position, birth_date, is_admin, is_protected_default,
         is_long_absent, long_absent_since, long_absent_until, is_injured, injured_since, injured_until,
         case when share_contact_with_group or user_id = auth.uid() or is_admin(group_id)
              then email end as email,
         user_id is not null as has_account,
         last_name
  from public.players
  where deleted_at is null and is_approved_member(group_id);

-- Demande d'accès : même fonction, avec le nom de famille en plus
drop function public.submit_access_request(text, text, text, date, public.player_position, boolean);
create function public.submit_access_request(
  p_invite_code text, p_first_name text, p_nickname text,
  p_birth_date date, p_position public.player_position, p_consent boolean,
  p_last_name text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  u record;
  gid uuid;
begin
  select id, lower(email) as email into u from auth.users
    where id = auth.uid() and email_confirmed_at is not null;
  if u.id is null then raise exception 'Adresse email non confirmée'; end if;
  if not coalesce(p_consent, false) then raise exception 'Le consentement RGPD est obligatoire'; end if;
  if length(trim(coalesce(p_first_name, ''))) = 0 then raise exception 'Le prénom est obligatoire'; end if;

  if nullif(trim(p_invite_code), '') is not null then
    select id into gid from groups where invite_code = trim(p_invite_code);
    if gid is null then raise exception 'Code d''invitation inconnu'; end if;
  else
    select coalesce(
      (select group_id from account_requests where user_id = u.id order by created_at desc limit 1),
      (select id from groups where is_default)) into gid;
  end if;
  if gid is null then raise exception 'Aucun groupe disponible'; end if;
  if is_approved_member(gid) then return; end if;

  delete from account_requests where user_id = u.id and status = 'pending' and group_id <> gid;

  insert into account_requests (group_id, user_id, email, first_name, last_name, nickname, birth_date,
                                position, gdpr_consent_at)
  values (gid, u.id, u.email, left(trim(p_first_name), 60), nullif(left(trim(p_last_name), 60), ''),
          nullif(left(trim(p_nickname), 40), ''), p_birth_date, p_position, now())
  on conflict (group_id, user_id) where status = 'pending' do update set
    first_name = excluded.first_name, last_name = excluded.last_name, nickname = excluded.nickname,
    birth_date = excluded.birth_date, position = excluded.position,
    gdpr_consent_at = excluded.gdpr_consent_at, created_at = now();
end
$$;
revoke execute on function public.submit_access_request(text, text, text, date, public.player_position, boolean, text)
  from public, anon;
grant execute on function public.submit_access_request(text, text, text, date, public.player_position, boolean, text)
  to authenticated;
