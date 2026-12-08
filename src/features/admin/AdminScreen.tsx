import { useState } from 'react'
import { Tabs } from '@/components/ui/Tabs'
import { MemberList } from '@/features/group/MemberList'
import { BulkImport } from './BulkImport'
import { EmailBroadcast } from './EmailBroadcast'
import { GdprDashboard } from './GdprDashboard'
import { GroupSettings } from './GroupSettings'
import { InvitePanel } from './InvitePanel'
import { MatchAdmin } from './MatchAdmin'
import { RequestsAdmin } from './RequestsAdmin'

const tabs = [
  { id: 'members', label: 'Membres' },
  { id: 'match', label: 'Match & dispos' },
  { id: 'requests', label: 'Demandes' },
  { id: 'gdpr', label: 'RGPD' },
  { id: 'settings', label: 'Réglages' },
] as const

export default function AdminScreen() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('members')
  return (
    <>
      <h1 className="text-xl font-black">Administration</h1>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'members' && (
        <>
          <InvitePanel />
          <BulkImport />
          <MemberList />
          <EmailBroadcast />
        </>
      )}
      {tab === 'match' && <MatchAdmin />}
      {tab === 'requests' && <RequestsAdmin />}
      {tab === 'gdpr' && <GdprDashboard />}
      {tab === 'settings' && <GroupSettings />}
    </>
  )
}
