-- Réinitialiser les semaines à venir (après des essais) : chaque match à venir repart comme neuf.
--
-- Pour chaque semaine à partir de la date choisie, les matchs pas encore joués sont supprimés puis
-- recréés vierges, ce qui efface en cascade : dispos, accès anticipé (Sélection), brouillon et
-- publication des 10, compositions et votes, votes MVP, et les notifications de ces matchs (cloche).
-- Le nouveau match reprend l'heure du match (s'il n'était pas annulé), sinon l'heure habituelle du
-- groupe ; son ouverture des dispos revient au réglage par défaut (ex. lundi 8 h), pas encore annoncée.
--
-- Garde-fous : jamais une semaine passée ou la semaine en cours si son match a commencé, jamais un
-- match archivé (historique, score, MVP), jamais un match relié à des vidéos ou à des stats Footbar.
-- Les comptes et les joueurs ne sont pas touchés.

create function private.reset_upcoming_weeks(p_group_id uuid, p_from date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g groups;
  from_week date;
  this_week date;
  w record;
  kickoff timestamptz;
  weeks date[] := '{}';
  skipped integer := 0;
begin
  select * into g from groups where id = p_group_id for update;
  if g.id is null then raise exception 'Groupe introuvable'; end if;
  if p_from is null then raise exception 'Date de début manquante'; end if;

  from_week := p_from + (3 - extract(isodow from p_from)::integer); -- la clé d'une semaine est son mercredi
  this_week := (now() at time zone g.timezone)::date;
  this_week := this_week + (3 - extract(isodow from this_week)::integer);
  if from_week < this_week then
    raise exception 'Impossible de réinitialiser une semaine passée';
  end if;

  -- Matchs protégés : déjà commencés, archivés, ou reliés à des vidéos / stats
  select count(*) into skipped from matches m
  where m.group_id = g.id and m.week_key >= from_week
    and (m.scheduled_at <= now()
         or exists (select 1 from composition_history h where h.match_id = m.id)
         or exists (select 1 from match_videos v where v.match_id = m.id)
         or exists (select 1 from footbar_sessions f where f.match_id = m.id));

  for w in
    select m.week_key,
           min(m.scheduled_at) filter (where m.cancelled_at is null) as kickoff,
           max(m.duration_min) as duration_min
    from matches m
    where m.group_id = g.id and m.week_key >= from_week and m.scheduled_at > now()
      and not exists (select 1 from composition_history h where h.match_id = m.id)
      and not exists (select 1 from match_videos v where v.match_id = m.id)
      and not exists (select 1 from footbar_sessions f where f.match_id = m.id)
    group by m.week_key
    order by m.week_key
  loop
    delete from matches m
    where m.group_id = g.id and m.week_key = w.week_key and m.scheduled_at > now()
      and not exists (select 1 from composition_history h where h.match_id = m.id)
      and not exists (select 1 from match_videos v where v.match_id = m.id)
      and not exists (select 1 from footbar_sessions f where f.match_id = m.id);

    -- Un match vierge pour la semaine, sauf si un match protégé l'occupe déjà
    if not exists (select 1 from matches where group_id = g.id and week_key = w.week_key) then
      kickoff := coalesce(w.kickoff,
        ((w.week_key - 3 + g.match_weekday) + g.default_kickoff) at time zone g.timezone);
      if kickoff > now() then
        insert into matches (group_id, week_key, scheduled_at, duration_min)
        values (g.id, w.week_key, kickoff, coalesce(w.duration_min, g.match_duration_min));
      end if;
    end if;
    weeks := weeks || w.week_key;
  end loop;

  return jsonb_build_object('from_week', from_week, 'weeks', to_jsonb(weeks), 'skipped', skipped);
end
$$;
revoke execute on function private.reset_upcoming_weeks(uuid, date) from public;

-- Bouton « Réinitialiser les semaines à venir » de l'administration : réservé aux admins
create function public.reset_upcoming_weeks(p_group_id uuid, p_from date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(p_group_id) then raise exception 'Réservé aux administrateurs'; end if;
  return private.reset_upcoming_weeks(p_group_id, p_from);
end
$$;
revoke execute on function public.reset_upcoming_weeks(uuid, date) from public, anon;
grant execute on function public.reset_upcoming_weeks(uuid, date) to authenticated;
