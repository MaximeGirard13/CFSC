import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '@/lib/supabase'

// Adresse publique de l'éditeur, partagée par toute l'appli (pied de page, mentions légales, compte).
// undefined = en cours de chargement, null = pas encore renseignée.
let email: string | null | undefined
let pending: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(value: string | null) {
  email = value
  listeners.forEach((l) => l())
}

/** Recharge l'adresse (après modification dans les réglages du groupe) */
export function refreshEditorContact() {
  pending = Promise.resolve(supabase.rpc('editor_contact_email'))
    .then(({ data, error }) => set(error ? (email ?? null) : (data ?? null)))
    .catch(() => set(email ?? null))
  return pending
}

/** Pour les tests */
export function resetEditorContact(value?: string | null) {
  email = value
  pending = value === undefined ? null : Promise.resolve()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useEditorContact() {
  useEffect(() => {
    if (!pending) void refreshEditorContact()
  }, [])
  return useSyncExternalStore(subscribe, () => email)
}
