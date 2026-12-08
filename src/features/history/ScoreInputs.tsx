import { Field, Input } from '@/components/ui/forms'

export type ScoreDraft = { turquoise: string; noire: string }

export const toScore = (value: string) => (value === '' ? null : Number(value))

export function ScoreInputs({ value, onChange }: { value: ScoreDraft; onChange: (v: ScoreDraft) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {(['turquoise', 'noire'] as const).map((side) => (
        <Field key={side} label={side === 'turquoise' ? 'Turquoises' : 'Noires'}>
          <Input type="number" inputMode="numeric" min={0} max={99} value={value[side]}
            onChange={(e) => onChange({ ...value, [side]: e.target.value })} />
        </Field>
      ))}
    </div>
  )
}
