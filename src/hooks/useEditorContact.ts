import { useEffect, useState, useSyncExternalStore } from 'react'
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

/**
 * L'utilisateur connecté est-il l'éditeur (administrateur principal) ? Vrai dans TOUS ses groupes,
 * même ceux où il n'est qu'un admin ordinaire (migration 054, is_app_editor()).
 * `fallback` = règle locale au groupe, utilisée pendant le chargement ou si la migration 054 manque.
 */
export function useIsAppEditor(fallback: boolean) {
  const [editor, setEditor] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    Promise.resolve(supabase.rpc('is_app_editor'))
      .then(({ data, error }) => { if (alive && !error) setEditor(Boolean(data)) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  return editor ?? fallback
}
