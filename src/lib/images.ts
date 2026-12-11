// Préparation des images avant envoi : recadrage carré, réduction et conversion en JPEG léger

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

/** Recadre au centre en carré de `size` pixels et renvoie un JPEG (≈ 20 à 60 Ko) */
export async function squareJpeg(file: File, size: number, quality = 0.85): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Choisis une image (JPEG, PNG ou WebP).')
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Image trop lourde (15 Mo maximum).')

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('Image illisible. Essaie un fichier JPEG ou PNG.')
  })
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Traitement d’image indisponible sur cet appareil.')
  context.fillStyle = '#ffffff' // fond des PNG transparents
  context.fillRect(0, 0, size, size)
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
  bitmap.close()

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Conversion impossible.'))), 'image/jpeg', quality),
  )
}
