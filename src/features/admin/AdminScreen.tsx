import { useSearchParams } from 'react-router'
import { Tabs } from '@/components/ui/Tabs'
import { MemberList } from '@/features/group/MemberList'
import { DeleteGroupCard } from '@/features/profile/DeleteGroupCard'
import { BulkImport } from './BulkImport'
import { GdprDashboard } from './GdprDashboard'
import { GroupSettings } from './GroupSettings'
import { InvitePanel } from './InvitePanel'
import { MatchAdmin } from './MatchAdmin'

const tabs = [
  { id: 'match', label: 'Match & dispos' },
  { id: 'settings', label: 'Réglages' },
  { id: 'members', label: 'Membres' },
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
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'members' && (
        <>
          <InvitePanel />
          <BulkImport />
          <MemberList />
        </>
      )}
      {tab === 'match' && <MatchAdmin />}
      {tab === 'gdpr' && <GdprDashboard />}
      {tab === 'settings' && (
        <>
          <GroupSettings />
          {/* Tout en bas : visible du seul administrateur principal (et du président s'il est admin) */}
          <DeleteGroupCard />
        </>
      )}
    </>
  )
}
