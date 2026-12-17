// Scénarios de bout en bout sur la base : accès, droits, règles métier.
import { readFileSync } from 'node:fs'
const GROUP = 'c1a551c0-0000-4000-8000-000000000001'

export async function scenarios(t) {
  const signUp = async (email, confirmed = true) =>
    (await t.admin(
      `insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
       values ($1, ${confirmed ? 'now()' : 'null'}, '{"given_name":"Test"}') returning id`, [email]))[0].id
  const playerOf = async (uid) => (await t.admin('select id from players where user_id = $1', [uid]))[0]?.id

  const fake = await signUp('maxime.g.13@gmail.com', false)
  t.check('email non confirmé : aucun rattachement', !(await playerOf(fake)))
  await t.admin('delete from auth.users where id = $1', [fake])

  const boss = await signUp('Maxime.G.13@gmail.com')
  const member = await signUp('maxime.girard.13@gmail.com')
  const stranger = await signUp('inconnu@example.com')
  const bossId = await playerOf(boss)
  const memberId = await playerOf(member)
  t.check('admin et membre rattachés par email', Boolean(bossId && memberId))

  t.check('inconnu : aucun joueur visible', (await t.as(stranger, 'select * from players_directory')).length === 0)
  t.check('inconnu : aucun groupe visible', (await t.as(stranger, 'select * from groups')).length === 0)
  t.check('inconnu : voit sa seule demande', (await t.as(stranger, 'select * from account_requests')).length === 1)
  t.check('membre : ne lit que sa fiche complète', (await t.as(member, 'select * from players')).length === 1)
  const dir = await t.as(member, 'select * from players_directory')
  t.check('membre : annuaire visible, email masqué', dir.length === 2 && dir.find((p) => p.id === bossId).email === null)
  t.check('admin : voit les emails du groupe',
    (await t.as(boss, 'select email from players_directory where id = $1', [memberId]))[0]?.email != null)

  await t.rejects('membre : ne peut pas se promouvoir', member, 'update players set is_admin = true where id = $1', [memberId])
  await t.rejects('membre : ne peut pas changer son email', member, `update players set email = 'x@y.fr' where id = $1`, [memberId])
  await t.rejects('admin protégé : non rétrogradable', boss, 'update players set is_admin = false where id = $1', [bossId])
  await t.rejects('admin protégé : non effaçable', boss, 'select anonymize_player($1)', [bossId])
  await t.rejects('membre : pas d’import', member, `select bulk_create_players($1, array['X'])`, [GROUP])

  await t.rejects('demande sans consentement refusée', stranger,
    `select submit_access_request(null, 'Chris', null, null, 'Milieu', false)`)
  await t.as(stranger, `select submit_access_request(null, 'Chris', null, null, 'Milieu', true, ' Durand ')`)
  const names = ['Chris', 'Alex', 'Flo', 'Ju', 'Nico', 'Seb', 'Tom', 'Ben', 'Lucas', 'Hugo', 'chris']
  const [{ n }] = await t.as(boss, 'select bulk_create_players($1, $2) as n', [GROUP, names])
  t.check('import rapide dédoublonné', n === 10)
  const [{ id: chrisId }] = await t.admin(`select id from players where first_name = 'Chris'`)
  const [{ id: requestId }] = await t.admin(`select id from account_requests where status = 'pending'`)
  await t.as(boss, 'select approve_account_request($1, $2)', [requestId, chrisId])
  t.check('fusion avec la fiche existante', (await playerOf(stranger)) === chrisId)
    t.check('nom de famille repris de la demande',
    (await t.as(member, 'select last_name from players_directory where id = $1', [chrisId]))[0]?.last_name === 'Durand')

  const [{ week }] = await t.admin(`select (date_trunc('week', now())::date + 16) as week`)
  await t.as(member, 'select ensure_week_matches($1, $2)', [GROUP, week])
  const [match] = await t.admin('select id, scheduled_at from matches')
  t.check('match par défaut créé', Boolean(match))
  await t.rejects('1 match maximum par semaine', boss,
    `insert into matches (group_id, week_key, scheduled_at) values ($1, $2, $3)`, [GROUP, week, match.scheduled_at])
  await t.rejects('décalage hors semaine refusé', boss,
    `update matches set scheduled_at = scheduled_at + interval '7 days' where id = $1`, [match.id])

  const setAvailable = `insert into availabilities (match_id, player_id, status) values ($1, $2, 'available')`
  await t.rejects('dispos fermées avant ouverture', member, setAvailable, [match.id, memberId])
  t.check('dispos fermées : aucune annonce', (await t.as(member, 'select announce_open_availability() as n'))[0].n === 0)
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [match.id])
  t.check('ouverture à tous : une annonce', (await t.admin(`select * from notifications_feed where type = 'availability_opened'`)).length === 1)
  t.check('membre : voit l’annonce', (await t.as(member, `select * from notifications_feed where type = 'availability_opened'`)).length === 1)
  t.check('aucune annonce en double', (await t.as(member, 'select announce_open_availability() as n'))[0].n === 0 &&
    (await t.admin(`select * from notifications_feed where type = 'availability_opened'`)).length === 1)
  await t.as(boss, `update matches set availability_mode = 'default',
    availability_opens_at = scheduled_at - interval '1 hour' where id = $1`, [match.id])
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [match.id])
  t.check('réouverture : nouvelle annonce', (await t.admin(`select * from notifications_feed where type = 'availability_opened'`)).length === 2)
  await t.as(member, setAvailable, [match.id, memberId])
  await t.rejects('membre : pas la dispo d’un autre', member, setAvailable, [match.id, chrisId])
  await t.as(boss, setAvailable, [match.id, chrisId])

  // Rappel des dispos : admin seulement, ceux qui n'ont pas répondu, pas plus d'un toutes les 3 h
  const remind = 'select remind_availability($1) as r'
  await t.rejects('rappel des dispos : réservé aux admins', member, remind, [match.id])
  const [absentId] = (await t.admin(`select id from players where group_id = $1 and first_name = 'Alex'`, [GROUP])).map((r) => r.id)
  await t.admin('update players set is_long_absent = true where id = $1', [absentId])
  const [{ silent }] = await t.admin(`select count(*)::int as silent from players p where group_id = $1
    and deleted_at is null and anonymized_at is null
    and not exists (select 1 from availabilities a where a.match_id = $2 and a.player_id = p.id)`, [GROUP, match.id])
  const [{ r: reminder }] = await t.as(boss, remind, [match.id])
  const [sentReminder] = await t.admin(`select * from notifications_feed where payload->>'reminder' = 'true'`)
  t.check('rappel des dispos : seulement ceux qui n’ont pas répondu (ni l’admin, ni les absents)',
    reminder.recipients === silent - 2 && sentReminder?.recipient_ids.length === silent - 2 &&
    !sentReminder.recipient_ids.includes(bossId) && !sentReminder.recipient_ids.includes(memberId) &&
    !sentReminder.recipient_ids.includes(absentId) && sentReminder.type === 'availability_opened')
  t.check('rappel des dispos : invisible de ceux qui ont répondu',
    (await t.as(member, `select 1 from notifications_feed where payload->>'reminder' = 'true'`)).length === 0)
  await t.rejects('rappel des dispos : pas deux en 3 h', boss, remind, [match.id])
  await t.admin('update players set is_long_absent = false where id = $1', [absentId])
  await t.admin(`update matches set availability_reminded_at = now() - interval '4 hours' where id = $1`, [match.id])
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [match.id])
  await t.as(boss, 'insert into match_early_access (match_id, player_id) values ($1, $2)', [match.id, absentId])
  t.check('rappel des dispos : en Sélection, seulement les joueurs cochés',
    (await t.as(boss, remind, [match.id]))[0].r.recipients === 1)
  await t.admin('delete from match_early_access where match_id = $1', [match.id])
  await t.admin(`update matches set availability_mode = 'all', availability_reminded_at = null where id = $1`, [match.id])
  await t.admin(`delete from notifications_feed where payload->>'reminder' = 'true'`)

  const ids = (await t.admin('select id from players where deleted_at is null')).map((r) => r.id)
  const entries = ids.slice(0, 10).map((id) => ({ slot_type: 'starter', player_id: id }))
  entries.push({ slot_type: 'substitute', player_id: ids[10] }, { slot_type: 'substitute', player_id: ids[11] })
  await t.rejects('membre : ne publie pas les 10', member, 'select publish_selection($1, $2)', [match.id, JSON.stringify(entries)])
  await t.rejects('invité jamais remplaçant', boss, 'select publish_selection($1, $2)',
    [match.id, JSON.stringify([{ slot_type: 'substitute', guest_name: 'Invité' }])])
  const saveDraft = 'select save_selection_draft($1, $2)'
  await t.rejects('membre : pas de brouillon', member, saveDraft, [match.id, JSON.stringify(entries)])
  await t.as(boss, saveDraft, [match.id, JSON.stringify(entries)])
  await t.as(boss, saveDraft, [match.id, JSON.stringify(entries.slice(0, 3))])
  const draftOf = (uid) => t.as(uid, 'select * from selection_drafts where match_id = $1', [match.id])
  t.check('brouillon visible de l’admin', (await draftOf(boss))[0]?.entries.length === 3)
  t.check('brouillon invisible des membres', (await draftOf(member)).length === 0)
  await t.rejects('membre : écriture directe du brouillon interdite', member,
    `insert into selection_drafts (match_id) values ($1)`, [match.id])
  t.check('brouillon sans notification',
    (await t.admin(`select * from notifications_feed where type = 'selection_published'`)).length === 0)
  await t.as(boss, 'select publish_selection($1, $2)', [match.id, JSON.stringify(entries)])
  t.check('publier efface le brouillon', (await draftOf(boss)).length === 0)

  // 050 : cadenas sur les 10 (admins seulement)
  const lock = 'select set_selection_lock($1, $2)'
  const lockedAt = async () => (await t.admin('select locked_at from weekly_selections where match_id = $1', [match.id]))[0].locked_at
  await t.rejects('cadenas : réservé aux admins', member, lock, [match.id, true])
  await t.as(boss, saveDraft, [match.id, JSON.stringify(entries.slice(0, 4))])
  await t.as(boss, lock, [match.id, true])
  await t.as(boss, 'update weekly_selections set locked_at = null where match_id = $1', [match.id])
  t.check('cadenas posé (écriture directe sans effet), brouillon conservé', (await lockedAt()) !== null && (await draftOf(boss))[0]?.entries.length === 4)
  await t.rejects('verrouillé : pas de nouvelle publication', boss, 'select publish_selection($1, $2)',
    [match.id, JSON.stringify(entries.slice(1))])
  await t.rejects('verrouillé : pas de brouillon', boss, saveDraft, [match.id, JSON.stringify(entries)])
  const [{ id: injuredId }] = await t.admin(`select s.player_id as id from selection_entries s
    join weekly_selections w on w.id = s.selection_id where w.match_id = $1 and s.slot_type = 'starter' and s.player_id not in ($2, $3) limit 1`,
  [match.id, bossId, memberId])
  await t.admin('update players set is_injured = true where id = $1', [injuredId])
  const stillIn = async () => (await t.admin(`select 1 from selection_entries s join weekly_selections w on w.id = s.selection_id
    where w.match_id = $1 and s.player_id = $2`, [match.id, injuredId])).length === 1
  t.check('verrouillé : un blessé reste dans les 10', await stillIn())
  await t.admin('update players set is_injured = false where id = $1', [injuredId])
  await t.as(boss, lock, [match.id, false])
  t.check('cadenas retiré', (await lockedAt()) === null)
  await t.as(boss, saveDraft, [match.id, JSON.stringify(entries)])
  t.check('déverrouillé : brouillon de nouveau possible', (await draftOf(boss))[0]?.entries.length === entries.length)
  await t.as(boss, 'select discard_selection_draft($1)', [match.id])

  // Homme du match : vote fermé à minuit le soir du match (heure de Paris)
  const deadline = 'select private.mvp_vote_deadline($1, $2) as d'
  const [{ d: winter }] = await t.admin(deadline, ['2026-12-16T18:30:00Z', 'Europe/Paris'])
  const [{ d: lateKick }] = await t.admin(deadline, ['2026-12-16T22:30:00Z', 'Europe/Paris'])
  const [{ d: summer }] = await t.admin(deadline, ['2026-06-17T17:30:00Z', 'Europe/Paris'])
  t.check('vote MVP : fin à minuit heure de Paris, hiver comme été',
    new Date(winter).toISOString() === '2026-12-16T23:00:00.000Z' &&
    new Date(lateKick).toISOString() === '2026-12-16T23:00:00.000Z' &&
    new Date(summer).toISOString() === '2026-06-17T22:00:00.000Z')
  const mvpVoter = [bossId, memberId].find((id) => ids.slice(0, 10).includes(id))
  const mvpUser = mvpVoter === bossId ? boss : member
  const mvpVoted = ids.slice(0, 10).find((id) => id !== mvpVoter)
  const canVote = async () => (await t.as(mvpUser, 'select can_vote_mvp($1, $2, $3) as ok', [match.id, mvpVoter, mvpVoted]))[0].ok
  await t.admin('update groups set mvp_vote_enabled = true where id = $1', [GROUP])
  await t.admin('alter table matches disable trigger all')
  await t.admin(`update matches set scheduled_at = now() - interval '26 hours' where id = $1`, [match.id])
  t.check('vote MVP : fermé le lendemain du match (avant : 48 h)', mvpVoter && !(await canVote()))
  await t.admin(`update matches set scheduled_at = now() + interval '1 hour' where id = $1`, [match.id])
  t.check('vote MVP : fermé avant la fin du match', !(await canVote()))
  const [{ h }] = await t.admin(`select extract(hour from now() at time zone 'Europe/Paris')::int as h`)
  if (h >= 2) { // le soir même (entre 0 h et 2 h, le match d'il y a 1 h 05 était la veille)
    await t.admin(`update matches set scheduled_at = now() - interval '65 minutes' where id = $1`, [match.id])
    t.check('vote MVP : ouvert le soir même, après le match', await canVote())
    await t.admin('update matches set mvp_vote = false where id = $1', [match.id])
    t.check('vote MVP : désactivé pour ce match seulement', !(await canVote()))
    await t.admin(`update groups set mvp_vote_enabled = false where id = $1`, [GROUP])
    await t.admin('update matches set mvp_vote = true where id = $1', [match.id])
    t.check('vote MVP : activé pour ce match malgré le défaut du groupe', await canVote())
    await t.admin('update matches set mvp_vote = null where id = $1', [match.id])
    t.check('vote MVP : par défaut, suit le groupe', !(await canVote()))
  }
  await t.admin('update matches set scheduled_at = $2 where id = $1', [match.id, match.scheduled_at])
  await t.admin('alter table matches enable trigger all')
  await t.admin('update groups set mvp_vote_enabled = false where id = $1', [GROUP])

  const teams = [ids.slice(0, 5), ids.slice(5, 10)].map((x) => JSON.stringify(x))
  const propose = 'select propose_composition($1, $2, $3) as r'
  // 065 : les compos s'ouvrent au verrouillage des 10
  await t.rejects('065 : pas de compo tant que les 10 ne sont pas verrouillés', member, propose, [match.id, ...teams])
  await t.as(boss, 'select set_selection_lock($1, true)', [match.id])
  const [first] = await t.as(member, propose, [match.id, ...teams])
  const [second] = await t.as(boss, propose, [match.id, ...teams])
  t.check('anti-doublon : même compo = vote', second.r.duplicate && second.r.id === first.r.id)
  t.check('proposer ne vote pas, proposer un doublon vote',
    (await t.admin('select player_id from composition_votes')).map((v) => v.player_id).join() === bossId)
  await t.as(member, 'insert into composition_votes (composition_id, player_id) values ($1, $2)', [first.r.id, memberId])
  t.check('2 votes', (await t.admin('select * from composition_votes')).length === 2)

  // Limite : 3 compos par membre et par match, l'admin reste libre
  const swapped = (n, i = 0) => {
    const a = ids.slice(0, 5); const b = ids.slice(5, 10)
    ;[a[i], b[n]] = [b[n], a[i]]
    return [a, b].map((x) => JSON.stringify(x))
  }
  const [two] = await t.as(member, propose, [match.id, ...swapped(0)])
  await t.as(member, propose, [match.id, ...swapped(1)])
  await t.rejects('membre : pas de 4e compo', member, propose, [match.id, ...swapped(2)])
  const [dup] = await t.as(member, propose, [match.id, ...teams])
  t.check('limite : une compo existante reste un simple vote', dup.r.duplicate)
  await t.as(member, 'delete from compositions where id = $1', [two.r.id])
  const [freed] = await t.as(member, propose, [match.id, ...swapped(2)])
  const titles = (await t.admin('select title from compositions where author_player_id = $1 order by created_at', [memberId]))
    .map((r) => r.title)
  t.check('limite : supprimer libère une place, sans titre en double', new Set(titles).size === 3 && !freed.r.duplicate)
  for (const n of [0, 1, 2, 3]) await t.as(boss, propose, [match.id, ...swapped(n, 1)])
  t.check('admin : pas de limite',
    (await t.admin('select * from compositions where author_player_id = $1', [bossId])).length === 4)
  await t.admin('delete from compositions where id <> $1', [first.r.id])
  await t.admin('delete from composition_votes where composition_id = $1 and player_id not in ($2, $3)', [first.r.id, bossId, memberId])
  await t.as(boss, 'select set_final_composition($1)', [first.r.id])
  // 051 : la compo définitive verrouille les 10 ; on rouvre pour la suite des scénarios
  const isLocked = async (mid) => (await t.admin('select locked_at from weekly_selections where match_id = $1', [mid]))[0]?.locked_at != null
  const unlock = (mid) => t.as(boss, 'select set_selection_lock($1, false)', [mid])
  t.check('compo définitive : les 10 restent verrouillés', await isLocked(match.id))

  // Compo définitive : votes et propositions fermés, annulable par un admin
  const removeVote = 'delete from composition_votes where composition_id = $1 and player_id = $2 returning 1'
  t.check('compo définitive : retrait de vote impossible',
    (await t.as(member, removeVote, [first.r.id, memberId])).length === 0)
  await t.rejects('compo définitive : plus de vote', member,
    'insert into composition_votes (composition_id, player_id) values ($1, $2)', [first.r.id, chrisId])
  await t.rejects('compo définitive : plus de proposition', member, propose, [match.id, ...teams])
  await t.rejects('membre : n’annule pas la compo définitive', member, 'select unset_final_composition($1)', [first.r.id])
  await t.as(boss, 'select unset_final_composition($1)', [first.r.id])
  t.check('compo définitive annulée', (await t.admin('select * from compositions where is_final')).length === 0)
  t.check('votes rouverts', (await t.as(member, removeVote, [first.r.id, memberId])).length === 1)
  await t.as(member, propose, [match.id, ...teams])
  await t.as(boss, 'select set_final_composition($1)', [first.r.id])
  await unlock(match.id)
  await t.rejects('archivage avant le match refusé', boss, 'select archive_composition($1)', [first.r.id])

  const starter = ids[0]
  await t.admin('update players set is_injured = true where id = $1', [starter])
  const after = await t.admin(`select player_id, slot_type, rank from selection_entries`)
  t.check('blessé retiré, 1er remplaçant promu',
    !after.some((e) => e.player_id === starter) &&
    after.find((e) => e.player_id === ids[10]).slot_type === 'starter' &&
    after.find((e) => e.player_id === ids[11]).rank === 1)
  const [finalNow] = await t.admin('select team_turquoise, team_noire from compositions where id = $1', [first.r.id])
  t.check('061 : blessé remplacé à sa place exacte dans la compo définitive',
    finalNow.team_turquoise[0] === ids[10] && !finalNow.team_turquoise.includes(starter) &&
    finalNow.team_turquoise.slice(1).join() === ids.slice(1, 5).join())
  // 064 : remplacement automatique (blessure) = même règle qu'un remplacement publié (062)
  t.check('064 : blessé remplacé, la compo définitive redevient une proposition',
    (await t.admin('select 1 from compositions where match_id = $1 and is_final', [match.id])).length === 0)
  t.check('064 : blessé remplacé, tous les votes remis à zéro',
    (await t.admin('select 1 from composition_votes v join compositions c on c.id = v.composition_id where c.match_id = $1', [match.id])).length === 0)
  t.check('064 : 10 ouverts, la demande de revote attendra le cadenas',
    (await t.admin('select revote_pending from weekly_selections where match_id = $1', [match.id]))[0].revote_pending === true)

  await t.admin('alter table matches disable trigger matches_guard')
  await t.admin(`update matches set scheduled_at = now() - interval '3 hours' where id = $1`, [match.id])
  await t.admin('alter table matches enable trigger matches_guard')
  await t.rejects('match passé : date verrouillée', boss,
    `update matches set scheduled_at = now() + interval '1 hour' where id = $1`, [match.id])
  await t.rejects('match passé : dispos verrouillées', boss, setAvailable, [match.id, bossId])
  // (le fil ne garde que les 5 dernières notifications du groupe : on relève avant le rappel aux admins)
  const types = [...new Set((await t.as(member, 'select type from notifications_feed')).map((r) => r.type))].sort()
  // 068 : pas de compo définitive (le blessé l'a annulée) = ni rappel ni archivage
  const archiveReminders = () => t.admin(`select recipient_ids from notifications_feed where match_id = $1 and type = 'archive_reminder'`, [match.id])
  await t.admin('select private.remind_archive()')
  t.check('068 : pas de rappel d’archivage sans compo définitive', (await archiveReminders()).length === 0)
  await t.rejects('068 : compo non définitive pas archivable', boss, 'select archive_composition($1)', [first.r.id])
  await t.admin('update compositions set is_final = true where id = $1', [first.r.id])
  // 064 : rappel d'archivage aux admins, une seule fois
  await t.admin('select private.remind_archive()')
  const [archiveReminder] = await archiveReminders()
  t.check('064 : match terminé non archivé, rappel aux admins seulement',
    Boolean(archiveReminder) && archiveReminder.recipient_ids.includes(bossId) && !archiveReminder.recipient_ids.includes(memberId))
  await t.admin('select private.remind_archive()')
  t.check('064 : un seul rappel d’archivage par match', (await archiveReminders()).length === 1)
  await t.as(boss, 'select archive_composition($1, 5::smallint, 3::smallint)', [first.r.id])
  t.check('historique archivé', (await t.as(member, 'select * from composition_history')).length === 1)
  await t.rejects('068 : match déjà archivé, pas de second archivage', boss, 'select archive_composition($1)', [first.r.id])
  await t.as(boss, 'delete from composition_history where match_id = $1', [match.id])
  await t.as(boss, 'select archive_composition($1, 5::smallint, 3::smallint)', [first.r.id])
  t.check('068 : retiré de l’Historique par un admin, de nouveau archivable',
    (await t.as(member, 'select * from composition_history')).length === 1)


  // Correction des équipes d'un match archivé
  const [{ id: historyId }] = await t.admin('select id from composition_history')
  const fixTeams = 'select update_history_teams($1, $2, $3)'
  const [a, b] = [ids.slice(0, 5), ids.slice(5, 10)]
  await t.rejects('membre : ne corrige pas les équipes archivées', member, fixTeams,
    [historyId, JSON.stringify(a), JSON.stringify(b)])
  await t.rejects('joueur en double refusé', boss, fixTeams,
    [historyId, JSON.stringify(a), JSON.stringify([a[0], ...b.slice(1)])])
  await t.rejects('équipe de plus de 5 refusée', boss, fixTeams,
    [historyId, JSON.stringify([...a, ids[10]]), JSON.stringify(b)])
  await t.rejects('équipe vide refusée', boss, fixTeams, [historyId, JSON.stringify([]), JSON.stringify(b)])
  await t.rejects('joueur inconnu refusé', boss, fixTeams,
    [historyId, JSON.stringify(a), JSON.stringify([...b.slice(1), '00000000-0000-0000-0000-000000000000'])])
  await t.admin('alter table matches disable trigger all')
  await t.admin(`insert into mvp_votes (match_id, voter_player_id, voted_player_id) values ($1, $2, $3), ($1, $3, $2)`,
    [match.id, ids[0], ids[5]])
  await t.admin('alter table matches enable trigger all')
  await t.as(boss, fixTeams, [historyId, JSON.stringify(a), JSON.stringify([...b.slice(1), 'guest:Karim'])])
  const [fixed] = await t.admin('select turquoise, noire, score_turquoise from composition_history')
  t.check('équipes corrigées (invité ajouté, score conservé)',
    fixed.noire.some((p) => p.key === 'guest:Karim' && p.name === 'Karim') &&
    !fixed.noire.some((p) => p.key === ids[5]) && fixed.score_turquoise === 5)
  t.check('votes du joueur retiré supprimés', (await t.admin('select * from mvp_votes')).length === 0)
  t.check('notifications créées', types.join() ===
    // 065 : « compos ouvertes » au verrouillage ; le fil ne garde que les 5 dernières (l'ouverture des dispos est sortie)
    'composition_revote,match_rescheduled,selection_published,composition_final'.split(',').sort().join())

  // Mêmes 10 qu'un match archivé : sa compo est proposée par le système, une seule fois
  await t.admin('update players set is_injured = false where id = $1', [starter])
  const [past] = await t.admin('select turquoise, noire from composition_history')
  const keysOf = (team) => team.map((p) => p.key)
  const pastTeams = [keysOf(past.turquoise), keysOf(past.noire)]
  const asEntry = (key) => key.startsWith('guest:')
    ? { slot_type: 'starter', guest_name: key.slice(6) } : { slot_type: 'starter', player_id: key }
  const [{ nextWeek }] = await t.admin(`select ($1::date + 7) as "nextWeek"`, [week])
  await t.as(member, 'select ensure_week_matches($1, $2)', [GROUP, nextWeek])
  const [again] = await t.admin('select id from matches where week_key = $1', [nextWeek])
  // Le même match joué une autre fois avec les maillots inversés : une seule proposition
  await t.admin('alter table matches disable trigger all')
  const [older] = await t.admin(`insert into matches (group_id, week_key, scheduled_at)
    values ($1, $2::date - 28, now() - interval '30 days') returning id, week_key`, [GROUP, week])
  await t.admin('alter table matches enable trigger all')
  await t.admin(`insert into composition_history (group_id, match_id, week_key, played_at, title, turquoise, noire, author_name, voters)
    select group_id, $1, $2, now() - interval '30 days', 'Ancienne', noire, turquoise, 'X', '[]' from composition_history limit 1`,
    [older.id, older.week_key])
  const suggest = 'select suggest_past_compositions($1) as n'
  t.check('compo système : rien tant que les 10 ne sont pas publiés', (await t.as(member, suggest, [again.id]))[0].n === 0)
  await t.as(boss, 'select publish_selection($1, $2)', [again.id, JSON.stringify([...pastTeams[1], ...pastTeams[0]].map(asEntry))])
  const intruder = await signUp('intrus@example.com')
  await t.rejects('compo système : réservée aux membres du groupe', intruder, suggest, [again.id])
  await t.admin('delete from auth.users where id = $1', [intruder])
  t.check('compo système : ajoutée dès la publication des mêmes 10, une seule fois', (await t.as(member, suggest, [again.id]))[0].n === 0 &&
    (await t.admin('select 1 from compositions where match_id = $1 and is_system', [again.id])).length === 1)
  const system = await t.admin('select * from compositions where match_id = $1', [again.id])
  t.check('compo système : sans auteur, 0 vote, mêmes équipes', system.length === 1 && system[0].is_system &&
    system[0].author_player_id === null && system[0].team_turquoise.join() === pastTeams[0].join() &&
    (await t.admin('select 1 from composition_votes where composition_id = $1', [system[0].id])).length === 0)
  t.check('compo système : ne compte pas dans la limite de 3', (await t.admin(
    'select count(*)::int as n from compositions where match_id = $1 and author_player_id is not null', [again.id]))[0].n === 0)
  t.check('compo système : une seule fois', (await t.as(boss, suggest, [again.id]))[0].n === 0)
  await t.rejects('065 : compo système visible, mais vote fermé tant que les 10 ne sont pas verrouillés', member,
    'insert into composition_votes (composition_id, player_id) values ($1, $2)', [system[0].id, memberId])
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  const opened = await t.admin(`select recipient_ids from notifications_feed where match_id = $1 and type = 'composition_revote' and payload->>'opened' = 'true'`, [again.id])
  t.check('065 : 1er verrouillage, les joueurs du match sont prévenus que les compos sont ouvertes',
    opened.length === 1 && opened[0].recipient_ids.includes(memberId))
  await unlock(again.id)
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  t.check('065 : reverrouiller les mêmes 10 ne renvoie pas l’annonce',
    (await t.admin(`select 1 from notifications_feed where match_id = $1 and payload->>'opened' = 'true'`, [again.id])).length === 1)
  const [dupSystem] = await t.as(member, propose, [again.id, ...pastTeams.map((x) => JSON.stringify(x))])
  t.check('compo système : la reproposer = voter pour elle', dupSystem.r.duplicate && dupSystem.r.id === system[0].id)
  await t.as(boss, 'delete from compositions where id = $1', [system[0].id])
  t.check('compo système : supprimée, elle ne revient pas', (await t.as(member, suggest, [again.id]))[0].n === 0)
  const restore = 'select suggest_past_compositions($1, true) as n'
  await t.rejects('compo système : seul un admin la réaffiche', member, restore, [again.id])
  t.check('compo système : réaffichée par un admin', (await t.as(boss, restore, [again.id]))[0].n === 1 &&
    (await t.admin('select 1 from compositions where match_id = $1 and is_system', [again.id])).length === 1)
  t.check('compo système : pas de doublon en la réaffichant', (await t.as(boss, restore, [again.id]))[0].n === 0)

  // Republier les 10 : la même liste ne touche à rien, une autre efface les compos et leurs votes
  const publishAgain = (keys) => t.as(boss, 'select publish_selection($1, $2)', [again.id, JSON.stringify(keys.map(asEntry))])
  const compos = () => t.admin('select id, is_system, is_final from compositions where match_id = $1', [again.id])
  const swappedTeams = [[pastTeams[1][0], ...pastTeams[0].slice(1)], [pastTeams[0][0], ...pastTeams[1].slice(1)]]
  const [mineAgain] = await t.as(member, propose, [again.id, ...swappedTeams.map((x) => JSON.stringify(x))])
  await t.as(member, 'insert into composition_votes (composition_id, player_id) values ($1, $2)', [mineAgain.r.id, memberId])
  await unlock(again.id)
  await publishAgain([...pastTeams[1], ...pastTeams[0]].reverse())
  t.check('republier les mêmes 10 : compos et votes gardés', (await compos()).length === 2 &&
    (await t.admin('select 1 from composition_votes v join compositions c on c.id = v.composition_id where c.match_id = $1', [again.id])).length === 1)
  const [systemNow] = (await compos()).filter((c) => c.is_system)
  await t.rejects('065 : pas de compo définitive tant que les 10 ne sont pas verrouillés', boss,
    'select set_final_composition($1)', [systemNow.id])
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  await t.as(boss, 'select set_final_composition($1)', [systemNow.id])
  await unlock(again.id)
  const invert = 'select invert_final_composition($1)'
  await t.rejects('inverser les couleurs : réservé aux admins', member, invert, [systemNow.id])
  const [beforeInvert] = await t.admin('select team_turquoise, team_noire from compositions where id = $1', [systemNow.id])
  await t.as(boss, invert, [systemNow.id])
  const [inverted] = await t.admin('select team_turquoise, team_noire, signature, is_final from compositions where id = $1', [systemNow.id])
  t.check('compo définitive : couleurs inversées', inverted.is_final &&
    inverted.team_turquoise.join() === beforeInvert.team_noire.join() &&
    inverted.signature.startsWith([...beforeInvert.team_noire].sort().join(',')))
  await t.rejects('inverser une compo non définitive refusé', boss, invert,
    [(await compos()).find((c) => !c.is_final).id])
  // 061 : remplacer 1 à 4 joueurs garde les compos, l'entrant prend la place exacte du sortant
  const ten = [...pastTeams[0], ...pastTeams[1]]
  const outsiders = ids.filter((id) => !ten.includes(id))
  const newcomer = outsiders[0]
  const [{ c: nineLock }] = await t.admin('select count(*)::int as c from selection_entries e join weekly_selections w on w.id = e.selection_id where w.match_id = $1', [again.id])
  t.check('061 : 10 titulaires publiés avant le test du cadenas', nineLock === 10)
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  await t.rejects('061 : verrouillé, pas de remplacement sans ouvrir le cadenas', boss, 'select publish_selection($1, $2)',
    [again.id, JSON.stringify(ten.map((k) => (k === ten[0] ? newcomer : k)).map(asEntry))])
  await unlock(again.id)
  const out = ten.includes(memberId) ? memberId : ten[0]
  const voteOf = (pid) => t.admin('select 1 from composition_votes v join compositions c on c.id = v.composition_id where c.match_id = $1 and v.player_id = $2', [again.id, pid])
  await t.admin('insert into composition_votes (composition_id, player_id) values ($1, $2) on conflict do nothing', [mineAgain.r.id, out])
  const stayer = ten.find((k) => k !== out && !k.startsWith('guest:'))
  await t.admin('insert into composition_votes (composition_id, player_id) values ($1, $2) on conflict do nothing', [mineAgain.r.id, stayer])
  const beforeSwap = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  await publishAgain(ten.map((k) => (k === out ? newcomer : k)))
  const afterSwap = await t.admin('select id, team_turquoise, team_noire, is_final, signature, selection_signature from compositions where match_id = $1 order by id', [again.id])
  const swapKey = (k) => (k === out ? newcomer : k)
  const [{ sig: tenSig }] = await t.admin('select private.starter_signature($1) as sig', [again.id])
  t.check('061 : 1 remplacement, compos gardées, sortant remplacé à sa place exacte',
    afterSwap.length === 2 && afterSwap.every((c, i) =>
      c.id === beforeSwap[i].id &&
      c.team_turquoise.join() === beforeSwap[i].team_turquoise.map(swapKey).join() &&
      c.team_noire.join() === beforeSwap[i].team_noire.map(swapKey).join() &&
      c.selection_signature === tenSig &&
      c.signature === [...c.team_turquoise].sort().join(',') + '|' + [...c.team_noire].sort().join(',')))
  t.check('062 : remplacement, la compo définitive redevient une compo proposée', !afterSwap.some((c) => c.is_final))
  t.check('062 : remplacement, tous les votes remis à zéro',
    (await voteOf(out)).length === 0 && (await voteOf(stayer)).length === 0)
  t.check('062 : après remplacement, les 10 restent ouverts', !(await isLocked(again.id)))
  const revotes = () => t.admin(`select recipient_ids from notifications_feed where match_id = $1 and type = 'composition_revote'
    and payload->>'opened' is null`, [again.id])
  t.check('062 : pas de demande de revote tant que le cadenas est ouvert', (await revotes()).length === 0)
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  const [revote] = await revotes()
  const [{ n: matchPlayers }] = await t.admin(`select count(*)::int as n from selection_entries e join weekly_selections w on w.id = e.selection_id
    where w.match_id = $1 and e.player_id is not null`, [again.id])
  t.check('062 : cadenas refermé, les joueurs du match (titulaires et remplaçants) sont invités à revoter',
    Boolean(revote) && revote.recipient_ids.length === matchPlayers && revote.recipient_ids.includes(newcomer) && !revote.recipient_ids.includes(out))
  await unlock(again.id)
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  t.check('062 : refermer encore sans remplacement : pas de 2e demande', (await revotes()).length === 1)
  await unlock(again.id)
  // Deux remplacements : le sortant le plus haut dans la liste est remplacé par l'entrant le plus haut
  const current = ten.map(swapKey)
  const [o1, o2] = [current[1], current[7]]
  const [i1, i2] = [outsiders[1], outsiders[2]]
  const before2 = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  await publishAgain(current.map((k) => (k === o1 ? i1 : k === o2 ? i2 : k)))
  const after2 = await t.admin('select team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  const map2 = (k) => (k === o1 ? i1 : k === o2 ? i2 : k)
  t.check('061 : 2 remplacements appariés dans l’ordre de la liste', after2.length === 2 && after2.every((c, i) =>
    c.team_turquoise.join() === before2[i].team_turquoise.map(map2).join() &&
    c.team_noire.join() === before2[i].team_noire.map(map2).join()))
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  t.check('061 : cadenas refermé à la main avec 10 titulaires', await isLocked(again.id))
  await unlock(again.id)
  // 063 : titulaire blessé sans remplaçant (9 titulaires), puis un 10e ajouté = remplacement, compos gardées
  const noSub = ten.map(swapKey).map(map2)
  await publishAgain(noSub)
  const hurt = noSub.find((k, i) => i > 0 && !k.startsWith('guest:') && ![bossId, memberId].includes(k))
  const compoBefore = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  await t.admin('update players set is_injured = true where id = $1', [hurt])
  const [{ n: nine }] = await t.admin(`select count(*)::int as n from selection_entries e join weekly_selections w on w.id = e.selection_id
    where w.match_id = $1 and e.slot_type = 'starter'`, [again.id])
  t.check('063 : blessé sans remplaçant, 9 titulaires et compos intactes', nine === 9 &&
    (await t.admin('select 1 from compositions where match_id = $1', [again.id])).length === compoBefore.length)
  const tenth = out // sorti au 1er remplacement, de nouveau libre
  await publishAgain([...noSub.filter((k) => k !== hurt), tenth])
  const compoAfter = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  const map3 = (k) => (k === hurt ? tenth : k)
  t.check('063 : le 10e ajouté prend la place exacte du blessé, compos gardées',
    compoAfter.length >= compoBefore.length && compoBefore.every((c) => {
      const a = compoAfter.find((x) => x.id === c.id)
      return a && a.team_turquoise.join() === c.team_turquoise.map(map3).join() && a.team_noire.join() === c.team_noire.map(map3).join()
    }))
  await t.admin('update players set is_injured = false where id = $1', [hurt])
  // 065 : publier les 10 incomplets garde les compos, la place du sortant attend le joueur ajouté
  const curTen = [...noSub.filter((k) => k !== hurt), tenth]
  const leftOut = curTen[9]
  const keptBefore = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  await t.as(boss, 'select set_final_composition($1)', [keptBefore[0].id])
  await unlock(again.id)
  await publishAgain(curTen.slice(0, 9))
  await t.rejects('061 : pas de cadenas avec 9 titulaires', boss, 'select set_selection_lock($1, true)', [again.id])
  const keptAfter = await t.admin('select id, team_turquoise, team_noire, is_final from compositions where match_id = $1 order by id', [again.id])
  t.check('065 : 9 titulaires publiés, compos gardées telles quelles', keptAfter.length === keptBefore.length &&
    keptAfter.every((c, i) => c.id === keptBefore[i].id && c.team_turquoise.join() === keptBefore[i].team_turquoise.join() &&
      c.team_noire.join() === keptBefore[i].team_noire.join()))
  t.check('065 : 9 titulaires publiés, définitive annulée, votes à zéro, revote en attente', !keptAfter.some((c) => c.is_final) &&
    (await t.admin('select 1 from composition_votes v join compositions c on c.id = v.composition_id where c.match_id = $1', [again.id])).length === 0 &&
    (await t.admin('select revote_pending from weekly_selections where match_id = $1', [again.id]))[0].revote_pending === true)
  await t.rejects('065 : pas de vote tant que les 10 ne sont pas verrouillés', member,
    'insert into composition_votes (composition_id, player_id) values ($1, $2)', [keptAfter[0].id, memberId])
  const filler = hurt // guéri, de nouveau libre
  await publishAgain([...curTen.slice(0, 9), filler])
  const filled = await t.admin('select id, team_turquoise, team_noire from compositions where match_id = $1 order by id', [again.id])
  const map4 = (k) => (k === leftOut ? filler : k)
  t.check('065 : le 10e ajouté reprend la place laissée vide dans chaque compo', filled.length === keptBefore.length &&
    filled.every((c, i) => c.team_turquoise.join() === keptBefore[i].team_turquoise.map(map4).join() &&
      c.team_noire.join() === keptBefore[i].team_noire.map(map4).join()))
  // Publier et verrouiller en une fois : une seule notification, les compos s'ouvrent
  const revotesBefore = (await t.admin(`select 1 from notifications_feed where match_id = $1 and type = 'composition_revote'`, [again.id])).length
  await t.rejects('065 : publier et verrouiller demande 10 titulaires', boss, 'select publish_selection($1, $2, true)',
    [again.id, JSON.stringify(ten.slice(0, 9).map(asEntry))])
  await t.as(boss, 'select publish_selection($1, $2, true)', [again.id, JSON.stringify(ten.map(asEntry))])
  const lockedFeed = await t.admin('select type, payload from notifications_feed where match_id = $1 order by created_at desc, id desc', [again.id])
  t.check('065 : publier et verrouiller = verrouillé, une seule notification « publiés et verrouillés »',
    (await isLocked(again.id)) && lockedFeed[0].type === 'selection_published' && lockedFeed[0].payload.locked === true &&
    lockedFeed.filter((n) => n.type === 'composition_revote').length === revotesBefore)
  const [mine5] = await t.as(member, propose, [again.id, ...swappedTeams.map((x) => JSON.stringify(x))])
  await unlock(again.id)
  await publishAgain([...ten.slice(0, 5), ...outsiders.slice(0, 5)])
  t.check('061 : 5 changements = autre équipe, compos effacées', Boolean(mine5) && (await compos()).length === 0)
  const [{ scheduled_at: againAt }] = await t.admin('select scheduled_at from matches where id = $1', [again.id])
  await t.admin('alter table matches disable trigger all')
  await t.admin(`update matches set scheduled_at = now() - interval '5 minutes' where id = $1`, [again.id])
  await t.admin('update weekly_selections set locked_at = now() where match_id = $1', [again.id])
  await t.rejects('061 : match commencé, plus de déverrouillage', boss, 'select set_selection_lock($1, false)', [again.id])
  await t.admin('update matches set scheduled_at = $2 where id = $1', [again.id, againAt])
  await t.admin('alter table matches enable trigger all')
  await unlock(again.id)
  await publishAgain([...pastTeams[0], ...pastTeams[1]])
  const backAgain = await compos()
  t.check('retour aux 10 d’un match archivé : compo du système reproposée', backAgain.length === 1 && backAgain[0].is_system && !backAgain[0].is_final)
  // 065 : publier une liste vide = vider les 10 (réinitialiser), sans notification
  await t.admin('delete from notifications_feed where match_id = $1', [again.id])
  await t.as(boss, 'select set_selection_lock($1, true)', [again.id])
  await t.rejects('065 : vider les 10 verrouillés refusé', boss, 'select publish_selection($1, $2)', [again.id, '[]'])
  await unlock(again.id)
  await t.as(boss, 'select publish_selection($1, $2)', [again.id, '[]'])
  t.check('065 : liste vide = 10 vidés (pas encore publiés), compos effacées, personne prévenu',
    (await t.admin('select 1 from weekly_selections where match_id = $1', [again.id])).length === 0 &&
    (await compos()).length === 0 &&
    (await t.admin('select 1 from notifications_feed where match_id = $1', [again.id])).length === 0)
  await t.admin('delete from notifications_feed where match_id = $1', [again.id])
  await t.admin('delete from matches where id in ($1, $2)', [again.id, older.id])

  // Inscription directe par code d'invitation
  const [{ invite_code: code }] = await t.admin('select invite_code from groups where id = $1', [GROUP])
  const newbie = await signUp('nouveau@example.com')
  const joinArgs = (c, consent = true, claim = null) =>
    [c, 'Nouveau', 'Dupont', null, null, 'Milieu', consent, claim]
  const join = 'select join_group($1, $2, $3, $4, $5, $6, $7, $8) as gid'
  await t.rejects('code inconnu refusé', newbie, join, joinArgs('nimportequoi'))
  await t.rejects('sans consentement refusé', newbie, join, joinArgs(code, false))
  const claimable = await t.as(newbie, 'select * from list_claimable_players($1)', [code])
  t.check('fiches reprenables : sans compte seulement',
    claimable.some((r) => r.first_name === 'Alex') && !claimable.some((r) => r.first_name === 'Chris'))
  const alex = claimable.find((r) => r.first_name === 'Alex')
  await t.rejects('fiche déjà liée non reprenable', newbie, join, joinArgs(code, true, chrisId))
  const [{ gid: joined }] = await t.as(newbie, join, joinArgs(code, true, alex.id))
  t.check('reprise de fiche par le lien', joined === GROUP && (await playerOf(newbie)) === alex.id)
  const newbie2 = await signUp('nouveau2@example.com')
  await t.as(newbie2, join, joinArgs(code))
  t.check('nouvelle fiche créée', Boolean(await playerOf(newbie2)))
  t.check('inscription : membre voit l’annuaire',
    (await t.as(newbie2, 'select * from players_directory')).length > 5)

  // Création d'un groupe
  const loner = await signUp('seul@example.com')
  await t.rejects('sans groupe : pas de création', loner, 'select create_group($1)', ['Mon équipe'])
  const [{ create_group: mine }] = await t.as(newbie2, 'select create_group($1)', ['Les Lions d’été'])
  const created = (await t.admin('select * from groups where id = $1', [mine]))[0]
  t.check('groupe créé avec un identifiant lisible', created.slug === 'les-lions-d-ete' && created.invite_code.length === 12)
  t.check('le créateur est admin du nouveau groupe',
    (await t.admin('select is_admin from players where group_id = $1 and user_id = $2', [mine, newbie2]))[0]?.is_admin === true)
  t.check('le créateur est président du nouveau groupe (049)',
    (await t.admin('select is_president from players where group_id = $1 and user_id = $2', [mine, newbie2]))[0]?.is_president === true)
  t.check('les autres groupes restent invisibles',
    (await t.as(member, 'select * from groups where id = $1', [mine])).length === 0)

  // Stockage : photos de profil et logos
  const putObject = (bucket, name) =>
    ['insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, name]]
  await t.as(member, ...putObject('avatars', `${GROUP}/${memberId}-1.jpg`))
  t.check('membre : sa photo enregistrée', true)
  await t.rejects('membre : pas la photo d’un autre', member, ...putObject('avatars', `${GROUP}/${chrisId}-1.jpg`))
  await t.rejects('membre : pas de photo dans un autre groupe', member, ...putObject('avatars', `${mine}/${memberId}-1.jpg`))
  await t.as(boss, ...putObject('avatars', `${GROUP}/${chrisId}-1.jpg`))
  t.check('admin : photo d’un autre joueur', true)
  t.check('membre du groupe : voit les photos',
    (await t.as(newbie, "select * from storage.objects where bucket_id = 'avatars'")).length === 2)
  t.check('hors groupe : ne voit aucune photo',
    (await t.as(loner, "select * from storage.objects where bucket_id = 'avatars'")).length === 0)
  await t.rejects('membre : pas de logo', member, ...putObject('group-logos', `${GROUP}/logo-1.jpg`))
  await t.as(boss, ...putObject('group-logos', `${GROUP}/logo-1.jpg`))
  t.check('admin : logo du groupe', true)
  await t.rejects('admin : pas le logo d’un autre groupe', boss, ...putObject('group-logos', `${mine}/logo-1.jpg`))
  await t.as(member, 'update players set avatar_path = $2 where id = $1', [memberId, `${GROUP}/${memberId}-1.jpg`])

  // Notifications push : abonnements des appareils
  const save = 'select save_push_subscription($1, $2, $3, $4, $5)'
  await t.as(member, save, [memberId, 'https://push.example/abc', 'key', 'auth', 'test'])
  await t.rejects('pas d’abonnement pour la fiche d’un autre', member, save,
    [chrisId, 'https://push.example/xyz', 'key', 'auth', 'test'])
  await t.as(boss, save, [bossId, 'https://push.example/boss', 'key', 'auth', 'test'])
  t.check('chacun ne voit que ses appareils',
    (await t.as(member, 'select * from push_subscriptions')).length === 1)
  await t.rejects('écriture directe des abonnements interdite', member,
    "insert into push_subscriptions (player_id, endpoint, p256dh, auth) values ($1, 'https://x', 'k', 'a')", [memberId])
  await t.admin("insert into private.push_config (id, url, secret) values (true, 'https://example.invalid', 'secret')")
  await t.admin("insert into notifications_feed (group_id, type) values ($1, 'composition_final')", [GROUP])
  t.check('envoi indisponible : la notification est quand même créée', true)
  await t.admin('delete from private.push_config')

  // Seules les 5 dernières notifications sont gardées
  for (let i = 0; i < 7; i++) {
    await t.admin(`insert into notifications_feed (group_id, type) values ($1, 'composition_final')`, [GROUP])
  }
  t.check('5 notifications gardées par groupe',
    (await t.admin('select * from notifications_feed where group_id = $1', [GROUP])).length === 5)

  // Stats Footbar : privées, jetons illisibles, effacées à la déconnexion et à l'anonymisation
  for (const [uid, sid] of [[member, 11], [boss, 12]]) {
    await t.admin("insert into footbar_connections (user_id, tokens_enc) values ($1, 'secret-chiffre')", [uid])
    await t.admin(`insert into footbar_sessions (user_id, session_id, match_id, start_date, data)
                   values ($1, $2, $3, now(), '{"distance": 4200}')`, [uid, sid, match.id])
  }
  t.check('Footbar : chacun ne voit que ses stats',
    (await t.as(member, 'select * from footbar_sessions')).length === 1 &&
    (await t.as(member, 'select user_id, connected_at from footbar_connections')).length === 1)
  await t.rejects('Footbar : jetons illisibles depuis l’appli', member, 'select tokens_enc from footbar_connections')
  await t.rejects('Footbar : écriture directe interdite', member,
    "insert into footbar_sessions (user_id, session_id, start_date, data) values ($1, 99, now(), '{}')", [member])
  await t.as(boss, 'select disconnect_footbar()')
  t.check('Footbar : déconnexion efface connexion et stats',
    (await t.admin('select * from footbar_sessions where user_id = $1', [boss])).length === 0 &&
    (await t.admin('select * from footbar_connections where user_id = $1', [boss])).length === 0 &&
    (await t.admin('select * from footbar_sessions where user_id = $1', [member])).length === 1)

  // Blessure = donnée de santé : seul le joueur concerné la déclare
  const injure = 'update players set is_injured = true where id = $1'
  await t.rejects('admin : ne déclare pas la blessure d’un autre', boss, injure, [memberId])
  await t.rejects('admin : pas de fiche créée « blessée »', boss,
    `insert into players (group_id, first_name, is_injured) values ($1, 'Zed', true)`, [GROUP])
  await t.as(member, injure, [memberId])
  t.check('joueur : déclare sa blessure', (await t.admin('select is_injured from players where id = $1', [memberId]))[0].is_injured)
  await t.rejects('admin : ne change pas la date de retour', boss,
    `update players set injured_until = current_date + 7 where id = $1`, [memberId])
  await t.as(boss, 'update players set is_injured = false where id = $1', [memberId])
  t.check('admin : peut retirer une blessure',
    !(await t.admin('select is_injured from players where id = $1', [memberId]))[0].is_injured)

  // Vidéos des matchs : liens gérés par les admins, lus par les membres seulement
  const addVideo = `insert into match_videos (match_id, label, url) values ($1, $2, $3)`
  await t.rejects('membre : n’ajoute pas de vidéo', member, addVideo, [match.id, 'Caméra 1', 'https://nas.example/v.mp4'])
  await t.rejects('vidéo : lien https obligatoire', boss, addVideo, [match.id, 'Caméra 1', 'http://nas.example/v.mp4'])
  await t.as(boss, addVideo, [match.id, 'Terrain 3 · Caméra 1', 'https://nas.example/v.mp4'])
  t.check('membre : voit les vidéos du match', (await t.as(member, 'select * from match_videos')).length === 1)
  await t.as(member, 'delete from match_videos')
  t.check('membre : ne supprime pas de vidéo', (await t.admin('select * from match_videos')).length === 1)
  await t.as(boss, addVideo, [match.id, 'Terrain 3 · Caméra 2', 'https://nas.example/v2.mp4'])
  await t.as(boss, `delete from match_videos where label = 'Terrain 3 · Caméra 2'`)
  t.check('admin : supprime une vidéo', (await t.admin('select * from match_videos')).length === 1)
  const outsider = await signUp('curieux@example.com')
  t.check('inconnu : ne voit aucune vidéo', (await t.as(outsider, 'select * from match_videos')).length === 0)
  await t.as(boss, `update groups set video_share_url = 'https://nas.example/sharing/abc' where id = $1`, [GROUP])
  await t.as(member, `update groups set video_share_url = 'https://pirate.example' where id = $1`, [GROUP])
  const [{ video_share_url: share }] = await t.admin('select video_share_url from groups where id = $1', [GROUP])
  t.check('dossier vidéo réservé aux admins', share === 'https://nas.example/sharing/abc')

  // Retrait par un admin : coordonnées et compte de connexion effacés
  await t.admin(`update players set phone = '0600000000', home_address = '1 rue X', home_lat = 43.3, home_lon = 5.4,
    birth_date = '1990-01-01' where id = $1`, [chrisId])
  await t.as(boss, 'select remove_player($1, $2)', [chrisId, 'départ'])
  const [gone] = await t.admin('select * from players where id = $1', [chrisId])
  t.check('retrait : coordonnées effacées', gone.deleted_at && !gone.phone && !gone.home_address &&
    gone.home_lat === null && !gone.birth_date && gone.first_name === 'Chris')
  t.check('retrait : compte de connexion supprimé',
    (await t.admin('select 1 from auth.users where id = $1', [stranger])).length === 0)

  const [exported] = await t.as(member, 'select export_my_data() as d')
  t.check('export JSON', exported.d.profiles.length === 1)
  await t.as(member, "update players set last_name = 'Girard' where id = $1", [memberId])
  await t.as(member, 'select anonymize_player($1)', [memberId])
  t.check('appareils retirés à l’anonymisation',
    (await t.admin('select * from push_subscriptions where player_id = $1', [memberId])).length === 0)
  t.check('nom de famille effacé à l’anonymisation',
    (await t.admin('select last_name from players where id = $1', [memberId]))[0].last_name === null)
  t.check('photo détachée à l’anonymisation',
    (await t.admin('select avatar_path from players where id = $1', [memberId]))[0].avatar_path === null)
  const [history] = await t.admin('select * from composition_history')
  t.check('anonymisation des archives', JSON.stringify(history).includes('Joueur anonymisé') &&
    !JSON.stringify(history).includes('Maxime 2'))
  t.check('compte de connexion supprimé', (await t.admin('select 1 from auth.users where id = $1', [member])).length === 0)
  t.check('Footbar : stats effacées à l’anonymisation',
    (await t.admin('select * from footbar_sessions where user_id = $1', [member])).length === 0 &&
    (await t.admin('select * from footbar_connections where user_id = $1', [member])).length === 0)
  t.check('journal d’audit alimenté', (await t.as(boss, 'select * from gdpr_audit_logs')).length > 0)
  await t.rejects('anonyme : aucune RPC', '', 'select export_my_data()')

  // Tâche planifiée (pg_cron) : ouverture automatique annoncée sans que personne n'ouvre l'appli
  await t.rejects('membre : pas d’accès à la tâche planifiée', boss, 'select private.availability_tick()')
  await t.admin(`delete from matches where scheduled_at > now()`)
  await t.admin('select private.availability_tick()')
  const [next] = await t.admin(`select id, week_key, availability_opens_at from matches where scheduled_at > now() and group_id = $1`, [GROUP])
  t.check('tâche planifiée : match de la semaine à venir créé', Boolean(next?.availability_opens_at))
  const tick = async () => (await t.admin('select private.availability_tick() as n'))[0].n
  const notices = () => t.admin(`select id, recipient_ids from notifications_feed
    where type = 'availability_opened' and match_id = $1 order by created_at`, [next.id])
  // Les changements « tout seuls » (l'heure qui passe) se font sans le déclencheur de l'enregistrement admin
  const silently = async (sql) => {
    await t.admin('alter table matches disable trigger matches_announce_open')
    await t.admin(sql, [next.id])
    await t.admin('alter table matches enable trigger matches_announce_open')
  }
  await silently(`update matches set availability_mode = 'default', availability_opens_at = scheduled_at - interval '1 hour',
    availability_announced_at = null, availability_notified_ids = '{}' where id = $1`)
  await t.admin('delete from notifications_feed where match_id = $1', [next.id])

  const other = await signUp('autre@example.com')
  const [{ id: alexId }] = await t.admin(`update players set user_id = $1 where first_name = 'Alex' returning id`, [other])
  await silently(`update matches set availability_mode = 'players' where id = $1`)
  t.check('Sélection vide : aucune annonce', (await tick()) === 0 && (await notices()).length === 0)
  await t.as(boss, 'insert into match_early_access (match_id, player_id) values ($1, $2)', [next.id, bossId])
  let list = await notices()
  t.check('Sélection : annonce aux seuls joueurs cochés', list.length === 1 && list[0].recipient_ids.join() === bossId)
  t.check('Sélection : invisible pour les autres',
    (await t.as(other, `select * from notifications_feed where id = $1`, [list[0].id])).length === 0 &&
    (await t.as(boss, `select * from notifications_feed where id = $1`, [list[0].id])).length === 1)
  t.check('Sélection : pas de doublon', (await tick()) === 0 && (await notices()).length === 1)

  await silently(`update matches set availability_mode = 'default', availability_opens_at = now() - interval '1 minute' where id = $1`)
  t.check('tâche planifiée : ouverture automatique annoncée', (await tick()) === 1)
  list = await notices()
  t.check('ouverture à tous : sans ceux déjà prévenus', list.length === 2 &&
    list[1].recipient_ids.includes(alexId) && !list[1].recipient_ids.includes(bossId))
  t.check('tâche planifiée : aucune annonce en double', (await tick()) === 0 && (await notices()).length === 2)

  // Parcours admin : Sélection enregistrée, puis « Ouvrir maintenant » → le reste du groupe, sans doublon
  await t.as(boss, `update matches set availability_mode = 'default',
    availability_opens_at = scheduled_at - interval '1 hour' where id = $1`, [next.id])
  await t.admin('delete from notifications_feed where match_id = $1', [next.id])
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [next.id])
  list = await notices()
  t.check('admin : Sélection → seuls les cochés', list.length === 1 && list[0].recipient_ids.join() === bossId)
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [next.id])
  list = await notices()
  t.check('admin : puis Ouvrir maintenant → les autres seulement', list.length === 2 &&
    list[1].recipient_ids.includes(alexId) && !list[1].recipient_ids.includes(bossId))
  t.check('admin : Alex voit l’annonce, pas celle de la Sélection',
    (await t.as(other, `select id from notifications_feed where match_id = $1`, [next.id])).map((r) => r.id).join() === list[1].id)
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [next.id])
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [next.id])
  t.check('admin : allers-retours sans nouvelle notif', (await notices()).length === 2)
  t.check('tâche planifiée : pas de second match créé',
    (await t.admin(`select n.id from matches m join matches n on n.week_key = m.week_key and n.group_id = m.group_id
      where m.id = $1`, [next.id])).length === 1)

  // Réinitialiser les semaines à venir après des essais
  await t.as(boss, `insert into availabilities (match_id, player_id, status) values ($1, $2, 'available')`, [next.id, bossId])
  await t.as(boss, 'select save_selection_draft($1, $2)', [next.id, JSON.stringify([{ slot_type: 'starter', player_id: bossId }])])
  const [{ later }] = await t.admin(`select ($1::date + 7) as later`, [next.week_key])
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, later])
  const [before] = await t.admin('select scheduled_at from matches where id = $1', [next.id])
  const historyBefore = (await t.admin('select * from composition_history')).length
  const reset = (who, from) => t.as(who, 'select reset_upcoming_weeks($1, $2) as r', [GROUP, from])
  await t.rejects('réinitialisation : réservée aux admins', other, 'select reset_upcoming_weeks($1, $2)', [GROUP, next.week_key])
  await t.rejects('réinitialisation : jamais une semaine passée', boss,
    `select reset_upcoming_weeks($1, (now() - interval '14 days')::date)`, [GROUP])
  const [{ r }] = await reset(boss, next.week_key)
  t.check('réinitialisation : les deux semaines à venir', r.weeks.length === 2 && r.skipped === 1) // le match archivé de la suite des tests est protégé
  const fresh = await t.admin('select * from matches where group_id = $1 and week_key = $2', [GROUP, next.week_key])
  t.check('réinitialisation : un match vierge à la même heure', fresh.length === 1 && fresh[0].id !== next.id &&
    fresh[0].scheduled_at.getTime() === before.scheduled_at.getTime() && fresh[0].availability_mode === 'default' &&
    fresh[0].availability_announced_at === null && fresh[0].availability_notified_ids.length === 0)
  t.check('réinitialisation : dispos, Sélection, brouillon et notifications effacés',
    (await t.admin('select 1 from availabilities where match_id = $1', [next.id])).length === 0 &&
    (await t.admin('select 1 from match_early_access where match_id = $1', [next.id])).length === 0 &&
    (await t.admin('select 1 from selection_drafts where match_id = $1', [next.id])).length === 0 &&
    (await t.admin('select 1 from notifications_feed where match_id = $1', [next.id])).length === 0)
  t.check('réinitialisation : historique intact', (await t.admin('select * from composition_history')).length === historyBefore)
  t.check('réinitialisation : relançable sans effet de bord', (await reset(boss, next.week_key))[0].r.weeks.length === 2 &&
    (await t.admin('select 1 from matches where group_id = $1 and week_key >= $2 and scheduled_at > now()',
      [GROUP, next.week_key])).length === 2)

  // Ouverture automatique : règle « X jours avant à telle heure », jamais avant la fin du match précédent (migration 025)
  t.check('règle : ancien jour d’ouverture repris (lundi pour mercredi = 2 jours)',
    (await t.admin('select open_days_before from groups where id = $1', [GROUP]))[0].open_days_before === 2)
  const [{ id: laterId }] = await t.admin(`select id from matches where group_id = $1 and week_key = $2`, [GROUP, later])
  const opening = async () => (await t.admin(`select availability_opens_at as o, private.rule_opening(group_id, scheduled_at) as rule,
    private.previous_match_end(group_id, scheduled_at, id) as prev from matches where id = $1`, [laterId]))[0]
  let o = await opening()
  t.check('règle : ouverture du match = règle du groupe', o.o.getTime() === o.rule.getTime())
  await t.as(other, 'update groups set open_days_before = 1 where id = $1', [GROUP])
  t.check('membre : ne change pas la règle',
    (await t.admin('select open_days_before from groups where id = $1', [GROUP]))[0].open_days_before === 2)
  await t.as(boss, `update groups set open_days_before = 1, default_open_time = '19:00' where id = $1`, [GROUP])
  o = await opening()
  const [{ expected }] = await t.admin(`select ((scheduled_at at time zone 'Europe/Paris')::date - 1 + time '19:00')
    at time zone 'Europe/Paris' as expected from matches where id = $1`, [laterId])
  t.check('règle : appliquée aux matchs à venir dès l’enregistrement', o.o.getTime() === expected.getTime())
  await t.as(boss, `update groups set open_days_before = 14 where id = $1`, [GROUP])
  o = await opening()
  t.check('règle : jamais avant la fin du match précédent', o.prev && o.rule < o.prev && o.o.getTime() === o.prev.getTime())
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [laterId])
  t.check('Sélection : possible sans tenir compte de l’automatique',
    (await t.admin('select availability_mode from matches where id = $1', [laterId]))[0].availability_mode === 'players')
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [laterId])
  t.check('Ouvrir maintenant : ouvert tout de suite, sans tenir compte de l’automatique',
    (await t.admin('select availability_mode, availability_announced_at from matches where id = $1', [laterId]))
      .every((r) => r.availability_mode === 'all' && r.availability_announced_at))
  await t.as(boss, `update matches set availability_mode = 'default' where id = $1`, [laterId])
  await t.as(boss, `update groups set open_days_before = 2, default_open_time = '08:00' where id = $1`, [GROUP])
  o = await opening()
  t.check('règle : retour au réglage habituel', o.o.getTime() === o.rule.getTime())

  // Exception sur un match : date propre, non écrasée par la règle commune (migration 027)
  const [{ custom }] = await t.admin(`select private.rule_opening(group_id, scheduled_at) + interval '1 day 3 hours' as custom
    from matches where id = $1`, [laterId])
  await t.as(boss, `update matches set availability_opens_custom = true, availability_opens_at = $2 where id = $1`, [laterId, custom])
  o = await opening()
  t.check('exception : date propre au match', o.o.getTime() === custom.getTime())
  await t.as(boss, `update groups set open_days_before = 1 where id = $1`, [GROUP])
  o = await opening()
  t.check('exception : la règle commune ne l’écrase pas', o.o.getTime() === custom.getTime())
  await t.as(boss, `update matches set availability_opens_custom = false where id = $1`, [laterId])
  o = await opening()
  t.check('exception retirée : retour à la règle commune', o.o.getTime() === o.rule.getTime())
  await t.as(boss, `update matches set availability_opens_custom = true, availability_opens_at = now() - interval '30 days' where id = $1`, [laterId])
  o = await opening()
  t.check('exception : libre, même avant la fin du match précédent', o.o < o.prev && o.o.getTime() !== o.rule.getTime())
  await t.as(boss, `update matches set availability_opens_custom = false where id = $1`, [laterId])
  await t.as(boss, `update groups set open_days_before = 2 where id = $1`, [GROUP])

  // Tâche planifiée robuste : un groupe en erreur ne bloque pas les annonces des autres (migration 029)
  const [{ id: brokenGroup }] = await t.admin(`insert into groups (name, slug, max_matches_per_week) values ('Essai', 'essai-tick', 1) returning id`)
  await t.admin('alter table matches disable trigger matches_guard')
  await t.admin(`update groups set timezone = 'Pas/UnFuseau' where id = $1`, [brokenGroup])
  await t.admin('alter table matches enable trigger matches_guard')
  const [{ id: openMe }] = await t.admin(`select id from matches where group_id = $1 and week_key = $2`, [GROUP, later])
  await t.as(boss, `update matches set availability_opens_custom = true, availability_opens_at = now() + interval '1 hour' where id = $1`, [openMe])
  await t.admin('alter table matches disable trigger matches_announce_open')
  await t.admin(`update matches set availability_opens_at = now() - interval '1 minute' where id = $1`, [openMe])
  await t.admin('alter table matches enable trigger matches_announce_open')
  t.check('tâche planifiée : un groupe en erreur ne bloque pas les annonces', (await tick()) >= 1 &&
    (await t.admin('select availability_announced_at from matches where id = $1', [openMe]))[0].availability_announced_at)
  await t.admin('delete from groups where id = $1', [brokenGroup])

  // Durées de conservation automatiques (tâche de nuit, migration 023)
  await t.rejects('membre : pas d’accès à la tâche de nuit', boss, 'select private.gdpr_nightly()')
  const [chris] = await t.admin(`select last_name, nickname from players where first_name = 'Chris' and deleted_at is not null`)
  t.check('retrait : nom de famille et surnom effacés', chris && chris.last_name === null && chris.nickname === null)
  const late = await signUp('vieille-demande@example.com')
  await t.admin(`insert into account_requests (group_id, user_id, email, first_name) values ($1, $2, 'vieille-demande@example.com', 'Vieux')
    on conflict do nothing`, [GROUP, late])
  await t.admin(`update account_requests set created_at = now() - interval '40 days' where user_id = $1`, [late])
  await t.admin(`insert into gdpr_audit_logs (group_id, action, created_at) values ($1, 'purge', now() - interval '100 days')`, [GROUP])
  const sleeper = await signUp('dormeur@example.com')
  const [{ id: sleeperId }] = await t.admin(`insert into players (group_id, first_name, last_name, nickname, phone)
    values ($1, 'Dormeur', 'Durand', 'Dodo', '0600000000') returning id`, [GROUP])
  const [{ id: recentId }] = await t.admin(`insert into players (group_id, first_name) values ($1, 'Récent') returning id`, [GROUP])
  await t.admin('alter table players disable trigger players_guard')
  await t.admin(`update players set user_id = $2, created_at = now() - interval '3 years', updated_at = now() - interval '3 years'
    where id = $1`, [sleeperId, sleeper])
  await t.admin('alter table players enable trigger players_guard')
  await t.admin(`update auth.users set last_sign_in_at = now() - interval '25 months' where id = $1`, [sleeper])
  const [{ gdpr_nightly: night }] = await t.admin('select private.gdpr_nightly()')
  t.check('nuit : demande de plus de 30 jours purgée',
    night.requests >= 1 && (await t.admin('select 1 from account_requests where user_id = $1', [late])).length === 0)
  t.check('nuit : journal de plus de 90 jours purgé', night.logs >= 1 &&
    (await t.admin(`select 1 from gdpr_audit_logs where created_at < now() - interval '90 days'`)).length === 0)
  const [slept] = await t.admin('select * from players where id = $1', [sleeperId])
  t.check('nuit : fiche inactive depuis 2 ans anonymisée', night.inactive === 1 && slept.anonymized_at &&
    slept.first_name === 'Joueur anonymisé' && slept.last_name === null && slept.nickname === null && slept.phone === null)
  t.check('nuit : compte de connexion inactif supprimé',
    (await t.admin('select 1 from auth.users where id = $1', [sleeper])).length === 0)
  t.check('nuit : fiches actives et admins intacts',
    (await t.admin('select 1 from players where id = any($1) and anonymized_at is null', [[recentId, bossId]])).length === 2)
  t.check('nuit : relançable sans effet', (await t.admin('select private.gdpr_nightly() as n'))[0].n.inactive === 0)
  // 054 : contact de l'éditeur UNIVERSEL (une adresse pour toute l'appli), seul l'éditeur (admin principal) le change
  const contact = async () => {
    await t.db.exec('set role anon')
    try { return (await t.db.query('select editor_contact_email() as e')).rows[0].e } finally { await t.db.exec('reset role') }
  }
  const setContact = 'select set_editor_contact_email($1) as e'
  t.check('contact éditeur : five.cfsc@gmail.com par défaut, visible sans connexion', (await contact()) === 'five.cfsc@gmail.com')
  t.check('contact éditeur : lisible directement par un visiteur', await (async () => {
    await t.db.exec('set role anon')
    try { return (await t.db.query('select editor_contact_email from app_settings')).rows.length === 1 }
    finally { await t.db.exec('reset role') }
  })())
  t.check('contact éditeur : même adresse vue d’un autre groupe',
    (await t.as(newbie2, 'select editor_contact_email() as e'))[0].e === 'five.cfsc@gmail.com')
  t.check('contact éditeur : plus de colonne par groupe', (await t.admin(
    `select 1 from information_schema.columns where table_name = 'groups' and column_name = 'contact_email'`)).length === 0)
  await t.rejects('contact éditeur : refusé à un membre', member, setContact, ['pirate@example.com'])
  await t.rejects('contact éditeur : refusé à l’admin d’un autre groupe', newbie2, setContact, ['lions@example.com'])
  t.check('contact éditeur : l’admin d’un autre groupe n’est pas l’éditeur',
    (await t.as(newbie2, 'select is_app_editor() as e'))[0].e === false)
  t.check('contact éditeur : refusé sans connexion', await (async () => {
    await t.db.exec('set role anon')
    try { await t.db.query(setContact, ['anonyme@example.com']); return false } catch { return true }
    finally { await t.db.exec('reset role') }
  })())
  await t.rejects('contact éditeur : pas d’écriture directe dans la table', boss,
    `update app_settings set editor_contact_email = 'direct@example.com'`)
  await t.rejects('contact éditeur : pas de seconde ligne', boss,
    `insert into app_settings (id, editor_contact_email) values (true, 'x@example.com')`)
  await t.admin(`insert into players (group_id, first_name, email, is_admin) values ($1, 'Coadmin', 'coadmin@example.com', true)`, [GROUP])
  const coadmin = await signUp('coadmin@example.com')
  const coadminId = await playerOf(coadmin)
  await t.rejects('contact éditeur : refusé à un admin ordinaire', coadmin, setContact, ['autre@five.example'])
  await t.as(coadmin, `update groups set name = name where id = $1`, [GROUP])
  t.check('contact éditeur : un admin ordinaire enregistre ses réglages sans toucher au contact',
    (await contact()) === 'five.cfsc@gmail.com')
  await t.admin('update players set is_admin = false where id = $1', [coadminId])
  await t.rejects('contact éditeur : email invalide refusé', boss, setContact, ['pas un email'])
  await t.rejects('contact éditeur : adresse vide refusée', boss, setContact, ['  '])
  await t.as(boss, setContact, [' Editeur@Five.example '])
  t.check('contact éditeur : l’éditeur le change pour tous les groupes', (await contact()) === 'editeur@five.example'
    && (await t.as(newbie2, 'select editor_contact_email() as e'))[0].e === 'editeur@five.example')
  t.check('contact éditeur : auteur du changement noté',
    (await t.admin('select updated_by from app_settings'))[0].updated_by === boss)
  await t.as(boss, setContact, ['five.cfsc@gmail.com'])
  t.check('contact éditeur : remis à five.cfsc@gmail.com', (await contact()) === 'five.cfsc@gmail.com')

  // Annuler puis rétablir un match : dispos conservées, groupe prévenu des deux changements
  const [{ farWeek }] = await t.admin(`select (date_trunc('week', now())::date + 58) as "farWeek"`)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, farWeek])
  const [undo] = await t.admin('select id, scheduled_at from matches where group_id = $1 and week_key = $2', [GROUP, farWeek])
  await t.admin(`insert into availabilities (match_id, player_id, status) values ($1, $2, 'available')`, [undo.id, memberId])
  await t.as(boss, 'update matches set cancelled_at = now() where id = $1', [undo.id])
  await t.as(boss, 'update matches set cancelled_at = null where id = $1', [undo.id])
  const [back] = await t.admin('select cancelled_at from matches where id = $1', [undo.id])
  t.check('match annulé puis rétabli', back.cancelled_at === null)
  const changes = await t.admin(`select payload from notifications_feed where match_id = $1 and type = 'match_rescheduled'
    order by created_at, id`, [undo.id])
  t.check('rétablissement notifié, même date avant et après', changes.length === 2 && changes[0].payload.cancelled === true &&
    changes[1].payload.cancelled === false && new Date(changes[1].payload.old).getTime() === new Date(changes[1].payload.new).getTime())
  t.check('dispos conservées après rétablissement',
    (await t.admin('select 1 from availabilities where match_id = $1', [undo.id])).length === 1)

  // 038 : 3 matchs maximum par semaine, valeurs par défaut des matchs 2 et 3 réglables par un admin
  await t.rejects('maximum hebdo limité à 3', boss, 'update groups set max_matches_per_week = 4 where id = $1', [GROUP])
  await t.as(boss, `update groups set max_matches_per_week = 3, extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 4, kickoff: '20:00', duration_min: 90 }, { weekday: 5, kickoff: '19:00', duration_min: 60 }])])
  const [g3] = await t.admin('select max_matches_per_week, extra_matches from groups where id = $1', [GROUP])
  t.check('admin : 3 matchs et valeurs par défaut enregistrés', g3.max_matches_per_week === 3 && g3.extra_matches[0].kickoff === '20:00')
  await t.rejects('pas plus de 2 matchs en plus', boss, `update groups set extra_matches = '[{},{},{}]' where id = $1`, [GROUP])
  await t.as(member, `update groups set extra_matches = '[]' where id = $1`, [GROUP])
  const [g3b] = await t.admin('select extra_matches from groups where id = $1', [GROUP])
  t.check('membre : ne change pas les valeurs par défaut', g3b.extra_matches.length === 2)
  await t.admin(`update groups set max_matches_per_week = 1, extra_matches = '[]' where id = $1`, [GROUP])

  // 039 : ouverture automatique propre au match 2
  await t.admin(`update groups set max_matches_per_week = 3, extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 5, kickoff: '20:00', duration_min: 60, open_days_before: 1, open_time: '12:00' }])])
  const [{ wk }] = await t.admin(`select (date_trunc('week', now())::date + 72) as wk`)
  const [{ at }] = await t.admin(`select ((($1::date + 2) + time '20:00') at time zone 'Europe/Paris') as at`, [wk])
  // 044 a pu créer ce match 2 tout seul : on le refait à la main pour vérifier l'ouverture
  await t.admin('delete from matches where group_id = $1 and week_key = $2 and slot > 1', [GROUP, wk])
  const [m2] = await t.as(boss, `insert into matches (group_id, week_key, scheduled_at, slot) values ($1, $2, $3, 2)
    returning id, availability_opens_at`, [GROUP, wk, at])
  const [{ expected1 }] = await t.admin(`select ((($1::date + 1) + time '12:00') at time zone 'Europe/Paris') as expected1`, [wk])
  t.check('match 2 : ouverture selon ses propres réglages', new Date(m2.availability_opens_at).getTime() === new Date(expected1).getTime())
  await t.admin(`update groups set extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 5, kickoff: '20:00', duration_min: 60, open_days_before: 2, open_time: '09:00' }])])
  const [m2b] = await t.admin(`select availability_opens_at from matches where id = $1`, [m2.id])
  const [{ expected2 }] = await t.admin(`select (($1::date + time '09:00') at time zone 'Europe/Paris') as expected2`, [wk])
  t.check('match 2 : ouverture recalculée quand ses réglages changent', new Date(m2b.availability_opens_at).getTime() === new Date(expected2).getTime())
  await t.admin('delete from matches where group_id = $1 and slot = 2', [GROUP])
  await t.admin(`update groups set max_matches_per_week = 1, extra_matches = '[]' where id = $1`, [GROUP])

  // 041 : titre de président, une seule personne par groupe
  await t.admin(`insert into players (group_id, first_name, email) values ($1, 'Paul', 'paul@example.com')`, [GROUP])
  const paul = await signUp('paul@example.com')
  const paulId = await playerOf(paul)
  const [{ id: aliceId }] = await t.admin(`select id from players where first_name = 'Alex' and deleted_at is null`)
  await t.rejects('membre : ne peut pas se proclamer président (direct)', paul,
    'update players set is_president = true where id = $1', [paulId])
  await t.rejects('membre : ne peut pas se proclamer président (RPC)', paul, 'select set_president($1, $2)', [GROUP, paulId])
  await t.rejects('admin : pas de président en direct non plus', boss,
    'update players set is_president = true where id = $1', [paulId])
  await t.as(boss, 'select set_president($1, $2)', [GROUP, paulId])
  const presidents = async () => (await t.admin('select id from players where group_id = $1 and is_president', [GROUP])).map((r) => r.id)
  t.check('admin : désigne le président', (await presidents()).join() === paulId)
  t.check('annuaire : titre visible',
    (await t.as(paul, 'select is_president from players_directory where id = $1', [paulId]))[0]?.is_president === true)
  t.check('un seul président par groupe (garanti par la base)', await t.admin(
    'update players set is_president = true where id = $1', [aliceId]).then(() => false, () => true))
  await t.as(paul, 'select set_president($1, $2)', [GROUP, aliceId])
  t.check('président : transmet son titre', (await presidents()).join() === aliceId)
  await t.rejects('ancien président : ne peut plus le reprendre', paul, 'select set_president($1, $2)', [GROUP, paulId])
  await t.rejects('pas de président hors du groupe', boss, 'select set_president($1, gen_random_uuid())', [GROUP])
  // 049 : titre obligatoire, le président ne part pas avec
  await t.rejects('président : ne peut pas être retiré du groupe', boss, `select remove_player($1, 'départ')`, [aliceId])
  await t.rejects('admin principal : ne peut pas retirer le titre sans le transmettre', boss, 'select set_president($1, null)', [GROUP])
  t.check('titre toujours là', (await presidents()).join() === aliceId)
  await t.as(boss, 'select set_president($1, $2)', [GROUP, paulId])
  t.check('couronne : un seul président dans l’annuaire après transfert', (await t.as(paul,
    'select id from players_directory where group_id = $1 and is_president', [GROUP])).map((r) => r.id).join() === paulId)
  await t.as(boss, `select remove_player($1, 'départ')`, [aliceId])
  t.check('ancien président : retirable une fois le titre transmis', (await presidents()).join() === paulId)
  await t.rejects('président : ne peut pas supprimer son compte', paul, 'select anonymize_player($1)', [paulId])
  await t.rejects('président : pas d’effacement direct non plus', boss,
    'update players set deleted_at = now() where id = $1', [paulId])
  t.check('purge de nuit : épargne le président', await t.admin(
    `select private.gdpr_nightly()`).then(async () => (await presidents()).join() === paulId))

  // 048 : un administrateur ordinaire ne touche plus au titre (seuls le président et l’admin principal)
  await t.as(boss, 'select set_president($1, $2)', [GROUP, bossId])
  await t.admin('update players set is_admin = true where id = $1', [paulId])
  await t.rejects('admin ordinaire : ne peut pas se désigner président', paul, 'select set_president($1, $2)', [GROUP, paulId])
  await t.rejects('admin ordinaire : ne peut pas retirer le titre', paul, 'select set_president($1, null)', [GROUP])
  await t.rejects('admin ordinaire : ne peut pas transmettre le titre', paul, 'select set_president($1, $2)', [GROUP, memberId])
  t.check('admin ordinaire : titre inchangé', (await presidents()).join() === bossId)
  await t.admin('update players set is_admin = false where id = $1', [paulId])

  // 042 : « Enregistrer les réglages » envoie toutes ces colonnes d'un coup (GroupSettings)
  await t.as(boss, `update groups set name = name, short_name = 'CSC', max_matches_per_week = 2,
      extra_matches = $2, match_weekday = match_weekday, default_kickoff = default_kickoff,
      match_duration_min = match_duration_min, open_days_before = open_days_before,
      default_open_time = default_open_time, mvp_vote_enabled = mvp_vote_enabled,
      venue_name = venue_name, venue_address = venue_address, venue_lat = venue_lat, venue_lon = venue_lon,
      logo_url = logo_url, video_share_url = null where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 4, kickoff: '20:00', duration_min: 60, open_days_before: 3, open_time: '10:00', mvp_vote: true }])])
  const [g42] = await t.admin('select short_name, max_matches_per_week, extra_matches from groups where id = $1', [GROUP])
  t.check('admin : enregistre les réglages avec abréviation et match 2',
    g42.short_name === 'CSC' && g42.max_matches_per_week === 2 && g42.extra_matches.length === 1)
  await t.admin(`update groups set max_matches_per_week = 1, extra_matches = '[]' where id = $1`, [GROUP])

  // 044 : matchs 2 et 3 créés automatiquement chaque semaine s'ils sont réglés
  const [{ w5 }] = await t.admin(`select (date_trunc('week', now())::date + 2 + 35) as w5`)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, w5])
  const slotsOf = async (wk) => (await t.admin(
    'select id, slot, cancelled_at from matches where group_id = $1 and week_key = $2 order by slot', [GROUP, wk]))
  t.check('max 1 : seulement le match 1', (await slotsOf(w5)).map((m) => m.slot).join() === '1')
  await t.as(boss, `update groups set max_matches_per_week = 3, extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 5, kickoff: '20:00', duration_min: 60, open_days_before: 1, open_time: '12:00' }])])
  t.check('match 2 réglé : créé dans les semaines déjà préparées', (await slotsOf(w5)).map((m) => m.slot).join() === '1,2')
  t.check('match 3 pas réglé : pas créé', !(await slotsOf(w5)).some((m) => m.slot === 3))
  const [{ w6 }] = await t.admin(`select ($1::date + 7) as w6`, [w5])
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, w6])
  t.check('nouvelle semaine : matchs 1 et 2', (await slotsOf(w6)).map((m) => m.slot).join() === '1,2')
  await t.admin('select private.availability_tick()')
  t.check('tâche planifiée : pas de doublon', (await slotsOf(w5)).length === 2)
  await t.as(boss, `update groups set extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 5, kickoff: '20:00', duration_min: 60, open_days_before: 60, open_time: '12:00' }])])
  const [{ w7 }] = await t.admin(`select ($1::date + 14) as w7`, [w5])
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, w7])
  t.check('ouverture déjà passée : pas de match 2 créé (pas d’annonce immédiate)', (await slotsOf(w7)).length === 1)
  await t.as(boss, `update groups set extra_matches = $2 where id = $1`,
    [GROUP, JSON.stringify([{ weekday: 4, kickoff: '19:00', duration_min: 60, open_days_before: 1, open_time: '12:00' }])])
  const [{ thu }] = await t.admin(`select ((($1::date + 1) + time '19:00') at time zone 'Europe/Paris') as thu`, [w5])
  const [moved] = await t.admin('select scheduled_at from matches where group_id = $1 and week_key = $2 and slot = 2', [GROUP, w5])
  t.check('jour du match 2 changé : match vierge déplacé', new Date(moved.scheduled_at).getTime() === new Date(thu).getTime())
  const m2w6 = (await slotsOf(w6)).find((m) => m.slot === 2)
  await t.as(boss, 'update matches set cancelled_at = now() where id = $1', [m2w6.id])
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, w6])
  t.check('match 2 annulé : pas recréé', (await slotsOf(w6)).filter((m) => m.slot === 2).length === 1)
  await t.rejects('match 2 annulé : ne se rétablit pas', boss, 'update matches set cancelled_at = null where id = $1', [m2w6.id])
  const m1w6 = (await slotsOf(w6)).find((m) => m.slot === 1)
  await t.as(boss, 'update matches set cancelled_at = now() where id = $1', [m1w6.id])
  await t.as(boss, 'update matches set cancelled_at = null where id = $1', [m1w6.id])
  t.check('match 1 : se rétablit', (await slotsOf(w6)).find((m) => m.slot === 1).cancelled_at === null)
  await t.as(boss, `update groups set max_matches_per_week = 1 where id = $1`, [GROUP])
  t.check('maximum baissé : match 2 vierge retiré', (await slotsOf(w5)).map((m) => m.slot).join() === '1')
  t.check('maximum baissé : match 2 annulé gardé', (await slotsOf(w6)).some((m) => m.slot === 2))
  await t.admin('delete from matches where group_id = $1 and slot > 1', [GROUP])
  await t.admin(`update groups set extra_matches = '[]' where id = $1`, [GROUP])

  // 045 : chaque ouverture enregistrée renvoie la notification, 2 minutes minimum entre deux
  // (le fil ne garde que 5 notifications par groupe : on compte celles de la dernière minute)
  const [{ w9 }] = await t.admin(`select (date_trunc('week', now())::date + 2 + 63) as w9`)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, w9])
  const [{ id: openId }] = await t.admin('select id from matches where group_id = $1 and week_key = $2 and slot = 1', [GROUP, w9])
  const freshOpens = async () => (await t.admin(
    `select recipient_ids from notifications_feed where match_id = $1 and type = 'availability_opened'
       and created_at > now() - interval '1 minute'`, [openId]))
  const reannounceNow = async () => (await t.as(boss, 'select reannounce_availability($1) as r', [openId]))[0].r
  const backdateOpens = () => t.admin(`update notifications_feed set created_at = created_at - interval '3 minutes' where match_id = $1`, [openId])
  t.check('Automatique pas encore ouvert : rien à renvoyer', await reannounceNow() === 'scheduled')
  await t.rejects('membre : ne renvoie pas l’annonce', member, 'select reannounce_availability($1)', [openId])
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [openId])
  t.check('Ouvrir maintenant : une annonce', (await freshOpens()).length === 1)
  t.check('même enregistrement : pas de doublon', await reannounceNow() === 'sent' && (await freshOpens()).length === 1)
  // 047 : moins de 2 min après → en attente, envoyée par la tâche planifiée une fois les 2 min passées
  await t.admin(`update notifications_feed set created_at = created_at - interval '1 minute' where match_id = $1`, [openId])
  t.check('moins de 2 min : notification mise en attente', await reannounceNow() === 'queued')
  await t.admin('select private.availability_tick()')
  t.check('en attente : rien avant les 2 min', (await t.admin(
    `select 1 from notifications_feed where match_id = $1 and created_at > now() - interval '30 seconds'`, [openId])).length === 0)
  await t.admin(`update notifications_feed set created_at = created_at - interval '2 minutes' where match_id = $1`, [openId])
  await t.admin('update matches set availability_reannounce_at = now() - interval \'1 second\' where id = $1', [openId])
  await t.admin('select private.availability_tick()')
  const [queued] = await t.admin('select availability_reannounce_at from matches where id = $1', [openId])
  t.check('en attente : envoyée par la tâche planifiée', queued.availability_reannounce_at === null && (await t.admin(
    `select 1 from notifications_feed where match_id = $1 and created_at > now() - interval '30 seconds'`, [openId])).length === 1)
  await backdateOpens()
  const sentAll = await reannounceNow()
  const all = await freshOpens()
  t.check('après 2 min : annonce renvoyée à tout le groupe', sentAll === 'sent' && all.length === 1 && all[0].recipient_ids === null)
  await backdateOpens()
  await t.admin('insert into match_early_access (match_id, player_id) values ($1, $2)', [openId, paulId])
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [openId])
  await backdateOpens()
  const sentSel = await reannounceNow()
  const sel = await freshOpens()
  t.check('Sélection : renvoyée aux seuls joueurs cochés', sentSel === 'sent' && sel.length === 1 && sel[0].recipient_ids.join() === paulId)

  // 046 : match 2 retiré puis remis dans Réglages → ses matchs annulés reviennent actifs
  const [{ wa }] = await t.admin(`select (date_trunc('week', now())::date + 2 + 77) as wa`)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, wa])
  const slot2 = async () => (await t.admin(
    'select id, cancelled_at from matches where group_id = $1 and week_key = $2 and slot = 2', [GROUP, wa]))
  const extra2 = (days) => JSON.stringify([{ weekday: 5, kickoff: '20:00', duration_min: 60, open_days_before: days, open_time: '12:00' }])
  await t.as(boss, 'update groups set max_matches_per_week = 2, extra_matches = $2 where id = $1', [GROUP, extra2(1)])
  const [created2] = await slot2()
  await t.as(boss, 'update matches set cancelled_at = now() where id = $1', [created2.id])
  await t.as(boss, 'update groups set extra_matches = $2 where id = $1', [GROUP, extra2(1)])
  t.check('réglages réenregistrés : match 2 annulé reste annulé', (await slot2())[0].cancelled_at !== null)
  await t.as(boss, 'update groups set max_matches_per_week = 1 where id = $1', [GROUP])
  await t.as(boss, 'update groups set max_matches_per_week = 2 where id = $1', [GROUP])
  const back2 = await slot2()
  t.check('match 2 remis : de nouveau actif (un seul)', back2.length === 1 && back2[0].cancelled_at === null)
  // Ouverture déjà passée : recréé quand même quand l'admin remet le match 2
  await t.as(boss, 'update groups set max_matches_per_week = 1 where id = $1', [GROUP])
  await t.as(boss, 'update groups set max_matches_per_week = 2, extra_matches = $2 where id = $1', [GROUP, extra2(90)])
  const lateSlot = await slot2()
  t.check('match 2 remis : recréé même si l’ouverture est passée', lateSlot.length === 1 && lateSlot[0].cancelled_at === null)
  await t.admin('delete from matches where group_id = $1 and slot > 1', [GROUP])
  await t.admin(`update groups set max_matches_per_week = 1, extra_matches = '[]' where id = $1`, [GROUP])

  // 052 : suppression d'un groupe avec délai de 30 jours annulable
  const [{ gid: bye }] = await t.as(boss, `select create_group('Groupe Adieu') as gid`)
  const [{ invite_code: byeCode }] = await t.admin('select invite_code from groups where id = $1', [bye])
  t.check('éditeur : reconnu aussi dans un groupe qu’il a créé (admin ordinaire)', (await t.admin(
    'select is_protected_default from players where group_id = $1 and user_id = $2', [bye, boss]))[0].is_protected_default === false
    && (await t.as(boss, 'select is_app_editor() as e'))[0].e === true)
  await t.as(boss, 'select set_editor_contact_email($1)', ['five.cfsc@gmail.com'])
  t.check('éditeur : peut changer le contact depuis n’importe quel groupe', true)
  const joinBye = 'select join_group($1, $2, null, null, null, \'Milieu\', true, null) as gid'
  const duo = await signUp('deux-groupes@example.com')
  const [{ invite_code: mainCode }] = await t.admin('select invite_code from groups where id = $1', [GROUP])
  await t.as(duo, joinBye, [mainCode, 'Duo'])
  await t.as(duo, joinBye, [byeCode, 'Duo'])
  const tardy = await signUp('trop-tard@example.com')
  const solo = await signUp('seul-groupe-adieu@example.com')
  await t.as(solo, joinBye, [byeCode, 'Solo'])
  const [{ id: soloPid }] = await t.admin('select id from players where user_id = $1 and group_id = $2', [solo, bye])
  await t.admin(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${bye}/${soloPid}-1.jpg`])
  const [{ wb }] = await t.admin(`select (date_trunc('week', now())::date + 2 + 91) as wb`)

  await t.rejects('suppression : refusée à un membre', duo, `select request_group_deletion($1, 'Groupe Adieu')`, [bye])
  await t.rejects('suppression : nom mal tapé refusé', boss, `select request_group_deletion($1, 'Groupe')`, [bye])
  await t.rejects('suppression : refusée depuis un autre groupe', boss, `select request_group_deletion($1, 'Groupe Adieu')`, [GROUP])
  await t.as(boss, `select request_group_deletion($1, '  groupe adieu ')`, [bye])
  const [state] = await t.admin(
    `select deletion_scheduled_for > now() + interval '29 days' as later from groups where id = $1`, [bye])
  t.check('suppression : prévue dans 30 jours', state.later === true)
  t.check('suppression : membres prévenus', (await t.admin(
    `select 1 from notifications_feed where group_id = $1 and type = 'group_deletion'`, [bye])).length === 1)
  t.check('suppression : le membre voit la date prévue', (await t.as(duo,
    'select deletion_scheduled_for from groups where id = $1', [bye]))[0]?.deletion_scheduled_for != null)
  await t.rejects('groupe gelé : plus de match créé', boss, 'select ensure_week_matches($1, $2)', [bye, wb])
  await t.rejects('groupe gelé : plus de nouveau membre', tardy, joinBye, [byeCode, 'Tard'])
  await t.admin('select private.availability_tick()')
  t.check('groupe gelé : la tâche planifiée ne crée pas de match',
    (await t.admin('select 1 from matches where group_id = $1', [bye])).length === 0)
  t.check('groupe gelé : autres groupes intacts',
    (await t.as(boss, 'select ensure_week_matches($1, $2)', [GROUP, wb])) !== null)

  await t.rejects('annulation : refusée à un membre', duo, 'select cancel_group_deletion($1)', [bye])
  await t.as(boss, 'select cancel_group_deletion($1)', [bye])
  t.check('annulation : groupe de nouveau actif', (await t.admin(
    'select deletion_scheduled_for from groups where id = $1', [bye]))[0].deletion_scheduled_for === null)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [bye, wb])
  t.check('annulation : les matchs reviennent', (await t.admin('select 1 from matches where group_id = $1', [bye])).length > 0)

  const leaver = await signUp('part-avant@example.com')
  await t.as(leaver, joinBye, [byeCode, 'Pressé'])
  const [{ id: leaverPid }] = await t.admin('select id from players where user_id = $1', [leaver])
  await t.as(boss, `select request_group_deletion($1, 'Groupe Adieu')`, [bye])
  const [{ id: byeMatch }] = await t.admin('select id from matches where group_id = $1 limit 1', [bye])
  await t.rejects('groupe gelé : l’admin ne modifie plus les matchs', boss,
    'update matches set cancelled_at = now() where id = $1', [byeMatch])
  await t.as(leaver, 'select anonymize_player($1)', [leaverPid])
  t.check('groupe gelé : un membre peut encore supprimer son compte',
    (await t.admin('select 1 from auth.users where id = $1', [leaver])).length === 0)
  await t.admin(`select private.gdpr_nightly()`)
  t.check('avant 30 jours : rien n’est effacé', (await t.admin('select 1 from groups where id = $1', [bye])).length === 1)
  await t.admin(`update groups set deletion_scheduled_for = now() - interval '1 minute' where id = $1`, [bye])
  const [{ r: nightly }] = await t.admin('select private.gdpr_nightly() as r')
  t.check('après 30 jours : groupe effacé', nightly.groups === 1
    && (await t.admin('select 1 from groups where id = $1', [bye])).length === 0
    && (await t.admin('select 1 from players where group_id = $1', [bye])).length === 0
    && (await t.admin('select 1 from matches where group_id = $1', [bye])).length === 0)
  t.check('après 30 jours : photos effacées', (await t.admin(
    `select 1 from storage.objects where name like $1`, [`${bye}/%`])).length === 0)
  t.check('après 30 jours : compte sans autre groupe supprimé',
    (await t.admin('select 1 from auth.users where id = $1', [solo])).length === 0)
  t.check('après 30 jours : compte d’un membre d’un autre groupe gardé',
    (await t.admin('select 1 from auth.users where id = $1', [duo])).length === 1
    && Boolean(await playerOf(duo)))
  t.check('après 30 jours : contact de l’éditeur inchangé (054)', (await contact()) === 'five.cfsc@gmail.com')

  // 055 : quitter un groupe (même effacement que le droit à l'oubli, admins prévenus)
  const [{ gid: dep }] = await t.as(boss, `select create_group('Groupe Départ') as gid`)
  const [{ invite_code: depCode }] = await t.admin('select invite_code from groups where id = $1', [dep])
  const pidIn = async (uid, gid) => (await t.admin(
    'select id from players where user_id = $1 and group_id = $2', [uid, gid]))[0]?.id
  const pres2 = await signUp('president-depart@example.com')
  const duo2 = await signUp('deux-groupes-depart@example.com')
  const solo2 = await signUp('seul-groupe-depart@example.com')
  const late2 = await signUp('dernier-depart@example.com')
  await t.as(pres2, joinBye, [depCode, 'Prez'])
  await t.as(duo2, joinBye, [mainCode, 'Duodeux'])
  await t.as(duo2, joinBye, [depCode, 'Duodeux'])
  await t.as(solo2, joinBye, [depCode, 'Solo'])
  await t.as(late2, joinBye, [depCode, 'Tardif'])
  const bossDep = await pidIn(boss, dep)
  const pres2Pid = await pidIn(pres2, dep)
  const duo2Pid = await pidIn(duo2, dep)
  const solo2Pid = await pidIn(solo2, dep)
  await t.as(boss, 'select set_president($1, $2)', [dep, pres2Pid])
  await t.as(boss, 'update players set is_admin = true where id = $1', [duo2Pid])

  await t.rejects('quitter : refusé à l’administrateur principal', boss, 'select leave_group($1)', [GROUP])
  await t.rejects('quitter : refusé au président (titre à transmettre)', pres2, 'select leave_group($1)', [dep])
  await t.rejects('quitter : refusé hors du groupe', stranger, 'select leave_group($1)', [dep])

  const [{ wd }] = await t.admin(`select (date_trunc('week', now())::date + 2 + 119) as wd`)
  await t.as(boss, 'select ensure_week_matches($1, $2)', [dep, wd])
  const [{ id: depMatch }] = await t.admin('select id from matches where group_id = $1 order by scheduled_at limit 1', [dep])
  await t.admin(`insert into availabilities (match_id, player_id, status) values ($1, $2, 'available')`, [depMatch, solo2Pid])
  const [{ id: depSel }] = await t.admin(
    'insert into weekly_selections (match_id, locked_at) values ($1, now()) returning id', [depMatch])
  await t.admin(`insert into selection_entries (selection_id, slot_type, rank, player_id)
    values ($1, 'starter', 1, $2), ($1, 'substitute', 1, $3)`, [depSel, solo2Pid, duo2Pid])
  // Match passé : dispo et vote « homme du match » du partant, gardés (056)
  const [{ id: pastMatch }] = await t.admin(`insert into matches (group_id, week_key, scheduled_at)
    values ($1, date_trunc('week', now())::date - 26, date_trunc('week', now()) - interval '26 days' + interval '19 hours')
    returning id`, [dep])
  await t.admin(`insert into availabilities (match_id, player_id, status) values ($1, $2, 'available')`, [pastMatch, solo2Pid])
  await t.admin('insert into mvp_votes (match_id, voter_player_id, voted_player_id) values ($1, $2, $3)',
    [pastMatch, solo2Pid, duo2Pid])

  await t.as(solo2, 'select leave_group($1)', [dep])
  const [leaverRow] = await t.admin('select first_name, deleted_at, user_id from players where id = $1', [solo2Pid])
  t.check('quitter : prénom gardé pour les matchs passés, contacts effacés',
    leaverRow.first_name === 'Solo' && leaverRow.deleted_at !== null && leaverRow.user_id === null)
  t.check('quitter : dispo à venir effacée, dispo passée gardée', (await t.admin(
    'select match_id from availabilities where player_id = $1', [solo2Pid])).map((r) => r.match_id).join() === pastMatch)
  t.check('quitter : vote « homme du match » passé gardé', (await t.admin(
    'select 1 from mvp_votes where voter_player_id = $1', [solo2Pid])).length === 1)
  t.check('quitter : le groupe voit encore le prénom de l’ancien joueur', (await t.as(late2,
    'select first_name from former_players where id = $1', [solo2Pid]))[0]?.first_name === 'Solo')
  t.check('anciens joueurs : invisibles hors du groupe', (await t.as(stranger,
    'select 1 from former_players where id = $1', [solo2Pid])).length === 0)
  const depEntries = await t.admin('select player_id, slot_type, rank from selection_entries where selection_id = $1', [depSel])
  t.check('quitter : retiré des 10 même verrouillés, remplaçant promu', depEntries.length === 1
    && depEntries[0].player_id === duo2Pid && depEntries[0].slot_type === 'starter' && depEntries[0].rank === 1)
  t.check('quitter son seul groupe : compte de connexion supprimé',
    (await t.admin('select 1 from auth.users where id = $1', [solo2])).length === 0)
  const [left] = await t.admin(
    `select payload, recipient_ids from notifications_feed where group_id = $1 and type = 'member_left'`, [dep])
  t.check('quitter : les admins sont prévenus (et eux seuls)', left?.payload.name === 'Solo'
    && left.recipient_ids.length === 2 && left.recipient_ids.includes(bossDep) && left.recipient_ids.includes(duo2Pid))
  t.check('quitter : un simple membre ne voit pas la notification', (await t.as(late2,
    `select 1 from notifications_feed where type = 'member_left'`)).length === 0)
  t.check('quitter : un admin voit la notification', (await t.as(boss,
    `select 1 from notifications_feed where group_id = $1 and type = 'member_left'`, [dep])).length === 1)

  await t.as(duo2, 'select leave_group($1)', [dep])
  t.check('quitter un groupe sur deux : compte gardé, autre groupe intact',
    (await t.admin('select 1 from auth.users where id = $1', [duo2])).length === 1
    && Boolean(await pidIn(duo2, GROUP)) && !(await pidIn(duo2, dep)))
  await t.rejects('quitter : refusé au dernier administrateur', boss, 'select leave_group($1)', [dep])
  await t.rejects('retrait : un admin ne se retire pas lui-même (il quitte le groupe)', boss,
    `select remove_player($1, 'départ')`, [bossDep])

  await t.as(pres2, `select request_group_deletion($1, 'Groupe Départ')`, [dep])
  await t.as(late2, 'select leave_group($1)', [dep])
  t.check('quitter : possible pendant le gel d’une suppression de groupe', !(await pidIn(late2, dep))
    && (await t.admin('select 1 from auth.users where id = $1', [late2])).length === 0)
  // 057 : les admins sont prévenus quand quelqu'un rejoint le groupe
  const [{ gid: arr }] = await t.as(boss, `select create_group('Groupe Arrivées') as gid`)
  const [{ invite_code: arrCode }] = await t.admin('select invite_code from groups where id = $1', [arr])
  const joinedIn = async (gid) => t.admin(
    `select payload, recipient_ids from notifications_feed where group_id = $1 and type = 'member_joined'
     order by created_at, id`, [gid])
  t.check('arrivée : la création du groupe ne prévient personne', (await joinedIn(arr)).length === 0)
  const bossArr = await pidIn(boss, arr)
  const arrival = await signUp('premier-arrivant@example.com')
  await t.as(arrival, 'select join_group($1, $2, $3, null, null, \'Milieu\', true, null)', [arrCode, 'Paul', 'Martin'])
  const firstPid = await pidIn(arrival, arr)
  let feed = await joinedIn(arr)
  t.check('arrivée par le lien : l’admin est prévenu avec le nom', feed.length === 1
    && feed[0].payload.name === 'Paul Martin' && feed[0].recipient_ids.join() === bossArr)
  t.check('arrivée : un simple membre ne voit pas la notification', (await t.as(arrival,
    `select 1 from notifications_feed where type = 'member_joined'`)).length === 0)
  t.check('arrivée : l’admin voit la notification', (await t.as(boss,
    `select 1 from notifications_feed where group_id = $1 and type = 'member_joined'`, [arr])).length === 1)

  await t.as(boss, 'update players set is_admin = true where id = $1', [firstPid])
  await t.as(boss, 'select bulk_create_players($1, $2)', [arr, ['Fiche']])
  t.check('arrivée : une fiche créée sans compte ne prévient personne', (await joinedIn(arr)).length === 1)
  const [{ id: fichePid }] = await t.admin(`select id from players where group_id = $1 and first_name = 'Fiche'`, [arr])
  const claimer = await signUp('reprend-sa-fiche@example.com')
  await t.as(claimer, 'select join_group($1, $2, null, null, null, \'Milieu\', true, $3)', [arrCode, 'Fiche', fichePid])
  feed = await joinedIn(arr)
  const lastJoin = feed[feed.length - 1]
  t.check('arrivée en reprenant une fiche : tous les admins prévenus, pas l’arrivant', feed.length === 2
    && lastJoin.payload.name === 'Fiche' && lastJoin.recipient_ids.length === 2
    && lastJoin.recipient_ids.includes(bossArr) && lastJoin.recipient_ids.includes(firstPid))
  await t.as(claimer, 'select join_group($1, $2, null, null, null, \'Milieu\', true, null)', [arrCode, 'Fiche'])
  t.check('arrivée : rouvrir un groupe dont on fait partie ne prévient pas', (await joinedIn(arr)).length === 2)

  await t.as(boss, `select request_group_deletion($1, 'Groupe Arrivées')`, [arr])
  await t.admin(`insert into players (group_id, first_name) values ($1, 'Gelé')`, [arr])
  const frozenUser = await signUp('arrive-pendant-gel@example.com')
  await t.admin(`update players set user_id = $1 where group_id = $2 and first_name = 'Gelé'`, [frozenUser, arr])
  t.check('arrivée : groupe gelé par une suppression, pas de notification', (await joinedIn(arr)).length === 2)

  // 058 : profil commun à tous les groupes d'un même compte
  const [{ gid: pr1 }] = await t.as(boss, `select create_group('Groupe Profil Un') as gid`)
  const [{ gid: pr2 }] = await t.as(boss, `select create_group('Groupe Profil Deux') as gid`)
  const codeOf = async (gid) => (await t.admin('select invite_code from groups where id = $1', [gid]))[0].invite_code
  const prof = await signUp('profil-commun@example.com')
  await t.as(prof, 'select join_group($1, $2, $3, $4, null, \'Milieu\', true, null)', [await codeOf(pr1), 'Zinedine', 'Zidane', 'Zizou'])
  await t.as(prof, 'select join_group($1, $2, $3, null, null, \'Gardien\', true, null)', [await codeOf(pr2), 'Autre', 'Nom'])
  const profPid1 = await pidIn(prof, pr1)
  const profPid2 = await pidIn(prof, pr2)
  const fiche = async (pid) => (await t.admin('select * from players where id = $1', [pid]))[0]
  let f2 = await fiche(profPid2)
  t.check('profil commun : un nouveau groupe reprend le profil existant', f2.first_name === 'Zinedine'
    && f2.last_name === 'Zidane' && f2.nickname === 'Zizou' && f2.position === 'Milieu')

  await t.as(prof, 'select update_my_profile($1, $2)', [profPid1, JSON.stringify({
    nickname: 'ZZ', phone: '0600000000', home_address: '1 rue du Stade', home_lat: 43.3, home_lon: 5.4,
    is_injured: true, share_contact_with_group: true, position: 'Attaquant',
  })])
  f2 = await fiche(profPid2)
  t.check('profil commun : une modification s’applique à toutes mes fiches', f2.nickname === 'ZZ'
    && f2.phone === '0600000000' && f2.home_address === '1 rue du Stade' && f2.home_lat === 43.3
    && f2.is_injured && f2.injured_since !== null && f2.share_contact_with_group && f2.position === 'Attaquant')
  await t.as(prof, 'select update_my_profile($1, $2)', [profPid2, JSON.stringify({ nickname: null, is_injured: false })])
  const f1 = await fiche(profPid1)
  t.check('profil commun : effacer un champ s’applique aussi partout', f1.nickname === null && !f1.is_injured
    && f1.injured_since === null && f1.phone === '0600000000')

  await t.rejects('profil commun : un champ propre au groupe est refusé (admin)', prof,
    'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ is_admin: true })])
  await t.rejects('profil commun : les notifications ne passent pas par le profil', prof,
    'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ notification_prefs: {} })])
  await t.rejects('profil commun : impossible de modifier la fiche d’un autre', member,
    'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ nickname: 'Pirate' })])

  await t.as(prof, `update players set notification_prefs = notification_prefs || '{"selection_published":{"push":false,"email":false}}' where id = $1`, [profPid1])
  t.check('profil commun : les préférences de notification restent propres au groupe',
    (await fiche(profPid1)).notification_prefs.selection_published.push === false
    && (await fiche(profPid2)).notification_prefs.selection_published?.push !== false)
  // 059 : une modification par un admin s'applique aussi partout
  const adm1 = await signUp('admin-un-seul-groupe@example.com')
  await t.as(adm1, 'select join_group($1, $2, $3, null, null, \'Milieu\', true, null)', [await codeOf(pr1), 'Admin', 'Local'])
  await t.as(boss, 'update players set is_admin = true where id = $1', [await pidIn(adm1, pr1)])
  await t.as(adm1, 'select update_profile($1, $2)', [profPid1, JSON.stringify({
    nickname: 'Donné par l’admin', position: 'Défenseur', is_long_absent: true })])
  f2 = await fiche(profPid2)
  t.check('profil commun : une modification par un admin s’applique à tous les groupes du membre',
    f2.nickname === 'Donné par l’admin' && f2.position === 'Défenseur' && f2.is_long_absent)
  // 060 : le membre est prévenu, avec les champs modifiés
  const profEdits = async () => t.admin(`select payload, recipient_ids, group_id from notifications_feed
    where type = 'profile_edited' and $1 = any(recipient_ids) order by created_at, id`, [profPid1])
  let edits = await profEdits()
  t.check('fiche modifiée par un admin : le membre est prévenu avec les champs et le nom de l’admin',
    edits.length === 1 && edits[0].group_id === pr1 && edits[0].recipient_ids.join() === profPid1
    && edits[0].payload.admin === 'Admin Local'
    && edits[0].payload.fields.join() === 'surnom,poste,absence longue durée')
  t.check('fiche modifiée par un admin : le membre voit la notification', (await t.as(prof,
    `select 1 from notifications_feed where type = 'profile_edited'`)).length === 1)
  t.check('fiche modifiée par un admin : l’admin ne la voit pas', (await t.as(adm1,
    `select 1 from notifications_feed where type = 'profile_edited'`)).length === 0)
  await t.as(adm1, 'select update_profile($1, $2)', [profPid1, JSON.stringify({
    nickname: 'Donné par l’admin', position: 'Défenseur', first_name: 'Zinedine' })])
  t.check('fiche enregistrée sans changement : pas de notification', (await profEdits()).length === 1)
  await t.as(prof, 'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ nickname: 'Moi-même' })])
  t.check('modification par le membre lui-même : pas de notification', (await profEdits()).length === 1)
  await t.rejects('profil commun : un admin ne modifie pas le téléphone d’un membre', adm1,
    'select update_profile($1, $2)', [profPid1, JSON.stringify({ phone: '0700000000' })])
  await t.rejects('profil commun : un admin ne modifie pas les consentements d’un membre', adm1,
    'select update_profile($1, $2)', [profPid1, JSON.stringify({ share_contact_with_group: true })])
  await t.rejects('profil commun : un admin ne déclare pas de blessure', adm1,
    'select update_profile($1, $2)', [profPid1, JSON.stringify({ is_injured: true })])
  await t.rejects('profil commun : un admin passe par une fiche de son propre groupe', adm1,
    'select update_profile($1, $2)', [profPid2, JSON.stringify({ nickname: 'Hors groupe' })])
  await t.as(prof, 'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ is_injured: true, is_long_absent: false })])
  await t.as(adm1, 'select update_profile($1, $2)', [profPid1, JSON.stringify({ is_injured: false, nickname: null })])
  f2 = await fiche(profPid2)
  t.check('profil commun : un admin peut retirer une blessure, partout', !f2.is_injured && f2.nickname === null)
  await t.as(boss, 'select bulk_create_players($1, $2)', [pr1, ['Sans Compte']])
  const [{ id: noAccount }] = await t.admin(`select id from players where group_id = $1 and first_name = 'Sans Compte'`, [pr1])
  await t.as(adm1, 'select update_profile($1, $2)', [noAccount, JSON.stringify({ nickname: 'Solo' })])
  t.check('profil commun : fiche sans compte, seule cette fiche change',
    (await t.admin(`select count(*)::int as n from players where nickname = 'Solo'`))[0].n === 1)

  // Rattrapage : on recrée des fiches divergentes puis on rejoue la partie 3 de la migration
  await t.admin(`update players set nickname = null, phone = null, birth_date = '1990-01-02',
    share_contact_with_group = true, allow_external_geocoding = true where id = $1`, [profPid1])
  await t.admin(`update players set nickname = 'Récent', phone = '0611111111', birth_date = null,
    share_contact_with_group = false, allow_external_geocoding = true where id = $1`, [profPid2])
  const migration = readFileSync(new URL('../supabase/migrations/058_profil_commun.sql', import.meta.url), 'utf8')
  await t.db.exec(migration.slice(migration.indexOf('-- 3. Rattrapage')))
  const [a1, a2] = [await fiche(profPid1), await fiche(profPid2)]
  t.check('rattrapage : les fiches d’un même compte sont alignées', a1.nickname === 'Récent' && a2.nickname === 'Récent'
    && a1.phone === '0611111111' && a2.phone === '0611111111')
  t.check('rattrapage : une info remplie dans un seul groupe n’est pas perdue',
    String(a1.birth_date).length > 0 && a1.birth_date !== null && a2.birth_date !== null)
  t.check('rattrapage : un consentement n’est gardé que s’il était donné partout',
    !a1.share_contact_with_group && !a2.share_contact_with_group && a1.allow_external_geocoding && a2.allow_external_geocoding)

  await t.as(boss, `select request_group_deletion($1, 'Groupe Profil Deux')`, [pr2])
  await t.as(prof, 'select update_my_profile($1, $2)', [profPid1, JSON.stringify({ nickname: 'Après gel' })])
  t.check('profil commun : un groupe en cours de suppression n’est plus modifié',
    (await fiche(profPid1)).nickname === 'Après gel' && (await fiche(profPid2)).nickname === 'Récent')

  // 058 : supprimer mon compte efface toutes mes fiches (tous mes groupes)
  const [{ gid: del1 }] = await t.as(boss, `select create_group('Groupe Efface Un') as gid`)
  const [{ gid: del2 }] = await t.as(boss, `select create_group('Groupe Efface Deux') as gid`)
  const wiper = await signUp('efface-partout@example.com')
  await t.as(wiper, 'select join_group($1, $2, $3, null, null, \'Milieu\', true, null)', [await codeOf(del1), 'Efface', 'Partout'])
  await t.as(wiper, 'select join_group($1, $2, $3, null, null, \'Milieu\', true, null)', [await codeOf(del2), 'Efface', 'Partout'])
  t.check('effacement : un simple membre peut supprimer son compte',
    (await t.as(wiper, 'select account_deletion_blocker() as b'))[0].b === null)
  await t.as(boss, 'update players set is_admin = true where id = $1', [await pidIn(wiper, del2)])
  const [{ b: notLast }] = await t.as(wiper, 'select account_deletion_blocker() as b')
  t.check('effacement : admin parmi d’autres admins, pas de blocage', notLast === null)
  t.check('effacement : l’administrateur principal est bloqué',
    /administrateur principal/.test((await t.as(boss, 'select account_deletion_blocker() as b'))[0].b ?? ''))
  const chief = await signUp('president-efface@example.com')
  await t.as(chief, 'select join_group($1, $2, $3, null, null, \'Milieu\', true, null)', [await codeOf(del1), 'Chef', 'Efface'])
  await t.as(chief, `select create_group('Groupe Présidé')`)
  t.check('effacement : le président d’un groupe est bloqué, avec le nom du groupe',
    /président du groupe « Groupe Présidé »/.test((await t.as(chief, 'select account_deletion_blocker() as b'))[0].b ?? ''))
  await t.rejects('effacement : refusé tant qu’un blocage existe', boss, 'select delete_my_account()')
  await t.as(wiper, 'select delete_my_account()')
  t.check('effacement : toutes les fiches sont anonymisées et le compte supprimé',
    !(await pidIn(wiper, del1)) && !(await pidIn(wiper, del2))
    && (await t.admin('select 1 from auth.users where id = $1', [wiper])).length === 0
    && (await t.admin(`select 1 from players where group_id in ($1, $2) and first_name = 'Joueur anonymisé'`, [del1, del2])).length === 2)

  // 066 : reprise d'une fiche pré-créée, on garde ce que l'admin avait rempli
  const [{ gid: rp1 }] = await t.as(boss, `select create_group('Groupe Reprise Un') as gid`)
  const [{ gid: rp2 }] = await t.as(boss, `select create_group('Groupe Reprise Deux') as gid`)
  const preset = async (gid, first) => (await t.admin(
    `insert into players (group_id, first_name, last_name, nickname, birth_date, position)
     values ($1, $2, 'Préparé', 'Surnom admin', '1990-05-04', 'Gardien') returning id`, [gid, first]))[0].id
  await preset(rp1, 'Neuf')
  const [listed] = await t.as(prof, 'select * from list_claimable_players($1) where first_name = $2',
    [await codeOf(rp1), 'Neuf'])
  t.check('066 : la liste dit ce que l’admin a déjà rempli, sans le dévoiler', listed.has_last_name
    && listed.has_birth_date && listed.position === 'Gardien' && listed.nickname === 'Surnom admin'
    && !('last_name' in listed) && !('birth_date' in listed))
  const claimant = await signUp('reprise-neuve@example.com')
  await t.as(claimant, 'select join_group($1, $2, null, null, null, \'Milieu\', true, $3)', [await codeOf(rp1), 'Neuf', listed.id])
  let kept = await fiche(listed.id)
  t.check('066 : compte neuf, la fiche reprise garde nom, surnom, naissance et poste', kept.user_id === claimant
    && kept.first_name === 'Neuf' && kept.last_name === 'Préparé' && kept.nickname === 'Surnom admin'
    && String(kept.birth_date).length > 0 && kept.position === 'Gardien')

  const veteran = await signUp('reprise-ancien@example.com')
  await t.as(veteran, 'select join_group($1, $2, $3, null, null, \'Attaquant\', true, null)', [await codeOf(rp2), 'Ancien', 'Profil'])
  const vetPid2 = await pidIn(veteran, rp2)
  const vetFiche = await preset(rp1, 'Ancien bis')
  await t.as(veteran, 'select join_group($1, $2, null, null, null, \'Milieu\', true, $3)', [await codeOf(rp1), 'Ancien bis', vetFiche])
  kept = await fiche(vetFiche)
  t.check('066 : compte déjà renseigné, son profil l’emporte sur les champs remplis', kept.first_name === 'Ancien'
    && kept.last_name === 'Profil' && kept.position === 'Attaquant')
  t.check('066 : un champ vide du profil n’efface pas la fiche reprise', kept.nickname === 'Surnom admin'
    && kept.birth_date !== null)
  const vetOther = await fiche(vetPid2)
  t.check('066 : ce que la fiche apporte complète le profil dans les autres groupes',
    vetOther.nickname === 'Surnom admin' && vetOther.birth_date !== null && vetOther.last_name === 'Profil')

  // 064 : registre des migrations, lisible par un membre connecté seulement
  const [{ v }] = await t.as(boss, 'select schema_version() as v')
  t.check('064 : registre des migrations à jour', v >= 64)
  for (const fn of ['schema_version()', 'invert_final_composition(uuid)', 'suggest_past_compositions(uuid, boolean)', 'set_editor_contact_email(text)']) {
    const [{ ok }] = await t.admin(`select has_function_privilege('anon', 'public.${fn}', 'execute') as ok`)
    t.check(`064 : ${fn.split('(')[0]} non appelable sans connexion`, !ok)
  }
  // 067 : blessés et absents longue durée relevés au coup d'envoi, lisibles par les admins seulement
  const [{ id: injured067 }] = await t.admin(`insert into players (group_id, first_name, is_injured, injured_since)
    values ($1, 'Blessé067', true, current_date - 30) returning id`, [GROUP])
  const [{ id: absent067 }] = await t.admin(`insert into players (group_id, first_name, is_long_absent, long_absent_since)
    values ($1, 'Absent067', true, current_date - 30) returning id`, [GROUP])
  const [{ id: match067 }] = await t.admin(`insert into matches (group_id, week_key, scheduled_at)
    values ($1, '2026-11-25', '2026-11-25 18:30+00') returning id`, [GROUP])
  await t.admin('select private.record_match_absences()')
  const rows067 = await t.admin('select player_id, reason from match_absences where match_id = $1', [match067])
  t.check('067 : absences relevées au coup d’envoi', rows067.length === 2
    && rows067.find((r) => r.player_id === injured067)?.reason === 'injured'
    && rows067.find((r) => r.player_id === absent067)?.reason === 'long_absent')
  await t.admin('update players set is_long_absent = false where id = $1', [absent067])
  await t.admin('select private.record_match_absences()')
  t.check('067 : relevé figé, la fin d’absence ne l’efface pas',
    (await t.admin('select 1 from match_absences where match_id = $1', [match067])).length === 2)
  t.check('067 : un admin lit les absences du groupe',
    (await t.as(boss, 'select 1 from match_absences where match_id = $1', [match067])).length === 2)
  t.check('067 : un membre ne les voit pas',
    (await t.as(member, 'select 1 from match_absences where match_id = $1', [match067])).length === 0)
  await t.rejects('067 : un admin ne peut pas en écrire', boss,
    `insert into match_absences values ($1, $2, 'injured')`, [match067, bossId])
  await t.admin('update players set deleted_at = now() where id = $1', [injured067])
  t.check('067 : départ du joueur, son historique de blessures est effacé',
    (await t.admin('select 1 from match_absences where player_id = $1', [injured067])).length === 0)
}
