-- Réinitialiser les semaines à venir, sans passer par l'appli (éditeur SQL de Supabase).
-- Prérequis : la migration 021_reset_upcoming_weeks.sql a été exécutée.
-- Changez la date ci-dessous si besoin (n'importe quel jour de la première semaine à remettre à zéro).
-- Garde-fous : jamais une semaine passée, jamais un match commencé, archivé, ou relié à des vidéos/stats.

-- 1) AVANT : ce qui existe pour les semaines concernées
select m.week_key as semaine, m.scheduled_at as coup_envoi, m.availability_mode as mode_dispos,
       (select count(*) from availabilities a where a.match_id = m.id) as dispos,
       (select count(*) from weekly_selections s where s.match_id = m.id) as dix_publies,
       (select count(*) from compositions c where c.match_id = m.id) as compos,
       (select count(*) from notifications_feed n where n.match_id = m.id) as notifications
from matches m
where m.week_key >= date '2026-12-21' + (3 - extract(isodow from date '2026-12-21')::integer)
order by m.week_key;

-- 2) RÉINITIALISATION (chaque groupe)
select g.name, private.reset_upcoming_weeks(g.id, date '2026-12-21') as resultat from groups g;

-- 3) APRÈS : relancez la requête 1) ; dispos, dix_publies, compos et notifications doivent être à 0.
