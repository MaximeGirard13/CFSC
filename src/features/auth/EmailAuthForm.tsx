import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { PasswordField } from '@/components/ui/PasswordField'
import { isStrongPassword } from '@/domain/password'
import { newPasswordError } from '@/lib/passwordPolicy'
import { useAction } from '@/components/ui/Toast'
import { supabase } from '@/lib/supabase'
import { checkAuth, isEmailNotConfirmed } from './authErrors'
import { EmailCodeForm, type CodePurpose } from './EmailCodeForm'
import { readInviteCode } from './invite'

type Mode = 'signin' | 'signup' | 'forgot'

export function EmailAuthForm() {
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, run } = useAction()
  // Email parti : on attend le code
  const [awaiting, setAwaiting] = useState<CodePurpose | null>(null)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (isEmailNotConfirmed(error)) setAwaiting('signup')
        checkAuth(error)
      } else if (mode === 'signup') {
        const problem = await newPasswordError(password)
        if (problem) throw new Error(problem)
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { invite_code: readInviteCode() } },
        })
        checkAuth(error)
        setAwaiting('signup')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        checkAuth(error)
        setAwaiting('recovery')
      }
    })
  }

  if (awaiting) {
    return (
      <EmailCodeForm email={email} purpose={awaiting}
        onBack={() => { setAwaiting(null); setMode('signin') }} />
    )
  }

  const submitLabel = { signin: 'Se connecter', signup: 'Créer mon compte', forgot: 'Recevoir un code' }[mode]

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Email">
        <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      {mode !== 'forgot' && (
        <PasswordField label="Mot de passe" value={password} onChange={setPassword} creating={mode === 'signup'} />
      )}
      <Button type="submit" disabled={busy || (mode === 'signup' && !isStrongPassword(password))} className="w-full">
        {submitLabel}
      </Button>
      <div className="flex justify-between text-sm text-cyan-300">
        <button type="button" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'Créer un compte' : 'J’ai déjà un compte'}
        </button>
        {mode === 'signin' && (
          <button type="button" onClick={() => setMode('forgot')}>Mot de passe oublié ?</button>
        )}
        {mode === 'forgot' && (
          <button type="button" disabled={!email} onClick={() => setAwaiting('recovery')}>J’ai déjà un code</button>
        )}
      </div>
    </form>
  )
}
