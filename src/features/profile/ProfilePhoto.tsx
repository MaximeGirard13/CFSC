import { Camera, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import { Avatar, Button, Card } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { removeAvatarFile } from '@/lib/avatars'
import { squareJpeg } from '@/lib/images'
import { supabase, unwrap } from '@/lib/supabase'
import { displayName } from '@/hooks/usePlayers'

/** Ma photo de profil : visible des membres du groupe uniquement (stockage privé) */
export function ProfilePhoto() {
  const { me, group, roster, refreshSession } = useApp()
  const { busy, run } = useAction()
  const input = useRef<HTMLInputElement>(null)

  const save = async (path: string | null) => {
    await unwrap(supabase.from('players').update({ avatar_path: path }).eq('id', me.id))
    await Promise.all([refreshSession(), roster.refresh()])
  }

  const upload = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      const blob = await squareJpeg(file, 256)
      const path = `${group.id}/${me.id}-${Date.now()}.jpg`
      await unwrap(supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' }))
      const previous = me.avatar_path
      await save(path)
      await removeAvatarFile(previous)
    }, 'Photo enregistrée')
    if (input.current) input.current.value = ''
  }

  const remove = () =>
    run(async () => {
      const previous = me.avatar_path
      await save(null)
      await removeAvatarFile(previous)
    }, 'Photo supprimée')

  return (
    <Card title="Ma photo">
      <div className="flex items-center gap-4">
        <Avatar size="lg" name={displayName(me)} src={roster.avatarOf(me.id)} president={me.is_president} />
        <div className="flex flex-1 flex-col items-start gap-2">
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          <Button small variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            <Camera className="size-4" /> {me.avatar_path ? 'Changer la photo' : 'Ajouter une photo'}
          </Button>
          {me.avatar_path && (
            <Button small variant="ghost" disabled={busy} onClick={() => void remove()}>
              <Trash2 className="size-4" /> Supprimer
            </Button>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-400">Visible uniquement par les membres de ton groupe.</p>
    </Card>
  )
}
