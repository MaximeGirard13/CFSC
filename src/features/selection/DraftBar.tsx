import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/basics'
import { formatShortDate, formatTime } from '@/domain/weeks'

type Props = {
  dirty: boolean
  savedAt: string | undefined
  published: boolean
  empty: boolean
  /** Brouillon vide alors que des 10 sont publiés : publier = vider les 10 (migration 065) */
  clearing?: boolean
  busy: boolean
  timezone: string
  onCancel: () => void
  onSave: () => void
  onDiscard: () => void
  onPublish: () => void
  /** 10 titulaires dans le brouillon : publier et verrouiller en une fois, les compos s'ouvrent (065) */
  onPublishAndLock?: () => void
  /** Retire tout le monde du brouillon (puis « Vider les 10 » pour réinitialiser), migration 065 */
  onClearAll?: () => void
}

/** Actions de l'admin, au bas de la carte « Les 10 » : brouillon privé ou publication aux joueurs */
export function DraftBar(props: Props) {
  const { dirty, savedAt, published, empty, busy, timezone } = props
  const clearAll = props.onClearAll && !empty && (
    <Button small variant="ghost" disabled={busy} onClick={props.onClearAll}>Tout retirer</Button>
  )
  if (!dirty && !savedAt && published) return clearAll ? <div className="mt-3 flex justify-end">{clearAll}</div> : null

  const status = dirty
    ? 'Modifications non enregistrées'
    : savedAt
      ? `Brouillon enregistré le ${formatShortDate(savedAt, timezone)} à ${formatTime(savedAt, timezone)}`
      : 'Pas encore publié'

  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs text-amber-200">
        {status}
        <span className="block text-slate-400">
          Le brouillon n'est visible que des admins. Les joueurs sont prévenus à la publication, même s'il
          manque des joueurs. Verrouiller (10 titulaires) ouvre les compos.
        </span>
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {clearAll}
        {dirty && <Button small variant="ghost" disabled={busy} onClick={props.onCancel}>Annuler</Button>}
        {!dirty && savedAt && (
          <Button small variant="ghost" disabled={busy} onClick={props.onDiscard}>Abandonner le brouillon</Button>
        )}
        <Button small variant="ghost" disabled={busy || !dirty} onClick={props.onSave}>Enregistrer le brouillon</Button>
        {props.clearing ? (
          <Button small variant="secondary" disabled={busy} onClick={props.onPublish}>Vider les 10</Button>
        ) : (
          <Button small variant={props.onPublishAndLock ? 'secondary' : 'primary'} disabled={busy || empty}
            onClick={props.onPublish}>Publier</Button>
        )}
        {props.onPublishAndLock && (
          <Button small disabled={busy} onClick={props.onPublishAndLock}>
            <Lock className="size-4" /> Publier et verrouiller
          </Button>
        )}
      </div>
    </div>
  )
}
