-- Profil commun (suite, règle de Maxime du 16/12/2026) : une modification faite par un
-- administrateur sur la fiche d'un membre s'applique aussi à toutes les fiches de ce membre
-- (tous ses groupes), comme quand le membre modifie lui-même son profil.
--
-- update_profile(fiche, champs) : le membre lui-même, ou un admin du groupe de cette fiche.
-- Un admin ne touche qu'aux champs de l'éditeur de membre (prénom, nom, surnom, poste, date de
-- naissance, absence longue durée) et peut seulement retirer une blessure (donnée de santé :
-- seul le joueur la déclare). Coordonnées, adresse et consentements restent au seul membre.
-- Fiche sans compte : seule cette fiche est modifiée.
create or replace function public.update_profile(p_player_id uuid, p_profile jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  p jsonb := coalesce(p_profile, '{}');
  target players;
  self boolean;
  k text;
begin
  select * into target from players where id = p_player_id and deleted_at is null and anonymized_at is null;
  if target.id is null or auth.uid() is null then raise exception 'Accès refusé'; end if;
  self := target.user_id is not distinct from auth.uid();
  if not self and not is_admin(target.group_id) then raise exception 'Accès refusé'; end if;

  for k in select jsonb_object_keys(p) loop
    if k not in ('first_name', 'last_name', 'nickname', 'birth_date', 'position', 'phone', 'home_address',
                 'home_lat', 'home_lon', 'is_injured', 'injured_until', 'is_long_absent', 'long_absent_until',
                 'share_contact_with_group', 'allow_external_geocoding') then
      raise exception 'Champ non modifiable : %', k;
    end if;
    if not self and k not in ('first_name', 'last_name', 'nickname', 'birth_date', 'position',
                              'is_long_absent', 'long_absent_until', 'is_injured') then
      raise exception 'Seul le membre peut modifier ce champ : %', k;
    end if;
  end loop;
  if not self and coalesce((p->>'is_injured')::boolean, false) and not target.is_injured then
    raise exception 'Seul le joueur concerné peut indiquer une blessure';
  end if;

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
  where id = target.id
     or (target.user_id is not null and user_id = target.user_id and deleted_at is null and anonymized_at is null
         and not private.group_frozen(group_id));
end
$$;
revoke execute on function public.update_profile(uuid, jsonb) from public, anon;
grant execute on function public.update_profile(uuid, jsonb) to authenticated;

-- Mon compte (058) passe désormais par la même fonction
create or replace function public.update_my_profile(p_player_id uuid, p_profile jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (
    select 1 from players where id = p_player_id and user_id = auth.uid() and deleted_at is null
  ) then
    raise exception 'Accès refusé';
  end if;
  perform public.update_profile(p_player_id, p_profile);
end
$$;
