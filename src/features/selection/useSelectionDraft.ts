import { useMemo, useState } from 'react'
import { sameDraft, withoutAbsent, type Draft } from '@/domain/selection'

/**
 * Sélection en cours d'édition par l'admin.
 * Point de départ : le brouillon enregistré s'il existe, sinon la version publiée.
 */
export function useSelectionDraft(base: Draft, absentIds: Set<string>) {
  const [edited, setEdited] = useState<Draft | null>(null)
  const draft = useMemo(
    () => withoutAbsent(edited ?? base, absentIds),
    [edited, base, absentIds],
  )
  return {
    draft,
    dirty: edited !== null && !sameDraft(draft, base),
    apply: (change: (current: Draft) => Draft) => setEdited(change(draft)),
    reset: () => setEdited(null),
  }
}
