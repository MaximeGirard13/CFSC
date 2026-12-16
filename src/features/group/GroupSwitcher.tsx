import { Check, LogIn, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { GroupLogoImage } from '@/components/layout/GroupLogoImage'
import { Button } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { JoinGroupForm } from '@/features/auth/JoinGroupForm'
import { supabase, unwrap } from '@/lib/supabase'

type View = 'list' | 'join' | 'create'

/** Changer de groupe, en rejoindre un autre avec un code, ou en créer un */
type Props = {
  onClose: () => void
  /** Code d'un lien d'invitation suivi : ouvre directement « Rejoindre un groupe », pré-rempli */
  inviteCode?: string
}

export function GroupSwitcher({ onClose, inviteCode }: Props) {
  const { me, group, groups, selectGroup, refreshSession } = useApp()
  const [view, setView] = useState<View>(inviteCode ? 'join' : 'list')
  const [name, setName] = useState('')
  const { busy, run } = useAction()

  const open = async (groupId: string) => {
    selectGroup(groupId)
    await refreshSession()
    onClose()
  }

  const create = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      await open(await unwrap(supabase.rpc('create_group', { p_name: name })))
    }, 'Groupe créé : tu en es l’administrateur')
  }

  const titles: Record<View, string> = { list: 'Mes groupes', join: 'Rejoindre un groupe', create: 'Créer un groupe' }

  return (
    <Modal title={titles[view]} onClose={onClose}>
      {view === 'list' && (
        <>
          <ul className="space-y-2">
            {groups.map((g) => (
              <li key={g.id}>
                <button type="button" onClick={() => (g.id === group.id ? onClose() : void open(g.id))}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${
                    g.id === group.id ? 'border-emerald-600 bg-slate-800' : 'border-slate-800 hover:bg-slate-800'
                  }`}>
                  <GroupLogoImage group={g} />
                  <span className="flex-1 truncate font-semibold">{g.name}</span>
                  {g.id === group.id && <Check className="size-5 text-emerald-400" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <Button variant="secondary" onClick={() => setView('join')}><LogIn className="size-4" /> Rejoindre</Button>
            <Button variant="secondary" onClick={() => setView('create')}><Plus className="size-4" /> Créer</Button>
          </div>
        </>
      )}
      {view === 'join' && (
        <>
          <p className="text-sm text-slate-300">
            Colle le lien d’invitation du groupe (ou juste son code). Tes informations actuelles sont reprises.
          </p>
          <JoinGroupForm
            initialCode={inviteCode ?? ''}
            memberGroupIds={groups.map((g) => g.id)}
            onJoined={open}
            initial={{
              firstName: me.first_name, lastName: me.last_name ?? '', nickname: me.nickname ?? '',
              birthDate: me.birth_date ?? '', position: me.position,
            }}
          />
          <Button variant="ghost" onClick={() => setView('list')}>Retour</Button>
        </>
      )}
      {view === 'create' && (
        <form onSubmit={create} className="space-y-3">
          <p className="text-sm text-slate-300">
            Tu seras administrateur du nouveau groupe. Tu pourras ensuite régler le terrain, le jour des matchs et
            inviter tes amis avec un lien.
          </p>
          <Field label="Nom du groupe">
            <Input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">Créer le groupe</Button>
          <Button variant="ghost" className="w-full" onClick={() => setView('list')}>Retour</Button>
        </form>
      )}
    </Modal>
  )
}
