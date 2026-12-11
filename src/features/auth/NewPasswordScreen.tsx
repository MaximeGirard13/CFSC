import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { PasswordField } from '@/components/ui/PasswordField'
import { isStrongPassword } from '@/domain/password'
import { newPasswordError } from '@/lib/passwordPolicy'
import { useAction } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'

export function NewPasswordScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const { busy, run } = useAction()
  const mismatch = confirmation !== '' && confirmation !== password

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await run(async () => {
      if (password !== confirmation) throw new Error('Les deux mots de passe ne sont pas identiques')
      const problem = await newPasswordError(password)
      if (problem) throw new Error(problem)
      await unwrap(supabase.auth.updateUser({ password }))
    }, 'Mot de passe mis à jour')
    if (saved) onDone()
  }

  return (
    <AuthLayout title="Choisis un nouveau mot de passe">
      <form onSubmit={submit} className="space-y-3">
        <PasswordField label="Nouveau mot de passe" value={password} onChange={setPassword} creating />
        <PasswordField label="Confirme le nouveau mot de passe" value={confirmation}
          onChange={setConfirmation} confirming />
        {mismatch && <p role="alert" className="text-xs text-rose-400">Les deux mots de passe ne sont pas identiques.</p>}
        <Button type="submit" disabled={busy || !isStrongPassword(password) || password !== confirmation}
          className="w-full">Enregistrer</Button>
      </form>
    </AuthLayout>
  )
}
