// Scénarios de bout en bout sur la base : accès, droits, règles métier.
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
  await t.as(boss, `update matches set availability_mode = 'players' where id = $1`, [match.id])
  await t.as(boss, `update matches set availability_mode = 'all' where id = $1`, [match.id])
  t.check('réouverture : nouvelle annonce', (await t.admin(`select * from notifications_feed where type = 'availability_opened'`)).length === 2)
  await t.as(member, setAvailable, [match.id, memberId])
  await t.rejects('membre : pas la dispo d’un autre', member, setAvailable, [match.id, chrisId])
  await t.as(boss, setAvailable, [match.id, chrisId])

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

  const teams = [ids.slice(0, 5), ids.slice(5, 10)].map((x) => JSON.stringify(x))
  const propose = 'select propose_composition($1, $2, $3) as r'
  const [first] = await t.as(member, propose, [match.id, ...teams])
  const [second] = await t.as(boss, propose, [match.id, ...teams])
  t.check('anti-doublon : même compo = vote', second.r.duplicate && second.r.id === first.r.id)
  t.check('2 votes', (await t.admin('select * from composition_votes')).length === 2)
  await t.as(boss, 'select set_final_composition($1)', [first.r.id])
  await t.rejects('archivage avant le match refusé', boss, 'select archive_composition($1)', [first.r.id])

  const starter = ids[0]
  await t.admin('update players set is_injured = true where id = $1', [starter])
  const after = await t.admin(`select player_id, slot_type, rank from selection_entries`)
  t.check('blessé retiré, 1er remplaçant promu',
    !after.some((e) => e.player_id === starter) &&
    after.find((e) => e.player_id === ids[10]).slot_type === 'starter' &&
    after.find((e) => e.player_id === ids[11]).rank === 1)

  await t.admin('alter table matches disable trigger matches_guard')
  await t.admin(`update matches set scheduled_at = now() - interval '3 hours' where id = $1`, [match.id])
  await t.admin('alter table matches enable trigger matches_guard')
  await t.rejects('match passé : date verrouillée', boss,
    `update matches set scheduled_at = now() + interval '1 hour' where id = $1`, [match.id])
  await t.rejects('match passé : dispos verrouillées', boss, setAvailable, [match.id, bossId])
  await t.as(boss, 'select archive_composition($1, 5::smallint, 3::smallint)', [first.r.id])
  t.check('historique archivé', (await t.as(member, 'select * from composition_history')).length === 1)
  const types = [...new Set((await t.as(member, 'select type from notifications_feed')).map((r) => r.type))].sort()
  t.check('notifications créées', types.join() ===
    'availability_opened,match_rescheduled,selection_published,composition_final'.split(',').sort().join())

  const [exported] = await t.as(member, 'select export_my_data() as d')
  t.check('export JSON', exported.d.profiles.length === 1)
  await t.as(member, "update players set last_name = 'Girard' where id = $1", [memberId])
  await t.as(member, 'select anonymize_player($1)', [memberId])
  t.check('nom de famille effacé à l’anonymisation',
    (await t.admin('select last_name from players where id = $1', [memberId]))[0].last_name === null)
  const [history] = await t.admin('select * from composition_history')
  t.check('anonymisation des archives', JSON.stringify(history).includes('Joueur anonymisé') &&
    !JSON.stringify(history).includes('Maxime 2'))
  t.check('compte de connexion supprimé', (await t.admin('select 1 from auth.users where id = $1', [member])).length === 0)
  t.check('journal d’audit alimenté', (await t.as(boss, 'select * from gdpr_audit_logs')).length > 0)
  await t.rejects('anonyme : aucune RPC', '', 'select export_my_data()')
}
