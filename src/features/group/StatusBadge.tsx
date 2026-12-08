import { Badge, type Tone } from '@/components/ui/basics'
import { statusLabel, type EffectiveStatus } from '@/domain/availability'

const tones: Record<EffectiveStatus, Tone> = {
  available: 'emerald',
  unavailable: 'rose',
  injured: 'amber',
  long_absent: 'amber',
  none: 'slate',
}

export function StatusBadge({ status, past = false }: { status: EffectiveStatus; past?: boolean }) {
  return <Badge tone={tones[status]}>{statusLabel(status, past)}</Badge>
}
