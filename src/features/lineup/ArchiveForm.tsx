import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/components/ui/Toast'
import { ScoreInputs, toScore } from '@/features/history/ScoreInputs'

export function ArchiveForm({ onClose, onArchive }: {
  onClose: () => void; onArchive: (turquoise: number | null, noire: number | null) => Promise<unknown>
}) {
  const [score, setScore] = useState({ turquoise: '', noire: '' })
  const { busy, run } = useAction()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const ok = await run(() => onArchive(toScore(score.turquoise), toScore(score.noire)), 'Match archivé')
    if (ok) onClose()
  }

  return (
    <Modal title="Archiver le match" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-400">Score facultatif, modifiable ensuite dans l’Historique.</p>
        <ScoreInputs value={score} onChange={setScore} />
        <Button type="submit" disabled={busy} className="w-full">Archiver</Button>
      </form>
    </Modal>
  )
}
