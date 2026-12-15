-- 049 : le titre de président est obligatoire dans un groupe (à lancer après la 048).
-- On ne peut plus le retirer, seulement le transmettre à un autre membre.
-- Le président en place ne peut être ni retiré du groupe ni supprimé (droit à l'oubli) tant qu'il a le titre.
-- Un nouveau groupe a pour président la personne qui le crée.

-- 1. Garde-fou sur la fiche : le président ne quitte pas le groupe avec son titre
create or replace function public.guard_president() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and new.is_president is distinct from
     (case when tg_op = 'INSERT' then false else old.is_president end) then
    raise exception 'Le titre de président se transmet avec le bouton prévu';
  end if;
  if tg_op = 'UPDATE' and old.is_president and new.is_president
     and (new.deleted_at is not null or new.anonymized_at is not null) then
    raise exception 'Le président ne peut pas quitter le groupe : il doit d''abord transmettre son titre à un autre membre';
  end if;
  if new.deleted_at is not null or new.anonymized_at is not null then
    new.is_president := false;
  end if;
  return new;
end
$$;

-- 2. Transmettre oui, retirer non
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
  if p_player_id is null then
    raise exception 'Le titre de président est obligatoire : transmets-le à un autre membre';
  end if;
  if not exists (
    select 1 from players where id = p_player_id and group_id = p_group_id
      and deleted_at is null and anonymized_at is null
  ) then
    raise exception 'Membre introuvable';
  end if;
  if p_player_id is not distinct from current_president then return; end if;

  update players set is_president = false where group_id = p_group_id and is_president;
  update players set is_president = true where id = p_player_id;
  perform private.log_audit(p_group_id, 'president_changed', p_player_id,
    jsonb_build_object('previous', private.hash_id(current_president)));
end
$$;
revoke execute on function public.set_president(uuid, uuid) from public, anon;
grant execute on function public.set_president(uuid, uuid) to authenticated;

-- 3. La purge de nuit (2 ans d'inactivité) ne touche jamais au président
create or replace function private.gdpr_nightly() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  requests integer;
  logs integer;
  inactive integer := 0;
  pid uuid;
begin
  delete from account_requests where created_at < now() - interval '30 days';
  get diagnostics requests = row_count;
  delete from gdpr_audit_logs where created_at < now() - interval '90 days';
  get diagnostics logs = row_count;

  for pid in
    select p.id from players p
    where p.deleted_at is null and p.anonymized_at is null
      and not p.is_admin and not p.is_protected_default and not p.is_president
      and private.player_last_activity(p) < now() - interval '2 years'
  loop
    perform private.anonymize_player_core(pid);
    inactive := inactive + 1;
  end loop;

  return jsonb_build_object('requests', requests, 'logs', logs, 'inactive', inactive);
end
$$;
revoke execute on function private.gdpr_nightly() from public;

-- 4. Nouveau groupe : son créateur en est le président
create or replace function private.president_for_new_group() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_admin and new.deleted_at is null
     and not exists (select 1 from players where group_id = new.group_id and is_president and id <> new.id) then
    update players set is_president = true where id = new.id;
  end if;
  return null;
end
$$;
revoke execute on function private.president_for_new_group() from public;

drop trigger if exists players_president_for_new_group on public.players;
create trigger players_president_for_new_group after insert on public.players
  for each row execute function private.president_for_new_group();

-- 5. Rattrapage : tout groupe sans président en reçoit un
--    (l'administrateur principal, sinon l'administrateur le plus ancien)
update public.players p set is_president = true
  where p.id in (
    select distinct on (q.group_id) q.id from public.players q
    where q.deleted_at is null and q.anonymized_at is null and q.is_admin
      and not exists (select 1 from public.players r where r.group_id = q.group_id and r.is_president)
    order by q.group_id, q.is_protected_default desc, q.created_at
  );
