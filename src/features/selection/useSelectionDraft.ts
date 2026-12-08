import { useMemo, useState } from 'react'
import { sameDraft, withoutAbsent, type Draft } from '@/domain/selection'

/** Brouillon local de l'admin, tant qu'il n'est pas enregistré */
export function useSelectionDraft(published: Draft, absentIds: Set<string>) {
  const [edited, setEdited] = useState<Draft | null>(null)
  const draft = useMemo(
    () => withoutAbsent(edited ?? published, absentIds),
    [edited, published, absentIds],
  )
  return {
    draft,
    dirty: edited !== null && !sameDraft(draft, published),
    apply: (change: (current: Draft) => Draft) => setEdited(change(draft)),
    reset: () => setEdited(null),
  }
}
