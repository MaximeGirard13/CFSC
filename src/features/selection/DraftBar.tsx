import { Button } from '@/components/ui/basics'
import { formatShortDate, formatTime } from '@/domain/weeks'

type Props = {
  dirty: boolean
  savedAt: string | undefined
  published: boolean
  empty: boolean
  busy: boolean
  timezone: string
  onCancel: () => void
  onSave: () => void
  onDiscard: () => void
  onPublish: () => void
}

/** Barre d'actions de l'admin : brouillon privé ou publication aux joueurs */
export function DraftBar(props: Props) {
  const { dirty, savedAt, published, empty, busy, timezone } = props
  if (!dirty && !savedAt && published) return null

  const status = dirty
    ? 'Modifications non enregistrées'
    : savedAt
      ? `Brouillon enregistré le ${formatShortDate(savedAt, timezone)} à ${formatTime(savedAt, timezone)}`
      : 'Pas encore publié'

  return (
    <div className="sticky bottom-20 space-y-2 rounded-2xl border border-amber-500/40 bg-slate-900 p-3">
      <p className="text-xs text-amber-200">
        {status}
        <span className="block text-slate-400">
          Le brouillon n'est visible que des admins. Les joueurs sont prévenus à la publication.
        </span>
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {dirty && <Button small variant="ghost" disabled={busy} onClick={props.onCancel}>Annuler</Button>}
        {!dirty && savedAt && (
          <Button small variant="ghost" disabled={busy} onClick={props.onDiscard}>Abandonner le brouillon</Button>
        )}
        {dirty && (
          <Button small variant="ghost" disabled={busy} onClick={props.onSave}>Enregistrer le brouillon</Button>
        )}
        <Button small disabled={busy || empty} onClick={props.onPublish}>Publier</Button>
      </div>
    </div>
  )
}
