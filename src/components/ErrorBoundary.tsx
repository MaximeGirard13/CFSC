import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isStaleAssetError, reloadFresh, tryAutoRecover } from '@/lib/appRecovery'

interface State { error: Error | null; recovering: boolean }

/** Dernier filet : au lieu d'une page noire, un message et un bouton pour recharger l'appli */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, recovering: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur d’affichage', error, info.componentStack)
    // Version périmée après une mise à jour : on recharge tout seul, une fois
    if (isStaleAssetError(error) && tryAutoRecover()) this.setState({ recovering: true })
  }

  render() {
    const { error, recovering } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-sm space-y-4 p-8 text-center text-slate-100">
        <p className="text-lg font-bold">
          {recovering ? 'Mise à jour de l’appli…' : 'Oups, l’appli a eu un souci d’affichage.'}
        </p>
        {!recovering && (
          <>
            <p className="text-sm text-slate-400">
              Recharge-la : la dernière version sera téléchargée. Tes données ne sont pas perdues.
            </p>
            {/* Détail technique, utile si tu envoies une capture d'écran */}
            <p className="break-words text-xs text-slate-500">Détail : {error.message || String(error)}</p>
            <button type="button" onClick={() => void reloadFresh()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950">
              Recharger l’appli
            </button>
          </>
        )}
      </div>
    )
  }
}
