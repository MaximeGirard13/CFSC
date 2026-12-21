import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { supabase } from '@/lib/supabase'
import { checkAuth } from './authErrors'

export type CodePurpose = 'signup' | 'recovery'

/**
 * Saisie du code reçu par email. Le code remplace le lien : les filtres de messagerie
 * d'entreprise (Mimecast, Safe Links…) bloquent les liens ou les ouvrent avant le joueur.
 */
export function EmailCodeForm({ email, purpose, onBack }: {
  email: string; purpose: CodePurpose; onBack: () => void
}) {
  const [code, setCode] = useState('')
  const { busy, run } = useAction()

  // Code juste : la session s'ouvre et useAuth affiche la suite (groupe ou nouveau mot de passe)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const { error } = await supabase.auth.verifyOtp({
        email, token: code, type: purpose === 'signup' ? 'email' : 'recovery',
      })
      checkAuth(error)
    })
  }

  const resend = () =>
    run(async () => {
      const { error } = purpose === 'signup'
        ? await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } })
        : await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
      checkAuth(error)
      setCode('')
    }, 'Nouvel email envoyé.')

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-slate-300">
        Saisis le code envoyé à <strong className="break-all">{email}</strong>. Pense à regarder dans les indésirables.
        Si l’email contient un lien au lieu d’un code, touche ce lien.
      </p>
      <Field label="Code reçu par email">
        <Input inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={10} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="text-center text-xl font-bold tracking-widest" />
      </Field>
      <Button type="submit" disabled={busy || code.length < 6} className="w-full">Valider le code</Button>
      <div className="flex justify-between text-sm text-cyan-300">
        <button type="button" onClick={onBack}>Retour à la connexion</button>
        <button type="button" disabled={busy} onClick={() => void resend()}>Renvoyer l’email</button>
      </div>
      {purpose === 'signup' && (
        <p className="text-xs text-slate-500">
          Aucun email, ou lien bloqué par ta messagerie ? Ton compte est peut-être déjà confirmé : reviens à la
          connexion et essaie ton email et ton mot de passe.
        </p>
      )}
    </form>
  )
}
