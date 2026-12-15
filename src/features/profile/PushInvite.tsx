import { BellRing, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { currentSubscription, enablePush, isInstalled, isIphone, pushEnabledHere, pushSupported } from '@/services/push'

/** Choix « Plus tard » mémorisé sur cet appareil : l'invitation ne revient pas à chaque ouverture */
export const INVITE_DISMISSED = 'fdm.push-invite-dismissed'

type Mode = 'hidden' | 'push' | 'iphone'

/**
 * Invitation à activer les notifications sur ce téléphone, tant qu'elles ne le sont pas.
 * Le navigateur exige l'accord de la personne, appareil par appareil : on ne peut que le proposer.
 * Masquée si déjà activées, refusées dans le navigateur, ou fermée avec « Plus tard ».
 */
export function PushInvite() {
  const { me } = useApp()
  const [mode, setMode] = useState<Mode>('hidden')
  const { busy, run } = useAction()

  useEffect(() => {
    if (localStorage.getItem(INVITE_DISMISSED)) return
    if (!pushSupported()) {
      if (isIphone() && !isInstalled()) setMode('iphone')
      return
    }
    if (Notification.permission === 'denied') return
    let active = true
    void currentSubscription().then((subscription) => {
      if (active && !(subscription && pushEnabledHere())) setMode('push')
    }).catch(() => {})
    return () => { active = false }
  }, [])

  if (mode === 'hidden') return null

  const dismiss = () => {
    localStorage.setItem(INVITE_DISMISSED, '1')
    setMode('hidden')
  }

  const enable = async () => {
    const done = await run(() => enablePush(me.id), 'Notifications activées sur ce téléphone')
    if (done || Notification.permission === 'denied') setMode('hidden')
  }

  return (
    <section aria-label="Activer les notifications"
      className="relative rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 pr-9 text-sm text-emerald-100">
      <button type="button" aria-label="Fermer" onClick={dismiss}
        className="absolute top-2 right-2 rounded-full p-1 text-emerald-200 hover:bg-emerald-500/20">
        <X className="size-4" />
      </button>
      <p className="flex items-start gap-2 font-semibold">
        <BellRing className="mt-0.5 size-4 shrink-0" />
        Ne rate plus l’ouverture des dispos ni la publication des 10
      </p>
      {mode === 'iphone' ? (
        <p className="mt-1 text-xs text-emerald-200">
          Sur iPhone : ouvre le site dans Safari, appuie sur Partager puis « Sur l’écran d’accueil », et ouvre l’appli
          depuis son icône. Tu pourras alors activer les notifications.
        </p>
      ) : (
        <>
          <p className="mt-1 text-xs text-emerald-200">
            Active les notifications sur ce téléphone, même appli fermée. Tu choisis lesquelles et tu peux les couper à
            tout moment dans Mon compte.
          </p>
          <div className="mt-2 flex gap-2">
            <Button small disabled={busy} onClick={() => void enable()}>Activer les notifications</Button>
            <Button small variant="secondary" disabled={busy} onClick={dismiss}>Plus tard</Button>
          </div>
        </>
      )}
    </section>
  )
}
