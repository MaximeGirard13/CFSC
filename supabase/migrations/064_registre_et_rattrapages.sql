-- 064 : corrections de l'audit du 16/12/2026 (règles de Maxime : « fais ce qui est le mieux pour moi »).
-- Peut être relancée sans risque.
--  1. Registre des migrations : chaque migration lancée s'inscrit en base. L'appli compare avec la
--     dernière migration qu'elle attend et prévient les admins (Administration) si la base est en retard.
--     À partir de la 065, chaque migration se termine par « select private.record_migration(<numéro>); ».
--  2. Rattrapage : update_my_profile de la 059 (la prod avait gardé celle de la 058, même effet),
--     et 3 fonctions qui n'étaient appelables sans connexion que par oubli (elles refusaient déjà l'appel).
--  3. Blessure, absence longue ou départ d'un titulaire remplacé par le 1er remplaçant : même règle qu'un
--     remplacement publié (062) : la compo définitive redevient une proposition et tous les votes repartent
--     de zéro. Les 10 ouverts : la demande de revote part quand un admin referme le cadenas ;
--     les 10 verrouillés : elle part tout de suite aux joueurs du match.
--  4. Rappel d'archivage : à la fin d'un match qui a des compos et n'est pas encore dans l'Historique, les
--     admins reçoivent « Match terminé : pense à l'archiver » (une seule fois). L'archivage reste un choix de
--     l'admin (un match déséquilibré n'a pas à être reproposé) ; sans lui, pas de vote de l'homme du match.

-- 1. Registre ---------------------------------------------------------------------------------------
create table if not exists private.applied_migrations (
  version integer primary key,
  applied_at timestamptz not null default now()
);

create or replace function private.record_migration(p_version integer) returns void
language sql security definer set search_path = public as $$
  insert into private.applied_migrations (version) values (p_version) on conflict (version) do nothing
$$;
revoke execute on function private.record_migration(integer) from public, anon, authenticated;

-- Dernière migration lancée (0 si aucune inscrite)
create or replace function public.schema_version() returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(max(version), 0) from private.applied_migrations
$$;
revoke execute on function public.schema_version() from public, anon;
grant execute on function public.schema_version() to authenticated;

-- Les migrations 001 à 063 ont été vérifiées en prod le 16/12/2026 (audit) : on les inscrit d'office
insert into private.applied_migrations (version)
  select v from generate_series(1, 63) v on conflict (version) do nothing;

-- 2. Rattrapages ------------------------------------------------------------------------------------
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
revoke execute on function public.update_my_profile(uuid, jsonb) from public, anon;
grant execute on function public.update_my_profile(uuid, jsonb) to authenticated;

-- « revoke … from anon » seul ne suffisait pas : le droit donné à tout le monde (public) restait
revoke execute on function public.invert_final_composition(uuid) from public, anon;
grant execute on function public.invert_final_composition(uuid) to authenticated;
revoke execute on function public.suggest_past_compositions(uuid, boolean) from public, anon;
grant execute on function public.suggest_past_compositions(uuid, boolean) to authenticated;
revoke execute on function public.set_editor_contact_email(text) from public, anon;
grant execute on function public.set_editor_contact_email(text) to authenticated;

-- 3. Titulaire remplacé automatiquement = remplacement (062) ----------------------------------------
create or replace function private.remove_from_future_selections(pid uuid, from_day date, to_day date)
returns void language plpgsql security definer set search_path = public as $$
declare
  e record;
  promoted selection_entries;
  sel weekly_selections;
  game matches;
  players_of_match uuid[];
begin
  for e in
    select s.id, s.selection_id, s.slot_type, s.rank, w.match_id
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
    promoted := null;
    if e.slot_type = 'starter' then
      select * into promoted from selection_entries
        where selection_id = e.selection_id and slot_type = 'substitute' order by rank limit 1;
      if promoted.id is not null then
        update selection_entries set slot_type = 'starter', rank = e.rank where id = promoted.id;
        perform private.replace_in_compositions(e.match_id, array[pid::text], array[promoted.player_id::text]);

        -- Même règle qu'un remplacement publié : définitive annulée, tout le monde revote
        if exists (select 1 from compositions where match_id = e.match_id) then
          update compositions set is_final = false where match_id = e.match_id and is_final;
          delete from composition_votes v using compositions c
            where v.composition_id = c.id and c.match_id = e.match_id;
          select * into sel from weekly_selections where id = e.selection_id;
          if sel.locked_at is null then
            -- Les 10 sont ouverts : la demande de revote part quand un admin referme le cadenas (062)
            update weekly_selections set revote_pending = true where id = sel.id;
          else
            select * into game from matches where id = e.match_id;
            select coalesce(array_agg(distinct x.player_id), '{}') into players_of_match
              from selection_entries x where x.selection_id = sel.id and x.player_id is not null;
            if cardinality(players_of_match) > 0 then
              insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
                values (game.group_id, game.id, 'composition_revote', '{}'::jsonb, players_of_match);
            end if;
          end if;
        end if;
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
revoke execute on function private.remove_from_future_selections(uuid, date, date) from public, anon, authenticated;

-- 4. Rappel d'archivage -----------------------------------------------------------------------------
alter type public.notification_type add value if not exists 'archive_reminder';

-- Matchs déjà rappelés (le fil des notifications ne garde que les 5 dernières : il ne peut pas servir de mémoire)
create table if not exists private.archive_reminders (
  match_id uuid primary key references public.matches (id) on delete cascade,
  sent_at timestamptz not null default now()
);

-- Matchs terminés depuis moins de 3 h, avec des compos, pas encore archivés : un rappel aux admins
create or replace function private.remind_archive() returns integer
language plpgsql security definer set search_path = public as $$
declare
  m record;
  admins uuid[];
  sent integer := 0;
begin
  for m in
    select mt.id, mt.group_id from matches mt join groups g on g.id = mt.group_id
    where mt.cancelled_at is null and g.deletion_scheduled_for is null
      and mt.scheduled_at + make_interval(mins => mt.duration_min) <= now()
      and mt.scheduled_at + make_interval(mins => mt.duration_min) > now() - interval '3 hours'
      and exists (select 1 from compositions c where c.match_id = mt.id)
      and not exists (select 1 from composition_history h where h.match_id = mt.id)
      and not exists (select 1 from private.archive_reminders r where r.match_id = mt.id)
  loop
    insert into private.archive_reminders (match_id) values (m.id) on conflict do nothing;
    select coalesce(array_agg(id order by id), '{}') into admins from players
      where group_id = m.group_id and is_admin and deleted_at is null and anonymized_at is null;
    if cardinality(admins) = 0 then continue; end if;
    insert into notifications_feed (group_id, match_id, type, payload, recipient_ids)
      values (m.group_id, m.id, 'archive_reminder',
              jsonb_build_object('mvp', coalesce(private.mvp_enabled(m.id), false)), admins);
    sent := sent + 1;
  end loop;
  return sent;
end
$$;
revoke execute on function private.remind_archive() from public, anon, authenticated;

-- Toutes les 10 minutes (Supabase, pg_cron). Sans pg_cron, la migration passe quand même.
do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('rappel-archivage', '*/10 * * * *', 'select private.remind_archive()');
exception when others then
  raise notice 'pg_cron indisponible : pas de rappel d''archivage (%)', sqlerrm;
end
$cron$;

select private.record_migration(64);

-- Supabase relit la liste des fonctions tout de suite
notify pgrst, 'reload schema';
