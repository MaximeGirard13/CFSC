import { ArrowLeftRight, Bot, History, Star, ThumbsUp, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, Card, Avatar } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Jersey } from '@/components/ui/Jersey'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { playersChanged, type PastLineup } from '@/domain/lineup'
import type { SlotKey } from '@/domain/selection'
import { compositionMessage, finalCompositionCaption } from '@/domain/whatsapp'
import { formatLongDate, formatShortDateWithYear, formatTime } from '@/domain/weeks'
import type { Composition, useCompositions } from '@/hooks/useCompositions'
import type { MatchRow } from '@/types/database.types'
import { ArchiveForm } from './ArchiveForm'
import type { CompositionImageData } from './compositionImage'
import { WhatsAppShare } from './WhatsAppShare'

/** Score du match passé, vu avec les maillots de cette compo (turquoises d'abord) */
function pastScore(past: PastLineup, turquoise: SlotKey[]) {
  const { turquoise: t, noire: n } = past.score
  if (t === null || n === null) return null
  const same = turquoise.every((key) => past.teams.turquoise.includes(key))
  return same ? `${t}-${n}` : `${n}-${t}`
}

export function CompositionCard({ match, composition: c, playedBefore, virtual, starters, api, locked, open = true, played, archived = false }: {
  match: MatchRow; composition: Composition; starters: SlotKey[]
  api: ReturnType<typeof useCompositions>; locked: boolean; played: boolean
  /** Match déjà dans l'Historique : plus d'archivage, sauf si un admin l'en retire (migration 068) */
  archived?: boolean
  /** Les 10 verrouillés : votes et compo définitive possibles (migration 065) */
  open?: boolean
  /** Dernier match joué avec cette répartition (mêmes 10, maillots inversés compris) */
  playedBefore?: PastLineup
  /** Compo archivée pas encore enregistrée pour ce match : voter pour elle la propose */
  virtual?: boolean
}) {
  const { me, group, roster, timezone, week } = useApp()
  const { busy, run } = useAction()
  const [archiving, setArchiving] = useState(false)
  const [confirm, confirmDialog] = useConfirm()
  const turquoise = c.team_turquoise.map(roster.nameOf)
  const noire = c.team_noire.map(roster.nameOf)
  const hasFinal = api.compositions.some((x) => x.is_final)
  const voted = c.voterIds.includes(me.id)
  const changed = playersChanged({ turquoise: c.team_turquoise, noire: c.team_noire }, starters)
  // Compo définitive : l'image part avec « Voici la compo définitive pour le mercredi 9 décembre »
  const caption = c.is_final ? finalCompositionCaption(match.scheduled_at, timezone) : undefined
  const message = [
    ...(caption ? [caption, ''] : []),
    compositionMessage(
      { kickoff: match.scheduled_at, timezone, venue: group.venue_name, address: group.venue_address },
      c.title, turquoise, noire,
    ),
  ].join('\n')
  const date = formatLongDate(match.scheduled_at, timezone)
  const image: CompositionImageData = {
    groupName: group.name,
    // Compo définitive : titre fixe « Composition définitive » au lieu du nom de la proposition
    title: c.is_final ? 'Composition définitive' : c.title,
    when: `${date.charAt(0).toUpperCase()}${date.slice(1)} à ${formatTime(match.scheduled_at, timezone)}`,
    where: [group.venue_name, group.venue_address].filter(Boolean).join(', '),
    teams: [
      { tone: 'turquoise', label: 'Turquoises', players: turquoise },
      { tone: 'noire', label: 'Noirs', players: noire },
    ],
  }

  const votes = c.voterIds.length
  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer la compo ?',
      message: (
        <>
          <p>La compo <strong className="text-slate-100">« {c.title} »</strong> sera supprimée pour tout le groupe.</p>
          <p className="mt-1">
            {votes === 0 ? 'Personne n’a encore voté pour elle.'
              : `${votes} vote${votes > 1 ? 's' : ''} ser${votes > 1 ? 'ont' : 'a'} perdu${votes > 1 ? 's' : ''}.`}
            {c.is_final && ' C’est la compo définitive : les votes seront rouverts.'}
            {c.is_system && ' Un bouton « Réafficher » permettra de la remettre (sans ses votes).'}
          </p>
        </>
      ),
      warning: 'C’est irréversible.',
      confirmLabel: 'Supprimer',
    })
    if (ok) void run(() => api.remove(c.id), 'Compo supprimée')
  }

  return (
    <Card title={c.title}
      // Compo définitive : bordure et halo dorés, léger fond doré en haut de la carte
      className={c.is_final
        ? 'border-amber-400/70! bg-linear-to-b from-amber-500/15 via-slate-900 to-slate-900 shadow-lg shadow-amber-500/10 ring-1 ring-amber-400/30'
        : ''}
      eyebrow={c.is_final && (
        <div className="-mx-4 -mt-4 mb-3 flex items-center gap-2 rounded-t-2xl border-b border-amber-400/30 bg-amber-500/15 px-4 py-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-400 text-slate-950">
            <Star className="size-3.5 fill-current" />
          </span>
          <span className="text-sm font-black uppercase tracking-wide text-amber-200">Composition définitive</span>
        </div>
      )}
      action={<Badge tone="emerald">{c.voterIds.length} vote{c.voterIds.length > 1 ? 's' : ''}</Badge>}>
      <div className="mb-2 flex flex-wrap gap-1">
        {changed && <Badge tone="rose">Joueurs modifiés</Badge>}
        {(c.is_system || virtual) && <Badge tone="slate"><Bot className="size-3" /> Proposée par le système</Badge>}
        {playedBefore && (
          <Badge tone="sky">
            <History className="size-3" /> Déjà jouée le {formatShortDateWithYear(playedBefore.playedAt, timezone, week.now)}
            {pastScore(playedBefore, c.team_turquoise) && ` · ${pastScore(playedBefore, c.team_turquoise)}`}
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        {([
          [c.team_turquoise, 'turquoise', 'Turquoises', 'bg-cyan-500/10', 'text-cyan-300'],
          [c.team_noire, 'noire', 'Noirs', 'bg-black/40', 'text-slate-200'],
        ] as const).map(([keys, tone, label, style, color]) => (
          <ul key={tone} aria-label={label} className={`space-y-1 rounded-xl p-2 ${style}`}>
            <li aria-hidden className={`mb-1 flex items-center gap-1.5 text-xs font-black ${color}`}>
              <Jersey tone={tone} className="size-6" /> {label}
            </li>
            {keys.map((key) => (
              <li key={key} className="flex items-center gap-1.5">
                <Avatar {...roster.avatarInfo(key)} size="xs" />
                <span className="truncate">{roster.nameOf(key)}</span>
              </li>
            ))}
          </ul>
        ))}
      </div>
      {c.voterIds.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">Votants : {c.voterIds.map(roster.nameOf).join(', ')}</p>
      )}

      {/* Actions en grille de 2 colonnes, mêmes largeurs ; la corbeille reste à droite */}
      <div className="mt-3 flex items-start gap-2">
        <div className="grid flex-1 grid-cols-2 gap-2 [&>*]:w-full [&>*]:text-center [&>*]:leading-tight">
          {!locked && open && !hasFinal && (
            <Button small variant={voted ? 'primary' : 'secondary'} disabled={busy} aria-pressed={voted}
              onClick={() => void run(() => virtual
                ? api.propose({ turquoise: c.team_turquoise, noire: c.team_noire }, c.title)
                : api.toggleVote(c))}>
              <ThumbsUp className="size-4" /> {voted ? 'Voté' : 'Voter'}
            </Button>
          )}
          {!played && <WhatsAppShare image={image} logoUrl={group.logo_url} message={message} caption={caption} />}
          {!virtual && me.is_admin && !locked && open && !hasFinal && !changed && (
            <Button small variant="secondary" disabled={busy}
              onClick={() => void run(() => api.setFinal(c.id), 'Compo définitive enregistrée : les votes sont fermés')}>
              <Star className="size-4" /> Compo définitive
            </Button>
          )}
          {!virtual && me.is_admin && !locked && c.is_final && (
            <Button small variant="secondary" disabled={busy}
              onClick={() => void run(() => api.invertFinal(c.id), 'Couleurs inversées')}>
              <ArrowLeftRight className="size-4" /> Inverser les couleurs
            </Button>
          )}
          {me.is_admin && !locked && c.is_final && (
            <Button small variant="secondary" disabled={busy}
              onClick={() => void run(() => api.unsetFinal(c.id), 'Compo définitive annulée : les votes sont rouverts')}>
              <Undo2 className="size-4" /> Annuler la compo définitive
            </Button>
          )}
          {/* Seule la compo définitive s'archive, une seule fois par match (migration 068) */}
          {!virtual && me.is_admin && played && c.is_final && !archived && (
            <Button small variant="secondary" onClick={() => setArchiving(true)}>Archiver dans l’Historique</Button>
          )}
        </div>
        {!virtual && !locked && (me.is_admin || c.author_player_id === me.id) && (
          <Button small variant="ghost" className="shrink-0" disabled={busy} aria-label="Supprimer la compo"
            onClick={() => void remove()}>
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
      {confirmDialog}
      {archiving && <ArchiveForm onClose={() => setArchiving(false)} onArchive={(t, n) => api.archive(c.id, t, n)} />}
    </Card>
  )
}
