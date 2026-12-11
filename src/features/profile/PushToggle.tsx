import { useEffect, useState } from 'react'
import { Toggle } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { currentSubscription, disablePush, enablePush, pushSupported } from '@/services/push'

const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Interrupteur : recevoir les notifications sur ce téléphone, même appli fermée */
export function PushToggle() {
  const { me } = useApp()
  const [enabled, setEnabled] = useState(false)
  const { busy, run } = useAction()

  useEffect(() => {
    void currentSubscription().then((s) => setEnabled(Boolean(s)))
  }, [])

  if (!pushSupported()) {
    return isIphone() && !isInstalled() ? (
      <p className="rounded-xl bg-slate-800 p-3 text-xs text-slate-300">
        Sur iPhone : ouvre le site dans Safari, appuie sur Partager puis « Sur l’écran d’accueil », et ouvre l’appli
        depuis son icône. Tu pourras alors recevoir les notifications appli fermée.
      </p>
    ) : null
  }

  const change = async (value: boolean) => {
    const done = await run(
      () => (value ? enablePush(me.id) : disablePush()),
      value ? 'Notifications activées sur ce téléphone' : 'Notifications désactivées sur ce téléphone',
    )
    if (done) setEnabled(value)
  }

  return (
    <Toggle label="Sur ce téléphone, même appli fermée" checked={enabled} disabled={busy}
      description="Reçois les alertes comme celles d’une vraie appli. À activer sur chaque appareil."
      onChange={(value) => void change(value)} />
  )
}
