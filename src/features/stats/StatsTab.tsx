import { Activity, LineChart, RefreshCw, Trophy, Unplug } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Button, Card, EmptyState, Spinner } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatTime } from '@/domain/weeks'
import { useFootbar } from '@/hooks/useFootbar'
import { completeFootbarAuth, disconnectFootbar, footbarConfigured, startFootbarAuth } from '@/services/footbar'
import { MatchDashboard } from './MatchDashboard'
import { RecordsGrid } from './RecordsGrid'
import { TrendChart } from './TrendChart'

export default function StatsTab() {
  const { week, timezone, me } = useApp()
  const match = week.match
  const footbar = useFootbar(match?.id)
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const handled = useRef(false)

  // Retour de la page de consentement Footbar : on finalise la connexion, puis on nettoie l'adresse
  useEffect(() => {
    if (handled.current || !params.get('code')) return
    handled.current = true
    void run(() => completeFootbarAuth(params), 'Compte Footbar connecté').then(async (done) => {
      void navigate('/stats', { replace: true })
      if (done) await footbar.reload()
    })
  }, [params, run, navigate, footbar])

  if (footbar.connected === null) return <Spinner />

  const attribution = (
    <p className="text-center text-xs font-semibold text-slate-400">stats powered by Footbar</p>
  )

  if (!footbar.connected) {
    return (
      <Card title={<><Activity className="size-5 text-emerald-400" /> Mes stats Footbar</>}>
        <p className="text-sm text-slate-300">
          Connecte ton compte Footbar pour retrouver ici la séance de chaque match : distance, vitesse max, sprints,
          charge… Tes stats ne sont visibles que par toi.
        </p>
        {footbarConfigured() ? (
          <Button className="mt-3 w-full" disabled={busy} onClick={() => void run(startFootbarAuth)}>
            Connecter mon compte Footbar
          </Button>
        ) : (
          <p className="mt-3 rounded-xl bg-slate-800 p-3 text-xs text-slate-400">
            La connexion à Footbar n’est pas encore configurée.
            {me.is_admin && ' Les étapes sont dans le guide de mise en place (DEPLOY.md, partie Footbar).'}
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Tu autorises l’appli à lire tes séances Footbar. Tu peux te déconnecter à tout moment : tes stats importées
          sont alors supprimées.
        </p>
        <div className="mt-3">{attribution}</div>
      </Card>
    )
  }

  const disconnect = async () => {
    if (!(await confirm({
      title: 'Déconnecter Footbar ?',
      message: 'Les stats importées depuis Footbar seront supprimées de l’appli.',
      warning: 'C’est irréversible.',
      confirmLabel: 'Déconnecter',
    }))) return
    void run(async () => {
      await disconnectFootbar()
      await footbar.reload()
    }, 'Footbar déconnecté, stats supprimées')
  }

  const totalKm = (footbar.history.reduce((sum, s) => sum + (s.distance ?? 0), 0) / 1000)
    .toLocaleString('fr-FR', { maximumFractionDigits: 1 })

  return (
    <>
      {!match ? (
        <EmptyState>Aucun match cette semaine.</EmptyState>
      ) : (
        <Card title={<><Activity className="size-5 text-emerald-400" /> Ma séance du match</>}
          action={
            <Button small variant="secondary" disabled={busy} onClick={() => void run(footbar.sync)}>
              <RefreshCw className="size-4" /> Actualiser
            </Button>
          }>
          {footbar.session ? (
            <>
              <p className="mb-3 text-xs text-slate-400">
                Séance Footbar de {formatTime(footbar.session.start_date, timezone)} à{' '}
                {formatTime(footbar.session.stop_date, timezone)}
                {footbar.session.title ? ` · ${footbar.session.title}` : ''}
              </p>
              <MatchDashboard session={footbar.session} history={footbar.history} />
            </>
          ) : (
            <p className="text-sm text-slate-300">
              {!footbar.searched && 'Touche « Actualiser » pour aller chercher ta séance de ce match.'}
              {footbar.searched && footbar.outcome.throttled &&
                'Une recherche vient d’être faite : patiente environ 2 minutes avant de réessayer.'}
              {footbar.searched && !footbar.outcome.throttled && footbar.outcome.seen === 0 &&
                'Footbar ne renvoie aucune séance autour de l’heure de ce match. Synchronise ton capteur dans l’appli Footbar, puis touche « Actualiser ».'}
              {footbar.searched && !footbar.outcome.throttled && (footbar.outcome.seen ?? 0) > 0 &&
                `Footbar a renvoyé ${footbar.outcome.seen} séance(s) autour du match, mais aucune ne recoupe son horaire.`}
            </p>
          )}
          <div className="mt-3">{attribution}</div>
        </Card>
      )}
      {footbar.history.length >= 2 && (
        <Card title={<><LineChart className="size-5 text-emerald-400" /> Ma progression</>}
          subtitle={`${footbar.history.length} séances · ${totalKm} km parcourus au total`}>
          <TrendChart history={footbar.history} timezone={timezone} currentId={footbar.session?.id} />
        </Card>
      )}
      {footbar.history.length >= 1 && (
        <Card title={<><Trophy className="size-5 text-amber-300" /> Mes records</>}>
          <RecordsGrid history={footbar.history} timezone={timezone} />
        </Card>
      )}
      <Button variant="ghost" className="w-full" disabled={busy} onClick={disconnect}>
        <Unplug className="size-4" /> Déconnecter Footbar et supprimer mes stats
      </Button>
      {confirmDialog}
    </>
  )
}
