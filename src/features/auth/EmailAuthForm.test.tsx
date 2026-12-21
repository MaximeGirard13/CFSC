// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { EmailAuthForm } from './EmailAuthForm'

const auth = vi.hoisted(() => ({
  signUp: vi.fn(), signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn(), verifyOtp: vi.fn(), resend: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({
  supabase: { auth },
  errorMessage: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}))
vi.mock('@/lib/passwordPolicy', () => ({ newPasswordError: async () => null }))

const user = userEvent.setup()
const email = 'joueur@entreprise.fr'
const show = () => render(<ToastProvider><EmailAuthForm /></ToastProvider>)
const button = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  for (const fn of Object.values(auth)) fn.mockReset().mockResolvedValue({ data: {}, error: null })
})
afterEach(cleanup)

describe('EmailAuthForm', () => {
  it('inscription : le code reçu par email confirme le compte', async () => {
    show()
    await user.click(button('Créer un compte'))
    await user.type(screen.getByLabelText('Email'), email)
    await user.type(screen.getByLabelText('Mot de passe'), 'Classico-2026-Foot!')
    await user.click(button('Créer mon compte'))
    // Espace collé avec le code : ignoré
    await user.type(await screen.findByLabelText('Code reçu par email'), '123 456')
    await user.click(button('Valider le code'))
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: '123456', type: 'email' })
  })

  it('connexion sans confirmation : ouvre la saisie du code, avec renvoi possible', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {}, error: { message: 'Email not confirmed', code: 'email_not_confirmed' },
    })
    show()
    await user.type(screen.getByLabelText('Email'), email)
    await user.type(screen.getByLabelText('Mot de passe'), 'peu importe')
    await user.click(button('Se connecter'))
    expect(await screen.findByLabelText('Code reçu par email')).toBeTruthy()
    await user.click(button('Renvoyer l’email'))
    expect(auth.resend).toHaveBeenCalledWith(expect.objectContaining({ type: 'signup', email }))
  })

  it('mot de passe oublié : code de récupération, erreur en français', async () => {
    auth.verifyOtp.mockResolvedValue({ data: {}, error: { message: 'Token has expired or is invalid', code: 'otp_expired' } })
    show()
    await user.click(button('Mot de passe oublié ?'))
    await user.type(screen.getByLabelText('Email'), email)
    await user.click(button('Recevoir un code'))
    await user.type(await screen.findByLabelText('Code reçu par email'), '12345678')
    await user.click(button('Valider le code'))
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email, token: '12345678', type: 'recovery' })
    expect(await screen.findByText(/Code incorrect ou expiré/)).toBeTruthy()
  })
})
