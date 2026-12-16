import { Card } from '@/components/ui/basics'
import { Toggle } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import { ADMIN_ONLY_NOTIFICATIONS, NOTIFICATION_LABELS } from '@/hooks/useNotifications'
import type { ConfigurableNotification } from '@/types/database.types'
import { PushToggle } from './PushToggle'
import { useUpdateMe } from './useUpdateMe'

export function NotificationPrefs() {
  const { me } = useApp()
  const { busy, update } = useUpdateMe()

  const toggle = (type: ConfigurableNotification, push: boolean) =>
    void update({
      notification_prefs: {
        ...me.notification_prefs,
        [type]: { email: me.notification_prefs[type]?.email ?? false, push },
      },
    })

  return (
    <Card title="Notifications">
      <PushToggle />
      <p className="mt-2 text-xs text-slate-400">
        Seules les 5 dernières notifications sont conservées dans la cloche.
      </p>
      {(Object.keys(NOTIFICATION_LABELS) as ConfigurableNotification[])
        .filter((type) => me.is_admin || !ADMIN_ONLY_NOTIFICATIONS.includes(type)).map((type) => (
        <div key={type} className="mt-1 border-t border-slate-800">
          <Toggle label={NOTIFICATION_LABELS[type]} checked={me.notification_prefs[type]?.push ?? true} disabled={busy}
            onChange={(v) => toggle(type, v)} />
        </div>
      ))}
    </Card>
  )
}
