import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { inputClass } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { parseNames } from '@/domain/names'
import { supabase, unwrap } from '@/lib/supabase'

/** Création en lot de fiches sans email, à partir d'une liste collée */
export function BulkImport() {
  const { group, roster } = useApp()
  const [text, setText] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const { fresh, existing } = parseNames(text, roster.players.map((p) => p.first_name))

  const submit = () =>
    run(async () => {
      const count = await unwrap(supabase.rpc('bulk_create_players', { p_group_id: group.id, p_names: fresh }))
      toast(`${count} fiche(s) créée(s)`)
      setText('')
      await roster.refresh()
    })

  return (
    <Card title="Import rapide">
      <label className="block text-sm text-slate-400">
        Colle les prénoms, un par ligne (par exemple depuis les infos du groupe WhatsApp).
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)}
          className={`${inputClass} mt-2 py-2`} placeholder={'Chris\nAlex\nFlo'} />
      </label>
      {text.trim() && (
        <p className="mt-2 text-xs text-slate-400">
          À créer ({fresh.length}) : {fresh.join(', ') || '—'}
          {existing.length > 0 && <><br />Déjà présents : {existing.join(', ')}</>}
        </p>
      )}
      <Button className="mt-2 w-full" disabled={busy || fresh.length === 0 || fresh.length > 100} onClick={submit}>
        Créer les fiches
      </Button>
    </Card>
  )
}
