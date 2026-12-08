import { Bell } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/ui/basics'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppContext'
import { describeNotification, useNotifications } from '@/hooks/useNotifications'

export function NotificationCenter() {
  const { me, timezone, refreshSession } = useApp()
  const { items, unreadCount, markAllRead } = useNotifications(me, timezone)
  const [open, setOpen] = useState(false)

  const close = () => {
    setOpen(false)
    void markAllRead().then(refreshSession)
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
              <article key={n.id} className={`rounded-xl p-3 ${unread ? 'bg-emerald-500/10' : 'bg-slate-800/50'}`}>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="text-sm text-slate-300">{body}</p>
                <time className="text-xs text-slate-500" dateTime={n.created_at}>
                  {new Date(n.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                </time>
              </article>
            )
          })}
        </Modal>
      )}
    </>
  )
}
