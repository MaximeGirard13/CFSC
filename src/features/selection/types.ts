import type { EffectiveStatus } from '@/domain/availability'
import type { Draft } from '@/domain/selection'

export type SelectionProps = {
  draft: Draft
  editable: boolean
  apply: (change: (current: Draft) => Draft) => void
  statusOf: (playerId: string) => EffectiveStatus
}
