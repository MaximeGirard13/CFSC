import { useEffect, useState, type FormEvent } from 'react'
import { Badge, Button, Card } from '@/components/ui/basics'
import { PasswordField } from '@/components/ui/PasswordField'
import { isStrongPassword } from '@/domain/password'
import { newPasswordError } from '@/lib/passwordPolicy'
import { useAction } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import { PasskeyPanel } from './PasskeyPanel'

export function SecurityPanel() {
  const [account, setAccount] = useState<{ email: string; providers: string[] }>({ email: '', providers: [] })
  const [password, setPassword] = useState('')
  const { busy, run } = useAction()

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      setAccount({
        email: data.user?.email ?? '',
        providers: data.user?.identities?.map((i) => i.provider) ?? [],
      })
    })
  }, [])

  const change = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await run(async () => {
      const problem = await newPasswordError(password)
      if (problem) throw new Error(problem)
      await unwrap(supabase.auth.updateUser({ password }))
    }, 'Mot de passe mis à jour')
    if (saved) setPassword('')
  }

  const reset = () =>
    run(
      () => unwrap(supabase.auth.resetPasswordForEmail(account.email, { redirectTo: window.location.origin })),
      'Email de réinitialisation envoyé',
    )

  return (
    <>
      <Card title="Connexion">
        <p className="text-sm">{account.email}</p>
        <div className="mt-2 flex gap-2">
          {account.providers.includes('google') && <Badge tone="sky">Google OAuth</Badge>}
          {account.providers.includes('email') && <Badge tone="cyan">Email / mot de passe</Badge>}
        </div>
      </Card>
      <PasskeyPanel />
      <Card title="Mot de passe">
        <form onSubmit={change} className="space-y-3">
          <PasswordField label="Nouveau mot de passe" value={password} onChange={setPassword} creating />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy || !isStrongPassword(password)}>Changer</Button>
            <Button variant="secondary" disabled={busy || !account.email} onClick={reset}>
              Réinitialiser par email
            </Button>
          </div>
        </form>
      </Card>
      <Button variant="secondary" className="w-full" onClick={() => void supabase.auth.signOut()}>
        Se déconnecter
      </Button>
    </>
  )
}
