-- Tableau des participations (Administration › Participations)
-- Une blessure ou une absence longue durée n'est connue que pour la période EN COURS
-- (players.injured_since/until, long_absent_since/until) : dès qu'elle est terminée, on ne sait plus
-- pourquoi le joueur manquait un match passé. On garde donc, pour chaque match, la liste des joueurs
-- blessés ou absents longue durée au coup d'envoi.
-- RGPD : « blessé » est une donnée de santé. Lecture réservée aux administrateurs du groupe,
-- effacée dès qu'un joueur quitte le groupe, est retiré ou anonymisé.

create table public.match_absences (
  match_id uuid not null references public.matches on delete cascade,
  player_id uuid not null references public.players on delete cascade,
  reason text not null check (reason in ('injured', 'long_absent')),
  primary key (match_id, player_id)
);
create index match_absences_player_idx on public.match_absences (player_id);

alter table public.match_absences enable row level security;
revoke insert, update, delete on public.match_absences from anon, authenticated;
create policy match_absences_admin_read on public.match_absences for select to authenticated
  using (exists (select 1 from public.matches m where m.id = match_id and public.is_admin(m.group_id)));

-- Matchs déjà relevés (une seule fois, au coup d'envoi)
create table private.match_absences_recorded (
  match_id uuid primary key references public.matches on delete cascade,
  recorded_at timestamptz not null default now()
);

create function private.record_match_absences() returns integer
language plpgsql security definer set search_path = public as $$
declare
  m record;
  done integer := 0;
begin
  for m in
    select mt.id, mt.group_id, (mt.scheduled_at at time zone g.timezone)::date as day
    from matches mt join groups g on g.id = mt.group_id
    where mt.cancelled_at is null and mt.scheduled_at <= now()
      and not exists (select 1 from private.match_absences_recorded r where r.match_id = mt.id)
  loop
    insert into match_absences (match_id, player_id, reason)
    select m.id, p.id,
           case when p.is_injured and m.day >= coalesce(p.injured_since, '-infinity'::date)
                     and m.day <= coalesce(p.injured_until, 'infinity'::date)
                then 'injured' else 'long_absent' end
    from players p
    where p.group_id = m.group_id and p.deleted_at is null and p.anonymized_at is null
      and ((p.is_injured and m.day >= coalesce(p.injured_since, '-infinity'::date)
                         and m.day <= coalesce(p.injured_until, 'infinity'::date))
        or (p.is_long_absent and m.day >= coalesce(p.long_absent_since, '-infinity'::date)
                             and m.day <= coalesce(p.long_absent_until, 'infinity'::date)))
    on conflict do nothing;
    insert into private.match_absences_recorded (match_id) values (m.id) on conflict do nothing;
    done := done + 1;
  end loop;
  return done;
end
$$;
revoke execute on function private.record_match_absences() from public, anon, authenticated;

-- Départ, retrait ou anonymisation : on efface l'historique d'absences du joueur
create function private.forget_match_absences() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.deleted_at is not null and old.deleted_at is null)
     or (new.anonymized_at is not null and old.anonymized_at is null) then
    delete from match_absences where player_id = new.id;
  end if;
  return new;
end
$$;
create trigger players_forget_match_absences after update of deleted_at, anonymized_at on public.players
  for each row execute function private.forget_match_absences();

-- Rattrapage des matchs déjà joués : seules les absences encore en cours sont connues
select private.record_match_absences();

-- Toutes les 5 minutes (Supabase, pg_cron). Sans pg_cron, la migration passe quand même.
do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('absences-match', '*/5 * * * *', 'select private.record_match_absences()');
exception when others then
  raise notice 'pg_cron indisponible : pas de relevé des absences (%)', sqlerrm;
end
$cron$;

select private.record_migration(67);

notify pgrst, 'reload schema';
