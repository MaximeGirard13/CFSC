import { useState } from 'react'
import { Tabs } from '@/components/ui/Tabs'
import { GdprPanel } from './GdprPanel'
import { NotificationPrefs } from './NotificationPrefs'
import { ProfileForm } from './ProfileForm'
import { SecurityPanel } from './SecurityPanel'

const tabs = [
  { id: 'profile', label: 'Profil' },
  { id: 'security', label: 'Sécurité' },
  { id: 'gdpr', label: 'Données & RGPD' },
] as const

export default function ProfileScreen() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('profile')
  return (
    <>
      <h1 className="text-xl font-black">Mon compte</h1>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'profile' && (
        <>
          <ProfileForm />
          <NotificationPrefs />
        </>
      )}
      {tab === 'security' && <SecurityPanel />}
      {tab === 'gdpr' && <GdprPanel />}
    </>
  )
}
