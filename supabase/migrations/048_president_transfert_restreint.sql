-- 048 : seuls le président en place et l'administrateur principal (non supprimable, is_protected_default)
-- peuvent attribuer, transmettre ou retirer le titre de président. Les autres administrateurs ne le peuvent plus.
create or replace function public.set_president(p_group_id uuid, p_player_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := current_player_id(p_group_id);
  current_president uuid;
  main_admin boolean;
begin
  select id into current_president from players
    where group_id = p_group_id and is_president and deleted_at is null;
  select coalesce(is_protected_default and is_admin, false) into main_admin from players where id = me;
  if me is null or not (coalesce(main_admin, false) or coalesce(me = current_president, false)) then
    raise exception 'Réservé au président et à l''administrateur principal';
  end if;
  if p_player_id is not null and not exists (
    select 1 from players where id = p_player_id and group_id = p_group_id and deleted_at is null
  ) then
    raise exception 'Membre introuvable';
  end if;
  if p_player_id is not distinct from current_president then return; end if;

  update players set is_president = false where group_id = p_group_id and is_president;
  if p_player_id is not null then
    update players set is_president = true where id = p_player_id;
  end if;
  perform private.log_audit(p_group_id, 'president_changed', p_player_id,
    jsonb_build_object('previous', private.hash_id(current_president)));
end
$$;
revoke execute on function public.set_president(uuid, uuid) from public, anon;
grant execute on function public.set_president(uuid, uuid) to authenticated;
