// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import '@/test/dialog'
import { useConfirm } from './ConfirmDialog'

const user = userEvent.setup()

function Demo() {
  const [confirm, dialog] = useConfirm()
  const [answer, setAnswer] = useState('')
  const ask = async () => setAnswer(String(await confirm({
    title: 'Supprimer la compo ?', message: 'La compo « Test » sera supprimée.', warning: 'C’est irréversible.',
    confirmLabel: 'Supprimer',
  })))
  return (
    <>
      <button type="button" onClick={() => void ask()}>Poubelle</button>
      <output>{answer}</output>
      {dialog}
    </>
  )
}

const open = async () => {
  render(<Demo />)
  await user.click(screen.getByRole('button', { name: 'Poubelle' }))
  return screen.getByRole('alertdialog', { name: 'Supprimer la compo ?' })
}
const answer = () => screen.getByRole('status').textContent

afterEach(cleanup)

describe('Boîte de confirmation', () => {
  it('décrit l’action et place le focus sur « Annuler »', async () => {
    const dialog = await open()
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.getElementById(dialog.getAttribute('aria-describedby')!)?.textContent)
      .toContain('C’est irréversible.')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Annuler' }))
  })

  it('confirme avec le bouton d’action, puis rend le focus au bouton d’origine', async () => {
    await open()
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(answer()).toBe('true'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Poubelle' }))
  })

  it('annule avec « Annuler »', async () => {
    await open()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(answer()).toBe('false'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('annule avec Échap', async () => {
    const dialog = await open()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(answer()).toBe('false'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('annule d’un clic sur le fond, mais pas d’un clic dans la boîte', async () => {
    const dialog = await open()
    await user.click(screen.getByRole('heading', { name: 'Supprimer la compo ?' }))
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    fireEvent.click(dialog)
    await waitFor(() => expect(answer()).toBe('false'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})
