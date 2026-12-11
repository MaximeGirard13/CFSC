import { Button, Card } from '@/components/ui/basics'
import { Toggle } from '@/components/ui/forms'
import { useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { NOTIFICATION_LABELS } from '@/hooks/useNotifications'
import { notificationsSupported, requestNotificationPermission } from '@/services/notifier'
import type { NotificationType } from '@/types/database.types'
import { useUpdateMe } from './useUpdateMe'

export function NotificationPrefs() {
  const { me } = useApp()
  const { busy, update } = useUpdateMe()
  const toast = useToast()

  const toggle = (type: NotificationType, channel: 'push' | 'email', value: boolean) =>
    void update({
      notification_prefs: {
        ...me.notification_prefs,
        [type]: {
          push: me.notification_prefs[type]?.push ?? true,
          email: me.notification_prefs[type]?.email ?? false,
          [channel]: value,
        },
      },
    })

  const enable = async () => {
    const granted = await requestNotificationPermission()
    toast(granted ? 'Notifications activées sur cet appareil' : 'Notifications refusées par le navigateur',
      granted ? 'success' : 'error')
  }

  return (
    <Card title="Notifications">
      {notificationsSupported() && Notification.permission !== 'granted' && (
        <Button small variant="secondary" onClick={() => void enable()}>Autoriser sur cet appareil</Button>
      )}
      <p className="mt-2 text-xs text-slate-400">
        Les notifications de l’appareil arrivent quand l’application est ouverte ou en arrière-plan.
      </p>
      {(Object.keys(NOTIFICATION_LABELS) as NotificationType[]).map((type) => (
        <fieldset key={type} className="mt-3 border-t border-slate-800 pt-2">
          <legend className="text-sm font-bold">{NOTIFICATION_LABELS[type]}</legend>
          <Toggle label="Notification sur l’appareil" checked={me.notification_prefs[type]?.push ?? true} disabled={busy}
            onChange={(v) => toggle(type, 'push', v)} />
          <Toggle label="Par email (envoyé par un admin)" checked={me.notification_prefs[type]?.email ?? false} disabled={busy}
            onChange={(v) => toggle(type, 'email', v)} />
        </fieldset>
      ))}
    </Card>
  )
}
