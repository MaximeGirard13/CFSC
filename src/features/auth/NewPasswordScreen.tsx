import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const { busy, run } = useAction()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (await run(() => unwrap(supabase.auth.updateUser({ password })), 'Mot de passe mis à jour')) onDone()
  }

  return (
    <AuthLayout title="Choisis un nouveau mot de passe">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Nouveau mot de passe" hint="8 caractères minimum">
          <Input type="password" required minLength={8} autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" disabled={busy} className="w-full">Enregistrer</Button>
      </form>
    </AuthLayout>
  )
}
