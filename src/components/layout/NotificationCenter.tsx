import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { notificationPath } from '@/domain/notificationPath'
import type { NotificationRow } from '@/types/database.types'
import { EmptyState } from '@/components/ui/basics'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppContext'
import { describeNotification, useNotifications } from '@/hooks/useNotifications'

export function NotificationCenter() {
  const { me, group, timezone, refreshSession } = useApp()
  const { items, unreadCount, markAllRead } = useNotifications(me, timezone, group.logo_url)
  const [open, setOpen] = useState(false)

  const navigate = useNavigate()

  const close = () => {
    setOpen(false)
    void markAllRead().then(refreshSession)
  }
  /** Toucher une notification ouvre l'onglet concerné, sur le match de la notification */
  const open_ = (n: NotificationRow) => {
    close()
    void navigate(notificationPath(n.type, n.match_id))
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="relative rounded-full p-2 hover:bg-slate-800"
        aria-label={`Notifications (${unreadCount} non lues)`}>
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] font-bold">
            {unreadCount}
          </span>
        )}
      </button>
      {open && (
        <Modal title="Notifications" onClose={close}>
          {items.length === 0 && <EmptyState>Aucune notification pour le moment.</EmptyState>}
          {items.map((n) => {
            const { title, body } = describeNotification(n, timezone)
            const unread = n.created_at > me.notifications_read_at
            return (
              <button key={n.id} type="button" onClick={() => open_(n)}
                className={`block w-full rounded-xl p-3 text-left ${unread ? 'bg-emerald-500/10' : 'bg-slate-800/50'} hover:bg-slate-800`}>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="text-sm text-slate-300">{body}</p>
                <time className="text-xs text-slate-500" dateTime={n.created_at}>
                  {new Date(n.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                </time>
              </button>
            )
          })}
        </Modal>
      )}
    </>
  )
}
