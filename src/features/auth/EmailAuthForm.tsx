import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import { readInviteCode } from './invite'

type Mode = 'signin' | 'signup' | 'forgot'

export function EmailAuthForm() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      if (mode === 'signin') {
        await unwrap(supabase.auth.signInWithPassword({ email, password }))
      } else if (mode === 'signup') {
        await unwrap(
          supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin, data: { invite_code: readInviteCode() } },
          }),
        )
        toast('Vérifie ta boîte mail pour confirmer ton adresse.')
        setMode('signin')
      } else {
        await unwrap(supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }))
        toast('Email de réinitialisation envoyé.')
        setMode('signin')
      }
    })
  }

  const submitLabel = { signin: 'Se connecter', signup: 'Créer mon compte', forgot: 'Envoyer le lien' }[mode]

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Email">
        <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {mode !== 'forgot' && (
        <Field label="Mot de passe" hint={mode === 'signup' ? '8 caractères minimum' : undefined}>
          <Input
            type="password" required minLength={mode === 'signup' ? 8 : undefined}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      )}
      <Button type="submit" disabled={busy} className="w-full">{submitLabel}</Button>
      <div className="flex justify-between text-sm text-cyan-300">
        <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'Créer un compte' : 'J’ai déjà un compte'}
        </button>
        {mode === 'signin' && (
          <button type="button" onClick={() => setMode('forgot')}>Mot de passe oublié ?</button>
        )}
      </div>
    </form>
  )
}
