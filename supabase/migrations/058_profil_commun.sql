-- Profil commun à tous les groupes (règle de Maxime, 16/12/2026)
-- La fiche « Mon compte » est gérée au niveau de l'application : une modification s'applique
-- à toutes les fiches du même compte (une par groupe). Restent propres à chaque groupe :
-- rôle (admin, président, admin principal), préférences de notification, lecture de la cloche,
-- email de rattachement, consentement d'adhésion, disponibilités, sélections, votes…
--
-- Champs du profil commun : prénom, nom, surnom, date de naissance, poste, téléphone, adresse
-- (+ position GPS), blessure, absence longue durée, partage des coordonnées, géocodage externe.
-- La photo est aussi commune, mais son fichier est copié dans le dossier de chaque groupe
-- (stockage privé par groupe) : c'est l'appli qui s'en charge.

-- 1. Mise à jour de mon profil sur toutes mes fiches, en une seule requête (les triggers de chaque
--    fiche s'exécutent normalement : retrait des matchs si blessure, gardes, etc.).
--    Les groupes en cours de suppression (gelés) ne sont pas touchés, sauf la fiche d'où l'on modifie.
create or replace function public.update_my_profile(p_player_id uuid, p_profile jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  p jsonb := coalesce(p_profile, '{}');
  k text;
begin
  if auth.uid() is null or not exists (
    select 1 from players where id = p_player_id and user_id = auth.uid() and deleted_at is null
  ) then
    raise exception 'Accès refusé';
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('first_name', 'last_name', 'nickname', 'birth_date', 'position', 'phone', 'home_address',
                 'home_lat', 'home_lon', 'is_injured', 'injured_until', 'is_long_absent', 'long_absent_until',
                 'share_contact_with_group', 'allow_external_geocoding') then
      raise exception 'Champ non modifiable : %', k;
    end if;
  end loop;

  update players set
    first_name = case when p ? 'first_name' then p->>'first_name' else first_name end,
    last_name = case when p ? 'last_name' then p->>'last_name' else last_name end,
    nickname = case when p ? 'nickname' then p->>'nickname' else nickname end,
    birth_date = case when p ? 'birth_date' then (p->>'birth_date')::date else birth_date end,
    position = case when p ? 'position' then (p->>'position')::player_position else position end,
    phone = case when p ? 'phone' then p->>'phone' else phone end,
    home_address = case when p ? 'home_address' then p->>'home_address' else home_address end,
    home_lat = case when p ? 'home_lat' then (p->>'home_lat')::double precision else home_lat end,
    home_lon = case when p ? 'home_lon' then (p->>'home_lon')::double precision else home_lon end,
    is_injured = case when p ? 'is_injured' then (p->>'is_injured')::boolean else is_injured end,
    injured_until = case when p ? 'injured_until' then (p->>'injured_until')::date else injured_until end,
    is_long_absent = case when p ? 'is_long_absent' then (p->>'is_long_absent')::boolean else is_long_absent end,
    long_absent_until = case when p ? 'long_absent_until' then (p->>'long_absent_until')::date
                             else long_absent_until end,
    share_contact_with_group = case when p ? 'share_contact_with_group'
                                    then (p->>'share_contact_with_group')::boolean else share_contact_with_group end,
    allow_external_geocoding = case when p ? 'allow_external_geocoding'
                                    then (p->>'allow_external_geocoding')::boolean else allow_external_geocoding end
  where user_id = auth.uid() and deleted_at is null and anonymized_at is null
    and (id = p_player_id or not private.group_frozen(group_id));
end
$$;
revoke execute on function public.update_my_profile(uuid, jsonb) from public, anon;
grant execute on function public.update_my_profile(uuid, jsonb) to authenticated;

-- 2. Une fiche qui reçoit un compte (nouveau groupe rejoint, fiche reprise, rattachement par email)
--    prend le profil existant de ce compte : le profil de l'appli l'emporte sur ce qui a été saisi.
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
  new.first_name := ref.first_name;
  new.last_name := ref.last_name;
  new.nickname := ref.nickname;
  new.birth_date := ref.birth_date;
  new.position := ref.position;
  new.phone := ref.phone;
  new.home_address := ref.home_address;
  new.home_lat := ref.home_lat;
  new.home_lon := ref.home_lon;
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

-- Nom choisi pour passer après players_guard et players_guard_injury (ordre alphabétique)
drop trigger if exists players_profile_inherit on public.players;
create trigger players_profile_inherit before insert or update of user_id on public.players
  for each row execute function private.inherit_profile();

-- 3. Rattrapage : aligner les fiches actives d'un même compte.
--    Règle de fusion, champ par champ :
--    - prénom, poste, blessure et absence longue durée : la fiche modifiée le plus récemment ;
--    - nom, surnom, date de naissance, téléphone, adresse (+ GPS) : la valeur renseignée la plus
--      récente (on ne perd jamais une information remplie dans un seul groupe) ;
--    - partage des coordonnées et géocodage externe (consentements) : activés seulement s'ils
--      l'étaient dans tous les groupes (en cas de doute, le plus protecteur).
--    Les groupes en cours de suppression ne sont pas touchés.
with active as (
  select p.* from players p join groups g on g.id = p.group_id
  where p.user_id is not null and p.deleted_at is null and p.anonymized_at is null
    and g.deletion_scheduled_for is null
),
ref as (
  select user_id,
    (array_agg(first_name order by updated_at desc))[1] as first_name,
    (array_agg(last_name order by updated_at desc) filter (where last_name is not null))[1] as last_name,
    (array_agg(nickname order by updated_at desc) filter (where nickname is not null))[1] as nickname,
    (array_agg(birth_date order by updated_at desc) filter (where birth_date is not null))[1] as birth_date,
    (array_agg(position order by updated_at desc))[1] as position,
    (array_agg(phone order by updated_at desc) filter (where phone is not null))[1] as phone,
    (array_agg(home_address order by updated_at desc) filter (where home_address is not null))[1] as home_address,
    (array_agg(home_lat order by updated_at desc) filter (where home_address is not null))[1] as home_lat,
    (array_agg(home_lon order by updated_at desc) filter (where home_address is not null))[1] as home_lon,
    (array_agg(is_injured order by updated_at desc))[1] as is_injured,
    (array_agg(injured_since order by updated_at desc))[1] as injured_since,
    (array_agg(injured_until order by updated_at desc))[1] as injured_until,
    (array_agg(is_long_absent order by updated_at desc))[1] as is_long_absent,
    (array_agg(long_absent_since order by updated_at desc))[1] as long_absent_since,
    (array_agg(long_absent_until order by updated_at desc))[1] as long_absent_until,
    bool_and(share_contact_with_group) as share_contact_with_group,
    bool_and(allow_external_geocoding) as allow_external_geocoding
  from active group by user_id having count(*) > 1
)
update players p set
  first_name = r.first_name, last_name = r.last_name, nickname = r.nickname, birth_date = r.birth_date,
  position = r.position, phone = r.phone, home_address = r.home_address, home_lat = r.home_lat,
  home_lon = r.home_lon, is_injured = r.is_injured, injured_since = r.injured_since,
  injured_until = r.injured_until, is_long_absent = r.is_long_absent, long_absent_since = r.long_absent_since,
  long_absent_until = r.long_absent_until, share_contact_with_group = r.share_contact_with_group,
  allow_external_geocoding = r.allow_external_geocoding
from ref r
where p.user_id = r.user_id and p.id in (select id from active)
  and (p.first_name, p.last_name, p.nickname, p.birth_date, p.position, p.phone, p.home_address, p.home_lat,
       p.home_lon, p.is_injured, p.injured_since, p.injured_until, p.is_long_absent, p.long_absent_since,
       p.long_absent_until, p.share_contact_with_group, p.allow_external_geocoding)
  is distinct from
      (r.first_name, r.last_name, r.nickname, r.birth_date, r.position, r.phone, r.home_address, r.home_lat,
       r.home_lon, r.is_injured, r.injured_since, r.injured_until, r.is_long_absent, r.long_absent_since,
       r.long_absent_until, r.share_contact_with_group, r.allow_external_geocoding);

-- 4. Droit à l'effacement : le compte étant commun à tous les groupes, « Supprimer mon compte »
--    efface toutes ses fiches d'un coup (pour un seul groupe, il y a « Quitter le groupe »).
--    Motif de blocage (null si possible) : mêmes règles que l'effacement d'une fiche, groupe par groupe.
create or replace function public.account_deletion_blocker() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  p record;
begin
  if auth.uid() is null then raise exception 'Accès refusé'; end if;
  for p in
    select pl.*, g.name as group_name from players pl join groups g on g.id = pl.group_id
    where pl.user_id = auth.uid() and pl.deleted_at is null order by g.name
  loop
    if p.is_protected_default then
      return format('Tu es l’administrateur principal du groupe « %s » : ton compte ne peut pas être supprimé.', p.group_name);
    end if;
    if p.is_president then
      return format('Tu es président du groupe « %s » : transmets d’abord ton titre à un autre membre.', p.group_name);
    end if;
    if p.is_admin and not exists (
      select 1 from players where group_id = p.group_id and is_admin and deleted_at is null and id <> p.id
    ) then
      return format('Tu es le dernier administrateur du groupe « %s » : nomme d’abord un autre administrateur.', p.group_name);
    end if;
  end loop;
  return null;
end
$$;
revoke execute on function public.account_deletion_blocker() from public, anon;
grant execute on function public.account_deletion_blocker() to authenticated;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare
  blocker text := public.account_deletion_blocker();
  pid uuid;
begin
  if blocker is not null then raise exception '%', blocker; end if;
  perform set_config('app.group_freeze_bypass', 'on', true);
  for pid in select id from players where user_id = auth.uid() and deleted_at is null loop
    perform private.anonymize_player_core(pid);
  end loop;
  perform set_config('app.group_freeze_bypass', 'off', true);
end
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
