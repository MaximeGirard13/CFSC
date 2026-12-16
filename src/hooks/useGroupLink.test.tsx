// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGroupLink } from './useGroupLink'

const A = 'aaaaaaaa-0000-4000-8000-00000000000a'
const B = 'bbbbbbbb-0000-4000-8000-00000000000b'
const GONE = 'cccccccc-0000-4000-8000-00000000000c'
const M = '30303030-0000-4000-8000-000000000030'

function Probe({ session }: { session: Parameters<typeof useGroupLink>[0] }) {
  useGroupLink(session)
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}

const setup = (url: string, loading = false) => {
  const session = { loading, group: { id: A }, groups: [{ id: A }, { id: B }], selectGroup: vi.fn() }
  render(<MemoryRouter initialEntries={[url]}><Probe session={session} /></MemoryRouter>)
  return session
}

afterEach(cleanup)

describe('lien vers un groupe (notification touchée)', () => {
  it('ouvre le groupe de la notification et garde le match dans l’adresse', async () => {
    const session = setup(`/dispos?match=${M}&group=${B}`)
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe(`/dispos?match=${M}`))
    expect(session.selectGroup).toHaveBeenCalledWith(B)
  })

  it('groupe déjà ouvert : rien ne change à part l’adresse', async () => {
    const session = setup(`/compos?group=${A}`)
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/compos'))
    expect(session.selectGroup).not.toHaveBeenCalled()
  })

  it('groupe quitté ou supprimé : on reste sur le groupe actuel', async () => {
    const session = setup(`/?group=${GONE}`)
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/'))
    expect(session.selectGroup).not.toHaveBeenCalled()
  })

  it('attend la liste des groupes avant de choisir', async () => {
    const session = setup(`/les-10?group=${B}`, true)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByTestId('url').textContent).toBe(`/les-10?group=${B}`)
    expect(session.selectGroup).not.toHaveBeenCalled()
  })
})
