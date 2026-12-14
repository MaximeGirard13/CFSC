import { useEffect, useState } from 'react'
import { buttonClass } from '@/components/ui/basics'
import { whatsappUrl } from '@/domain/whatsapp'
import { buildCompositionImage, canShareFile, shareCompositionImage, type CompositionImageData } from './compositionImage'

/**
 * Bouton WhatsApp d'une compo. Sur un téléphone qui sait partager des fichiers, l'image de la compo est préparée
 * à l'avance (le partage doit partir directement du clic) puis envoyée via le menu de partage.
 * Sinon, ou tant que l'image n'est pas prête, c'est le lien WhatsApp avec le message texte.
 */
export function WhatsAppShare({ image, logoUrl, message }: { image: CompositionImageData; logoUrl: string | null; message: string }) {
  const [file, setFile] = useState<File | null>(null)
  const imageKey = JSON.stringify(image)

  useEffect(() => {
    if (typeof navigator.canShare !== 'function' || typeof navigator.share !== 'function') return
    let alive = true
    setFile(null)
    buildCompositionImage(JSON.parse(imageKey) as CompositionImageData, logoUrl)
      .then((f) => { if (alive && canShareFile(f)) setFile(f) })
      .catch(() => {}) // le lien texte reste affiché
    return () => { alive = false }
  }, [imageKey, logoUrl])

  if (!file) {
    return (
      <a href={whatsappUrl(message)} target="_blank" rel="noreferrer" className={buttonClass('whatsapp', true)}>
        WhatsApp
      </a>
    )
  }
  return (
    <button type="button" className={buttonClass('whatsapp', true)}
      title="Partager l’image de la compo" onClick={() => void shareCompositionImage(file, message)}>
      WhatsApp
    </button>
  )
}
