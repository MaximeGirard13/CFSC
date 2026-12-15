import { Download, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { buttonClass } from '@/components/ui/basics'
import { useToast } from '@/components/ui/Toast'
import { whatsappUrl } from '@/domain/whatsapp'
import { buildCompositionImage, canShareFile, shareCompositionImage, type CompositionImageData } from './compositionImage'

type ImageState =
  | { status: 'pending' }
  | { status: 'failed' }
  | { status: 'ready'; file: File; url: string; shareable: boolean }

const deviceSharesFiles = () => typeof navigator.share === 'function' && typeof navigator.canShare === 'function'

/**
 * Bouton « Partager sur WhatsApp » d'une compo. L'image est préparée dès l'affichage de la carte : le partage doit partir
 * directement du clic, sinon le téléphone le refuse.
 * - téléphone qui sait partager un fichier : menu de partage avec l'image ;
 * - sinon : lien WhatsApp avec le message texte, plus un lien pour télécharger l'image ;
 * - en cas d'échec, message clair et repli sur le message texte, jamais bloqué.
 */
export function WhatsAppShare({ image, logoUrl, message, caption }: {
  image: CompositionImageData; logoUrl: string | null; message: string
  /** Texte envoyé avec l'image (compo définitive) */
  caption?: string
}) {
  const toast = useToast()
  const [state, setState] = useState<ImageState>({ status: 'pending' })
  const imageKey = JSON.stringify(image)

  useEffect(() => {
    let alive = true
    let url: string | null = null
    setState({ status: 'pending' })
    buildCompositionImage(JSON.parse(imageKey) as CompositionImageData, logoUrl)
      .then((file) => {
        if (!alive) return
        url = URL.createObjectURL(file)
        setState({ status: 'ready', file, url, shareable: canShareFile(file) })
      })
      .catch((error: unknown) => {
        console.error('Image de la compo impossible à créer', error)
        if (alive) setState({ status: 'failed' })
      })
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [imageKey, logoUrl])

  const share = async (file: File) => {
    const outcome = await shareCompositionImage(file, message, { caption })
    if (outcome === 'error') toast('Le partage de l’image a échoué : WhatsApp s’ouvre avec le message texte.', 'error')
  }

  if (state.status === 'ready' && state.shareable) {
    const { file } = state
    return (
      <button type="button" className={buttonClass('whatsapp', true)} title="Partager l’image de la compo sur WhatsApp"
        onClick={() => void share(file)}>
        <MessageCircle className="size-4" aria-hidden="true" /> Partager sur WhatsApp
      </button>
    )
  }
  return (
    <>
      <a href={whatsappUrl(message)} target="_blank" rel="noreferrer" className={buttonClass('whatsapp', true)}
        title="Partager la compo sur WhatsApp">
        <MessageCircle className="size-4" aria-hidden="true" /> Partager sur WhatsApp
      </a>
      {state.status === 'ready' && (
        <a href={state.url} download="compo.png" className={buttonClass('secondary', true)}>
          <Download className="size-4" /> Image
        </a>
      )}
      {state.status === 'failed' && deviceSharesFiles() && (
        <p role="status" className="col-span-2 w-full text-xs text-amber-300">
          L’image de la compo n’a pas pu être créée : le bouton Partager sur WhatsApp envoie le message texte.
        </p>
      )}
    </>
  )
}
