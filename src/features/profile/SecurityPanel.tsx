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
  const [confirmation, setConfirmation] = useState('')
  const { busy, run } = useAction()
  const mismatch = confirmation !== '' && confirmation !== password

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
      if (password !== confirmation) throw new Error('Les deux mots de passe ne sont pas identiques')
      const problem = await newPasswordError(password)
      if (problem) throw new Error(problem)
      await unwrap(supabase.auth.updateUser({ password }))
    }, 'Mot de passe mis à jour')
    if (saved) {
      setPassword('')
      setConfirmation('')
    }
  }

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
          <PasswordField label="Confirme le nouveau mot de passe" value={confirmation}
            onChange={setConfirmation} confirming />
          {mismatch && <p role="alert" className="text-xs text-rose-400">Les deux mots de passe ne sont pas identiques.</p>}
          <Button type="submit" disabled={busy || !isStrongPassword(password) || password !== confirmation}>
            Changer
          </Button>
        </form>
      </Card>
      <Button variant="secondary" className="w-full" onClick={() => void supabase.auth.signOut()}>
        Se déconnecter
      </Button>
    </>
  )
}
