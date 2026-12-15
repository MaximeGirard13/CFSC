import { Crown } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Select } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { presidentTitle } from '@/domain/president'
import { supabase, unwrap } from '@/lib/supabase'

/** Visible du seul président : il peut transmettre son titre à un autre membre (s'il quitte le club…) */
export function PresidentCard() {
  const { me, group, roster, refreshSession } = useApp()
  const [heir, setHeir] = useState('')
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  if (!me.is_president) return null
  const title = presidentTitle(group)
  const others = roster.players.filter((p) => p.id !== me.id)
  const fullName = (p: (typeof others)[number]) => `${p.first_name}${p.last_name ? ` ${p.last_name}` : ''}`

  const transfer = async () => {
    const target = others.find((p) => p.id === heir)
    if (!target || !(await confirm({
      title: `Transmettre le titre à ${fullName(target)} ?`,
      message: `${fullName(target)} deviendra ${title}. Tu perdras le titre et ne pourras pas le reprendre toi-même.`,
      confirmLabel: 'Transmettre',
      tone: 'primary',
    }))) return
    const ok = await run(
      () => unwrap(supabase.rpc('set_president', { p_group_id: group.id, p_player_id: target.id })),
      'Titre transmis',
    )
    if (ok) await Promise.all([roster.refresh(), refreshSession()])
  }

  return (
    <Card title={title}>
      <p className="mb-3 flex items-center gap-2 text-sm text-slate-300">
        <Crown className="size-4 shrink-0 text-amber-300" aria-hidden />
        Tu es {title}. Le groupe a toujours un président : pour quitter ce rôle, transmets le titre à un autre membre.
      </p>
      <Field label="Nouveau président">
        <Select value={heir} onChange={(e) => setHeir(e.target.value)}>
          <option value="">Choisir un membre…</option>
          {others.map((p) => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
        </Select>
      </Field>
      <Button variant="secondary" disabled={busy || !heir} onClick={() => void transfer()} className="mt-3 w-full">
        Transmettre le titre
      </Button>
      {confirmDialog}
    </Card>
  )
}
