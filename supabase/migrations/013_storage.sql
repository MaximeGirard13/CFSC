-- Photos de profil (stockage privé) et logos de groupe (stockage public)
--   avatars      : {group_id}/{player_id}-{horodatage}.jpg   lisible par les membres du groupe
--   group-logos  : {group_id}/logo-{horodatage}.jpg           lisible de tous, modifiable par les admins

alter table public.players add column avatar_path text check (avatar_path is null or length(avatar_path) <= 200);

-- L'annuaire du groupe expose le chemin de la photo
create or replace view public.players_directory with (security_barrier = true) as
  select id, group_id, first_name, nickname, position, birth_date, is_admin, is_protected_default,
         is_long_absent, long_absent_since, long_absent_until, is_injured, injured_since, injured_until,
         case when share_contact_with_group or user_id = auth.uid() or is_admin(group_id)
              then email end as email,
         user_id is not null as has_account,
         last_name,
         avatar_path
  from public.players
  where deleted_at is null and is_approved_member(group_id);

-- Une fiche retirée ou anonymisée n'a plus de photo référencée
create function private.clear_avatar_on_removal() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.deleted_at is not null or new.anonymized_at is not null then
    new.avatar_path := null;
  end if;
  return new;
end
$$;
create trigger players_clear_avatar before update on public.players
  for each row execute function private.clear_avatar_on_removal();

-- Groupe encodé au début du chemin (null si le chemin n'est pas valide)
create function public.storage_group_id(object_name text) returns uuid
language sql immutable set search_path = public as $$
  select case when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
              then split_part(object_name, '/', 1)::uuid end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 1048576, array['image/jpeg']),
  ('group-logos', 'group-logos', true, 1048576, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Photos : lecture par les membres, écriture sur sa propre photo (ou par un admin du groupe)
create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and is_approved_member(storage_group_id(name)));

create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (
    is_admin(storage_group_id(name))
    or starts_with(name, storage_group_id(name)::text || '/' || coalesce(current_player_id(storage_group_id(name))::text, '-'))
  ));

create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (
    is_admin(storage_group_id(name))
    or starts_with(name, storage_group_id(name)::text || '/' || coalesce(current_player_id(storage_group_id(name))::text, '-'))
  ));

create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (
    is_admin(storage_group_id(name))
    or starts_with(name, storage_group_id(name)::text || '/' || coalesce(current_player_id(storage_group_id(name))::text, '-'))
  ));

-- Logos : lecture publique, écriture réservée aux admins du groupe
create policy logos_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'group-logos');
create policy logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'group-logos' and is_admin(storage_group_id(name)));
create policy logos_update on storage.objects for update to authenticated
  using (bucket_id = 'group-logos' and is_admin(storage_group_id(name)));
create policy logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'group-logos' and is_admin(storage_group_id(name)));

revoke execute on function public.storage_group_id(text) from public;
grant execute on function public.storage_group_id(text) to anon, authenticated;
