-- 050 : cadenas sur « Les 10 » (à lancer après la 049). Peut être relancée sans risque.
-- Un admin verrouille ou déverrouille la liste publiée des 10 quand il veut.
-- Tant que c'est verrouillé : pas de nouvelle publication des 10 (donc les compos ne sont jamais effacées),
-- pas de brouillon, et une blessure ou une absence durable ne retire plus le joueur de la liste.
-- Les joueurs peuvent toujours changer leurs dispos : l'admin le voit et déverrouille s'il faut remplacer.

alter table public.weekly_selections
  add column if not exists locked_at timestamptz,
  add column if not exists locked_by uuid references public.players on delete set null;

-- 1. Verrouiller / déverrouiller : admins seulement
create or replace function public.set_selection_lock(p_match_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  m matches;
begin
  select * into m from matches where id = p_match_id;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if not exists (select 1 from weekly_selections where match_id = m.id) then
    raise exception 'Publie d''abord les 10 avant de les verrouiller';
  end if;
  update weekly_selections
    set locked_at = case when p_locked then coalesce(locked_at, now()) end,
        locked_by = case when p_locked then coalesce(locked_by, current_player_id(m.group_id)) end
    where match_id = m.id;
end
$$;

revoke execute on function public.set_selection_lock(uuid, boolean) from public, anon;
grant execute on function public.set_selection_lock(uuid, boolean) to authenticated;

-- 2. Pas de nouvelle publication tant que c'est verrouillé (publish_selection fait un upsert sur la ligne)
create or replace function private.guard_selection_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.locked_at is not null and new.locked_at is not null
     and new.published_at is distinct from old.published_at then
    raise exception 'Les 10 sont verrouillés : un admin doit d''abord ouvrir le cadenas';
  end if;
  return new;
end
$$;

drop trigger if exists guard_selection_lock on public.weekly_selections;
create trigger guard_selection_lock before update on public.weekly_selections
  for each row execute function private.guard_selection_lock();

-- 3. Pas de brouillon tant que c'est verrouillé
create or replace function private.guard_draft_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from weekly_selections where match_id = new.match_id and locked_at is not null) then
    raise exception 'Les 10 sont verrouillés : un admin doit d''abord ouvrir le cadenas';
  end if;
  return new;
end
$$;

drop trigger if exists guard_draft_lock on public.selection_drafts;
create trigger guard_draft_lock before insert or update on public.selection_drafts
  for each row execute function private.guard_draft_lock();

-- 4. Le brouillon ne s'efface qu'à une vraie publication (plus quand on pose ou retire le cadenas)
drop trigger if exists clear_draft_on_publish on public.weekly_selections;
create trigger clear_draft_on_publish after insert or update of published_at on public.weekly_selections
  for each row execute function private.clear_selection_draft();

-- 5. Blessure / absence durable : un match verrouillé garde ses 10.
--    Un départ du groupe (dates nulles : retrait, droit à l'oubli) retire toujours le joueur.
create or replace function private.remove_from_future_selections(pid uuid, from_day date, to_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  e record;
  promoted uuid;
begin
  for e in
    select s.id, s.selection_id, s.slot_type, s.rank
    from selection_entries s
    join weekly_selections w on w.id = s.selection_id
    join matches m on m.id = w.match_id
    join groups g on g.id = m.group_id
    where s.player_id = pid and m.scheduled_at > now()
      and (w.locked_at is null or (from_day is null and to_day is null))
      and (m.scheduled_at at time zone g.timezone)::date >= coalesce(from_day, '-infinity'::date)
      and (m.scheduled_at at time zone g.timezone)::date <= coalesce(to_day, 'infinity'::date)
  loop
    delete from selection_entries where id = e.id;
    if e.slot_type = 'starter' then
      select id into promoted from selection_entries
        where selection_id = e.selection_id and slot_type = 'substitute' order by rank limit 1;
      if promoted is not null then
        update selection_entries set slot_type = 'starter', rank = e.rank where id = promoted;
      end if;
    end if;
    with ordered as (
      select id, row_number() over (order by rank) as position
      from selection_entries where selection_id = e.selection_id and slot_type = 'substitute'
    )
    update selection_entries s set rank = o.position from ordered o where s.id = o.id;
  end loop;
end
$$;
