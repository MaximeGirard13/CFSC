import { Button } from '@/components/ui/basics'
import { supabase } from '@/lib/supabase'
import type { AccountRequestRow } from '@/types/database.types'
import { AuthLayout } from './AuthLayout'
import { readInviteCode } from './invite'
import { JoinGroupForm } from './JoinGroupForm'

type Props = { request: AccountRequestRow | undefined; email: string; onJoined: (groupId: string) => Promise<void> }

/** Compte qui n'appartient encore à aucun groupe : il rejoint le sien avec le lien ou le code d'invitation */
export function AccessRequestScreen({ request, email, onJoined }: Props) {
  const code = readInviteCode() ?? ''
  return (
    <AuthLayout title={email}>
      <p className="text-sm text-slate-300">
        {code
          ? 'Présente-toi pour rejoindre le groupe.'
          : 'Pour rejoindre un groupe, il te faut son lien ou son code d’invitation (demande-le à un administrateur).'}
      </p>
      <JoinGroupForm
        initialCode={code}
        onJoined={onJoined}
        initial={{
          firstName: request?.first_name ?? '', lastName: request?.last_name ?? '', nickname: request?.nickname ?? '',
          birthDate: request?.birth_date ?? '', position: request?.position ?? 'Polyvalent',
        }}
      />
      <Button variant="ghost" onClick={() => void supabase.auth.signOut()}>Se déconnecter</Button>
    </AuthLayout>
  )
}
