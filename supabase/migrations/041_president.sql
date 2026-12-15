-- 041 : titre « Président <abréviation du club> » (à lancer après la 040).
-- Une seule personne par groupe. Attribué par un administrateur, ou transmis par le président lui-même.
-- L'abréviation du club est un réglage du groupe (groups.short_name), « CFSC » pour le groupe actuel.

alter table public.groups add column if not exists short_name text
  check (short_name is null or length(trim(short_name)) between 1 and 12);
update public.groups set short_name = 'CFSC' where is_default and short_name is null;

alter table public.players add column if not exists is_president boolean not null default false;
-- Unicité garantie par la base : un seul président par groupe
create unique index if not exists players_one_president on public.players (group_id) where is_president;

-- Le titre ne se change jamais en direct depuis l'appli (seulement via set_president),
-- et il disparaît quand la personne quitte le groupe ou est anonymisée.
create or replace function public.guard_president() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and new.is_president is distinct from
     (case when tg_op = 'INSERT' then false else old.is_president end) then
    raise exception 'Le titre de président se transmet avec le bouton prévu';
  end if;
  if new.deleted_at is not null or new.anonymized_at is not null then
    new.is_president := false;
  end if;
  return new;
end
$$;

drop trigger if exists players_president_guard on public.players;
create trigger players_president_guard before insert or update on public.players
  for each row execute function public.guard_president();

-- Attribue (ou retire, avec p_player_id = null) le titre.
-- Autorisé : un administrateur du groupe, ou le président actuel (pour le transmettre ou y renoncer).
create or replace function public.set_president(p_group_id uuid, p_player_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := current_player_id(p_group_id);
  current_president uuid;
begin
  select id into current_president from players
    where group_id = p_group_id and is_president and deleted_at is null;
  if me is null or not (is_admin(p_group_id) or coalesce(me = current_president, false)) then
    raise exception 'Réservé aux administrateurs et au président';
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

-- L'annuaire du groupe affiche le titre (colonne ajoutée à la fin de la vue de la 030)
create or replace view public.players_directory with (security_barrier = true) as
  select id, group_id, first_name, nickname, position, birth_date, is_admin, is_protected_default,
         is_long_absent, long_absent_since, long_absent_until, is_injured, injured_since, injured_until,
         case when user_id = auth.uid() or is_admin(group_id) then email end as email,
         user_id is not null as has_account,
         last_name,
         avatar_path,
         is_president
  from public.players
  where deleted_at is null and is_approved_member(group_id);

-- Président actuel : Matthieu Hymonnet (groupe par défaut), s'il n'y a pas déjà un président
update public.players p set is_president = true
  from public.groups g
  where g.id = p.group_id and g.is_default and p.deleted_at is null
    and lower(p.first_name) = 'matthieu' and lower(p.last_name) = 'hymonnet'
    and not exists (select 1 from public.players q where q.group_id = p.group_id and q.is_president);
