-- 060 : prévenir un membre quand un administrateur modifie sa fiche profil (demande de Maxime,
-- 16/12/2026), avec la liste des champs modifiés. Notification « profile_edited » envoyée au seul membre,
-- dans le groupe où l'admin a fait la modification (son téléphone la reçoit quel que soit le groupe
-- ouvert). Toujours envoyée (pas de réglage pour la couper) : c'est une information sur ses données.
-- Rien n'est envoyé si rien ne change, si le membre modifie lui-même, ou pour une fiche sans compte.
-- Reprend update_profile (059) et ajoute le calcul des champs modifiés.

alter type public.notification_type add value if not exists 'profile_edited';

create or replace function public.update_profile(p_player_id uuid, p_profile jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  p jsonb := coalesce(p_profile, '{}');
  target players;
  self boolean;
  k text;
  changed text[] := '{}';
  editor players;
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

  -- Ce qu'un admin change réellement sur la fiche (libellés affichés dans la notification)
  if not self and target.user_id is not null then
    if p ? 'first_name' and trim(p->>'first_name') is distinct from target.first_name then
      changed := changed || 'prénom'::text; end if;
    if p ? 'last_name' and nullif(trim(p->>'last_name'), '') is distinct from nullif(trim(target.last_name), '') then
      changed := changed || 'nom'::text; end if;
    if p ? 'nickname' and nullif(p->>'nickname', '') is distinct from target.nickname then
      changed := changed || 'surnom'::text; end if;
    if p ? 'birth_date' and (p->>'birth_date')::date is distinct from target.birth_date then
      changed := changed || 'date de naissance'::text; end if;
    if p ? 'position' and (p->>'position')::player_position is distinct from target.position then
      changed := changed || 'poste'::text; end if;
    if (p ? 'is_long_absent' and (p->>'is_long_absent')::boolean is distinct from target.is_long_absent)
       or (p ? 'long_absent_until' and coalesce((p->>'is_long_absent')::boolean, target.is_long_absent)
           and (p->>'long_absent_until')::date is distinct from target.long_absent_until) then
      changed := changed || 'absence longue durée'::text; end if;
    if p ? 'is_injured' and not (p->>'is_injured')::boolean and target.is_injured then
      changed := changed || 'blessure retirée'::text; end if;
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

  -- Le membre est prévenu (dans le groupe où l'admin a fait la modification)
  if cardinality(changed) > 0 then
    select * into editor from players where id = current_player_id(target.group_id);
    insert into notifications_feed (group_id, type, payload, recipient_ids)
      values (target.group_id, 'profile_edited', jsonb_build_object(
        'admin', coalesce(trim(editor.first_name || coalesce(' ' || nullif(trim(editor.last_name), ''), '')), 'Un administrateur'),
        'fields', to_jsonb(changed)), array[target.id]);
  end if;
end
$$;
revoke execute on function public.update_profile(uuid, jsonb) from public, anon;
grant execute on function public.update_profile(uuid, jsonb) to authenticated;

