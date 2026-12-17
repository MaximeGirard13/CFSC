import { useSearchParams } from 'react-router'
import { Tabs } from '@/components/ui/Tabs'
import { MemberList } from '@/features/group/MemberList'
import { GdprDashboard } from './GdprDashboard'
import { GroupSettings } from './GroupSettings'
import { InvitePanel } from './InvitePanel'
import { MatchAdmin } from './MatchAdmin'
import { Participations } from './Participations'
import { SchemaWarning } from './SchemaWarning'

const tabs = [
  { id: 'match', label: 'Match & dispos' },
  { id: 'settings', label: 'Réglages' },
  { id: 'members', label: 'Membres' },
  { id: 'participations', label: 'Participations' },
  { id: 'gdpr', label: 'RGPD' },
] as const

type Tab = (typeof tabs)[number]['id']

/** Onglet dans l'adresse (?onglet=match…) : le bandeau du haut ne s'affiche que dans Match & dispos */
export const ADMIN_TAB_PARAM = 'onglet'

export default function AdminScreen() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = tabs.find((t) => t.id === params.get(ADMIN_TAB_PARAM))?.id ?? 'match'
  const setTab = (id: Tab) => setParams((p) => {
    p.set(ADMIN_TAB_PARAM, id)
    return p
  }, { replace: true })
  return (
    <>
      <h1 className="text-xl font-black">Administration</h1>
      <SchemaWarning />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'members' && (
        <>
          <InvitePanel />
          <MemberList />
        </>
      )}
      {tab === 'match' && <MatchAdmin />}
      {tab === 'participations' && <Participations />}
      {tab === 'gdpr' && <GdprDashboard />}
      {tab === 'settings' && <GroupSettings />}
    </>
  )
}
