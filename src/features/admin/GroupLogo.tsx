import { ImagePlus } from 'lucide-react'
import { useRef } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { GroupLogoImage } from '@/components/layout/GroupLogoImage'
import { squareJpeg } from '@/lib/images'
import { supabase, unwrap } from '@/lib/supabase'

/** Logo du groupe : image publique, modifiable par les administrateurs */
export function GroupLogo() {
  const { group, refreshSession } = useApp()
  const { busy, run } = useAction()
  const input = useRef<HTMLInputElement>(null)

  const upload = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      const blob = await squareJpeg(file, 512)
      const path = `${group.id}/logo-${Date.now()}.jpg`
      const bucket = supabase.storage.from('group-logos')
      await unwrap(bucket.upload(path, blob, { contentType: 'image/jpeg' }))
      await unwrap(supabase.from('groups').update({ logo_url: bucket.getPublicUrl(path).data.publicUrl }).eq('id', group.id))
      await refreshSession()
    }, 'Logo mis à jour')
    if (input.current) input.current.value = ''
  }

  return (
    <Card title="Logo du groupe">
      <div className="flex items-center gap-4">
        <GroupLogoImage group={group} className="size-20 text-2xl" />
        <div className="flex-1">
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          <Button small variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus className="size-4" /> Changer le logo
          </Button>
          <p className="mt-2 text-xs text-slate-400">
            L’image est recadrée en carré. Elle apparaît en haut à gauche et dans l’écran d’invitation.
          </p>
        </div>
      </div>
    </Card>
  )
}
