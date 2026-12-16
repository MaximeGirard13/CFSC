-- Reprise d'une fiche pré-créée par l'admin : on garde tout ce que l'admin avait rempli.
-- 1. La liste des fiches à reprendre dit quels champs sont déjà renseignés (nom, date de naissance :
--    on ne les dévoile pas, on indique seulement qu'ils existent) et donne le poste, pour que le
--    formulaire ne redemande que ce qui manque.
-- 2. Profil commun (058) : une fiche qui reçoit un compte prend le profil du compte, mais un champ
--    vide du profil n'efface plus ce que la fiche contenait (nom, surnom, naissance, téléphone, adresse).
-- 3. Et dans l'autre sens : ce que la fiche apporte complète les champs vides du profil dans les
--    autres groupes du compte (le profil reste le même partout).

-- 1.
drop function if exists public.list_claimable_players(text);
create function public.list_claimable_players(p_invite_code text)
returns table (id uuid, first_name text, nickname text, "position" public.player_position,
               has_last_name boolean, has_birth_date boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  return query
    select p.id, p.first_name, p.nickname, p.position, p.last_name is not null, p.birth_date is not null
    from players p join groups g on g.id = p.group_id
    where g.invite_code = trim(coalesce(p_invite_code, ''))
      and p.user_id is null and p.email is null
      and p.deleted_at is null and p.anonymized_at is null
    order by p.first_name;
end
$$;
revoke execute on function public.list_claimable_players(text) from public, anon;
grant execute on function public.list_claimable_players(text) to authenticated;

-- 2.
create or replace function private.inherit_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ref players;
begin
  if new.user_id is null or new.deleted_at is not null or new.anonymized_at is not null
     or (tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id) then
    return new;
  end if;
  select * into ref from players
    where user_id = new.user_id and id <> new.id and deleted_at is null and anonymized_at is null
    order by updated_at desc limit 1;
  if ref.id is null then return new; end if;
  -- Toujours renseignés : le profil du compte l'emporte
  new.first_name := ref.first_name;
  new.position := ref.position;
  -- Facultatifs : le profil l'emporte s'il est rempli, sinon on garde la fiche
  new.last_name := coalesce(ref.last_name, new.last_name);
  new.nickname := coalesce(ref.nickname, new.nickname);
  new.birth_date := coalesce(ref.birth_date, new.birth_date);
  new.phone := coalesce(ref.phone, new.phone);
  if ref.home_address is not null then
    new.home_address := ref.home_address;
    new.home_lat := ref.home_lat;
    new.home_lon := ref.home_lon;
  end if;
  -- Blessure, absence longue et consentements : l'état actuel de la personne (son compte)
  new.is_injured := ref.is_injured;
  new.injured_since := ref.injured_since;
  new.injured_until := ref.injured_until;
  new.is_long_absent := ref.is_long_absent;
  new.long_absent_since := ref.long_absent_since;
  new.long_absent_until := ref.long_absent_until;
  new.share_contact_with_group := ref.share_contact_with_group;
  new.allow_external_geocoding := ref.allow_external_geocoding;
  return new;
end
$$;
revoke execute on function private.inherit_profile() from public;

-- 3.
create or replace function private.share_profile_gaps() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null or new.deleted_at is not null or new.anonymized_at is not null
     or (tg_op = 'UPDATE' and old.user_id is not distinct from new.user_id) then
    return null;
  end if;
  update players p set
    last_name = coalesce(p.last_name, new.last_name),
    nickname = coalesce(p.nickname, new.nickname),
    birth_date = coalesce(p.birth_date, new.birth_date),
    phone = coalesce(p.phone, new.phone),
    home_address = coalesce(p.home_address, new.home_address),
    home_lat = case when p.home_address is null then new.home_lat else p.home_lat end,
    home_lon = case when p.home_address is null then new.home_lon else p.home_lon end
  from groups g
  where g.id = p.group_id and g.deletion_scheduled_for is null
    and p.user_id = new.user_id and p.id <> new.id and p.deleted_at is null and p.anonymized_at is null
    and ((p.last_name is null and new.last_name is not null)
      or (p.nickname is null and new.nickname is not null)
      or (p.birth_date is null and new.birth_date is not null)
      or (p.phone is null and new.phone is not null)
      or (p.home_address is null and new.home_address is not null));
  return null;
end
$$;
revoke execute on function private.share_profile_gaps() from public;

drop trigger if exists players_profile_share on public.players;
create trigger players_profile_share after insert or update of user_id on public.players
  for each row execute function private.share_profile_gaps();

select private.record_migration(66);

-- Supabase relit la liste des fonctions tout de suite
notify pgrst, 'reload schema';
