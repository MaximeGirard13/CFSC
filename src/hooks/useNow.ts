import { useEffect, useState } from 'react'

/** Horloge rafraîchie périodiquement (ouvertures de dispos, coup d'envoi) */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}
