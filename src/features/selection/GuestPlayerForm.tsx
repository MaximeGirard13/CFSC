import { UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Input } from '@/components/ui/forms'
import { addPlayer, guestKey, MAX_STARTERS } from '@/domain/selection'
import type { SelectionProps } from './types'

/** Invité d'un soir : uniquement comme titulaire, tant que les 10 ne sont pas complets */
export function GuestPlayerForm({ draft, apply }: Pick<SelectionProps, 'draft' | 'apply'>) {
  const [name, setName] = useState('')
  if (draft.starters.length >= MAX_STARTERS) return null

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return
    apply((d) => addPlayer(d, guestKey(name)))
    setName('')
  }

  return (
    <Card title="Invité d’un soir">
      <form onSubmit={add} className="flex gap-2">
        <Input aria-label="Nom de l’invité" placeholder="Prénom de l’invité" maxLength={40}
          value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!name.trim()}>
          <UserPlus className="size-4" /> Ajouter
        </Button>
      </form>
    </Card>
  )
}
