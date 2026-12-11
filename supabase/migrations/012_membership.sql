-- 1. Notifications : on ne garde que les 5 dernières par groupe
-- 2. Inscription directe avec le lien d'invitation (plus de validation par un admin)
-- 3. Création d'un groupe par un membre

create function private.trim_notifications() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from notifications_feed
  where group_id = new.group_id
    and id not in (
      select id from notifications_feed where group_id = new.group_id
      order by created_at desc, id limit 5);
  return null;
end
$$;
create trigger notifications_keep_five after insert on public.notifications_feed
  for each row execute function private.trim_notifications();

delete from public.notifications_feed n
using (
  select id, row_number() over (partition by group_id order by created_at desc, id) as rank
  from public.notifications_feed
) old_ones
where n.id = old_ones.id and old_ones.rank > 5;

-- Fiches sans compte ni email d'un groupe, que le nouvel arrivant peut reprendre (import rapide)
create function public.list_claimable_players(p_invite_code text)
returns table (id uuid, first_name text, nickname text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  return query
    select p.id, p.first_name, p.nickname
    from players p join groups g on g.id = p.group_id
    where g.invite_code = trim(coalesce(p_invite_code, ''))
      and p.user_id is null and p.email is null
      and p.deleted_at is null and p.anonymized_at is null
    order by p.first_name;
end
$$;

-- Rejoint un groupe grâce à son code d'invitation. Renvoie l'identifiant du groupe.
create function public.join_group(
  p_invite_code text, p_first_name text, p_last_name text, p_nickname text,
  p_birth_date date, p_position public.player_position, p_consent boolean,
  p_claim_player_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  u record;
  g groups;
  pid uuid;
begin
  select id, lower(email) as email into u from auth.users
    where id = auth.uid() and email_confirmed_at is not null;
  if u.id is null then raise exception 'Adresse email non confirmée'; end if;
  if not coalesce(p_consent, false) then raise exception 'Le consentement RGPD est obligatoire'; end if;
  if length(trim(coalesce(p_first_name, ''))) = 0 then raise exception 'Le prénom est obligatoire'; end if;

  select * into g from groups where invite_code = trim(coalesce(p_invite_code, ''));
  if g.id is null then raise exception 'Code d''invitation inconnu'; end if;

  if exists (select 1 from players where group_id = g.id and user_id = u.id and deleted_at is null) then
    return g.id;
  end if;
  if (select count(*) from players where user_id = u.id and deleted_at is null) >= 10 then
    raise exception 'Tu fais déjà partie de 10 groupes';
  end if;

  -- Libère l'email et le compte d'une ancienne fiche retirée
  update players set email = null where group_id = g.id and email = u.email and deleted_at is not null;
  update players set user_id = null where group_id = g.id and user_id = u.id and deleted_at is not null;

  if p_claim_player_id is not null then
    select id into pid from players
      where id = p_claim_player_id and group_id = g.id and user_id is null and email is null
        and deleted_at is null and anonymized_at is null;
    if pid is null then raise exception 'Cette fiche ne peut pas être reprise'; end if;
    update players set email = u.email, birth_date = coalesce(birth_date, p_birth_date),
      nickname = coalesce(nickname, nullif(left(trim(p_nickname), 40), '')),
      last_name = coalesce(last_name, nullif(left(trim(p_last_name), 60), '')),
      gdpr_consent_at = now() where id = pid;
    update players set user_id = u.id where id = pid;
  else
    insert into players (group_id, user_id, email, first_name, last_name, nickname, position, birth_date,
                         gdpr_consent_at)
    values (g.id, u.id, u.email, left(trim(p_first_name), 60), nullif(left(trim(p_last_name), 60), ''),
            nullif(left(trim(p_nickname), 40), ''), p_position, p_birth_date, now())
    returning id into pid;
  end if;

  delete from account_requests where user_id = u.id and status = 'pending';
  perform private.log_audit(g.id, 'member_joined', pid, jsonb_build_object('claimed', p_claim_player_id is not null));
  return g.id;
end
$$;

-- Crée un groupe dont l'appelant devient administrateur (il reprend les infos de sa fiche)
create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me players;
  account record;
  gid uuid;
  pid uuid;
  base text;
  candidate text;
  tries integer := 0;
begin
  select id, lower(email) as email into account from auth.users
    where id = auth.uid() and email_confirmed_at is not null;
  if account.id is null then raise exception 'Adresse email non confirmée'; end if;
  p_name := left(trim(coalesce(p_name, '')), 60);
  if length(p_name) < 2 then raise exception 'Donne un nom au groupe (2 caractères minimum)'; end if;

  select * into me from players where user_id = account.id and deleted_at is null order by created_at limit 1;
  if me.id is null then raise exception 'Rejoins d''abord un groupe avant d''en créer un'; end if;
  if (select count(*) from players where user_id = account.id and deleted_at is null) >= 10 then
    raise exception 'Tu fais déjà partie de 10 groupes';
  end if;

  base := trim(both '-' from regexp_replace(
    translate(lower(p_name), 'àâäáéèêëíîïóôöùûüúçñ', 'aaaaeeeeiiiooouuuucn'), '[^a-z0-9]+', '-', 'g'));
  if base = '' then base := 'groupe'; end if;
  candidate := base;
  while exists (select 1 from groups where slug = candidate) loop
    tries := tries + 1;
    candidate := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4 + tries);
  end loop;

  insert into groups (name, slug) values (p_name, candidate) returning id into gid;
  insert into players (group_id, user_id, email, first_name, last_name, nickname, position, birth_date,
                       is_admin, gdpr_consent_at)
  values (gid, account.id, account.email, me.first_name, me.last_name, me.nickname, me.position, me.birth_date,
          true, now())
  returning id into pid;

  perform private.log_audit(gid, 'group_created', pid);
  return gid;
end
$$;

revoke execute on function
  public.list_claimable_players(text),
  public.join_group(text, text, text, text, date, public.player_position, boolean, uuid),
  public.create_group(text)
from public, anon;
grant execute on function
  public.list_claimable_players(text),
  public.join_group(text, text, text, text, date, public.player_position, boolean, uuid),
  public.create_group(text)
to authenticated;
