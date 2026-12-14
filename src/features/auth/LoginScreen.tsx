import { Fingerprint } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { env } from '@/lib/env'
import { passkeysSupported, signInWithPasskey } from '@/lib/passkeys'
import { supabase, unwrap } from '@/lib/supabase'
import { AuthLayout } from './AuthLayout'
import { EmailAuthForm } from './EmailAuthForm'
import { rememberReturnPath } from './returnPath'

export function LoginScreen() {
  const { busy, run } = useAction()
  const { pathname } = useLocation()

  // Ouvert depuis un lien vers un onglet (ex. /dispos) : on y revient après la connexion
  useEffect(() => rememberReturnPath(pathname), [pathname])

  const google = () =>
    run(() =>
      unwrap(
        supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
        }),
      ),
    )

  return (
    <AuthLayout title="Application privée — connecte-toi">
      {!env.isConfigured && (
        <p className="rounded-xl bg-amber-500/15 p-3 text-sm text-amber-200">
          Supabase n’est pas encore configuré : renseigne <code>.env.local</code> (voir DEPLOY_FREEBOX.md).
        </p>
      )}
      <Button variant="secondary" disabled={busy} onClick={google}>
        <span aria-hidden className="grid size-5 place-items-center rounded-full bg-white text-xs font-black text-slate-900">G</span>
        Continuer avec Google
      </Button>
      {passkeysSupported() && (
        <Button variant="secondary" disabled={busy} onClick={() => void run(signInWithPasskey)}>
          <Fingerprint className="size-5" />
          Empreinte digitale / Face ID
        </Button>
      )}
      <p className="text-center text-xs text-slate-500">ou avec ton email</p>
      <EmailAuthForm />
      <Link to="/confidentialite" className="text-center text-xs text-slate-500 underline">
        Règles de confidentialité
      </Link>
    </AuthLayout>
  )
}
