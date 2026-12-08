-- RPC : inscription, validation, gestion des membres

create function public.claim_player_profile() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform private.link_auth_user(auth.uid());
end
$$;

-- Complète (ou crée) la demande d'accès de l'utilisateur connecté
create function public.submit_access_request(
  p_invite_code text, p_first_name text, p_nickname text,
  p_birth_date date, p_position public.player_position, p_consent boolean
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

  insert into account_requests (group_id, user_id, email, first_name, nickname, birth_date, position, gdpr_consent_at)
  values (gid, u.id, u.email, left(trim(p_first_name), 60), nullif(left(trim(p_nickname), 40), ''),
          p_birth_date, p_position, now())
  on conflict (group_id, user_id) where status = 'pending' do update set
    first_name = excluded.first_name, nickname = excluded.nickname, birth_date = excluded.birth_date,
    position = excluded.position, gdpr_consent_at = excluded.gdpr_consent_at, created_at = now();
end
$$;

-- Valide une demande : nouvelle fiche, ou fusion avec une fiche existante sans compte
create function public.approve_account_request(p_request_id uuid, p_merge_player_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r account_requests;
  pid uuid;
begin
  select * into r from account_requests where id = p_request_id and status = 'pending' for update;
  if r.id is null or not is_admin(r.group_id) then raise exception 'Demande introuvable'; end if;
  if r.gdpr_consent_at is null then raise exception 'La personne n''a pas encore complété sa demande'; end if;

  -- Libère l'email d'une éventuelle ancienne fiche retirée
  update players set email = null where group_id = r.group_id and email = r.email and deleted_at is not null;
  update players set user_id = null where group_id = r.group_id and user_id = r.user_id and deleted_at is not null;

  if p_merge_player_id is null then
    insert into players (group_id, user_id, email, first_name, nickname, position, birth_date, gdpr_consent_at)
    values (r.group_id, r.user_id, r.email, r.first_name, r.nickname, r.position, r.birth_date, r.gdpr_consent_at)
    returning id into pid;
  else
    select id into pid from players
      where id = p_merge_player_id and group_id = r.group_id and user_id is null
        and email is null and deleted_at is null;
    if pid is null then raise exception 'Cette fiche ne peut pas être fusionnée'; end if;
    update players set email = r.email, birth_date = coalesce(birth_date, r.birth_date),
      nickname = coalesce(nickname, r.nickname), gdpr_consent_at = r.gdpr_consent_at where id = pid;
    update players set user_id = r.user_id where id = pid;
  end if;

  update account_requests set status = 'approved', reviewed_at = now(),
    reviewed_by = current_player_id(r.group_id), player_id = pid where id = r.id;
  perform private.log_audit(r.group_id, 'request_approved', pid,
    jsonb_build_object('merged', p_merge_player_id is not null));
  return pid;
end
$$;

create function public.reject_account_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r account_requests;
begin
  select * into r from account_requests where id = p_request_id and status = 'pending';
  if r.id is null or not is_admin(r.group_id) then raise exception 'Demande introuvable'; end if;
  update account_requests set status = 'rejected', reviewed_at = now(),
    reviewed_by = current_player_id(r.group_id) where id = r.id;
  perform private.log_audit(r.group_id, 'request_rejected', r.user_id);
end
$$;

create function public.remove_player(p_player_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  p players;
begin
  select * into p from players where id = p_player_id and deleted_at is null;
  if p.id is null or not is_admin(p.group_id) then raise exception 'Joueur introuvable'; end if;
  if p.is_protected_default then raise exception 'L''administrateur principal est protégé'; end if;

  perform private.remove_from_future_selections(p.id, null, null);
  delete from availabilities a using matches m
    where a.match_id = m.id and a.player_id = p.id and m.scheduled_at > now();
  delete from account_requests where user_id = p.user_id and group_id = p.group_id;
  update players set deleted_at = now(), deleted_reason = left(p_reason, 200), is_admin = false,
    email = null, user_id = null where id = p.id;
  perform private.log_audit(p.group_id, 'player_removed', p.id, jsonb_build_object('reason', left(p_reason, 200)));
end
$$;

create function public.bulk_create_players(p_group_id uuid, p_names text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n text;
  created integer := 0;
begin
  if not is_admin(p_group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if cardinality(p_names) > 100 then raise exception '100 noms maximum'; end if;
  foreach n in array p_names loop
    n := left(trim(n), 60);
    if n <> '' and not exists (
      select 1 from players where group_id = p_group_id and deleted_at is null and lower(first_name) = lower(n)
    ) then
      insert into players (group_id, first_name) values (p_group_id, n);
      created := created + 1;
    end if;
  end loop;
  return created;
end
$$;

create function public.regenerate_invite_code(p_group_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not is_admin(p_group_id) then raise exception 'Réservé aux administrateurs'; end if;
  update groups set invite_code = code where id = p_group_id;
  return code;
end
$$;
