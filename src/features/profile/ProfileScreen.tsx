import { useState } from 'react'
import { EditorContactDetails } from '@/components/layout/EditorContact'
import { Card } from '@/components/ui/basics'
import { HelpToggle } from '@/components/ui/HelpToggle'
import { Tabs } from '@/components/ui/Tabs'
import { useApp } from '@/context/AppContext'
import { DeleteGroupCard } from './DeleteGroupCard'
import { GdprPanel } from './GdprPanel'
import { LeaveGroupCard } from './LeaveGroupCard'
import { NotificationPrefs } from './NotificationPrefs'
import { PresidentCard } from './PresidentCard'
import { ProfileForm } from './ProfileForm'
import { SecurityPanel } from './SecurityPanel'

const tabs = [
  { id: 'profile', label: 'Profil' },
  { id: 'security', label: 'Sécurité' },
  { id: 'gdpr', label: 'Données & RGPD' },
] as const

/** Moyen de contacter l'éditeur de l'appli (question, bug, demande sur tes données) */
export function ContactEditorCard() {
  const { me } = useApp()
  return (
    <Card title="Contacter l’éditeur">
      <p className="mb-2 text-sm text-slate-300">
        Une question, un bug, une idée ou une demande sur tes données personnelles ? Écris à l’éditeur de l’application :
      </p>
      <p className="text-sm"><EditorContactDetails isAdmin={me.is_admin} /></p>
    </Card>
  )
}

export default function ProfileScreen() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('profile')
  return (
    <>
      <h1 className="text-xl font-black">Mon compte</h1>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'profile' && (
        <>
          <HelpToggle label="Un seul profil pour tous tes groupes">
            <p>
              Ton profil est commun à tous tes groupes : une modification s’applique partout (photo, prénom, nom,
              surnom, date de naissance, poste, téléphone, adresse, blessure, absence longue durée et consentements).
            </p>
            <p>
              Restent propres à chaque groupe : les notifications, ton rôle (admin, président), tes disponibilités,
              tes sélections et tes votes.
            </p>
            <p>
              Un administrateur qui corrige ta fiche (prénom, nom, surnom, poste, date de naissance, absence) la
              corrige aussi dans tous tes groupes.
            </p>
          </HelpToggle>
          <ProfileForm />
          <PresidentCard />
          <NotificationPrefs />
          <ContactEditorCard />
        </>
      )}
      {tab === 'security' && <SecurityPanel />}
      {tab === 'gdpr' && (
        <>
          <GdprPanel />
          <LeaveGroupCard />
          <DeleteGroupCard />
          <ContactEditorCard />
        </>
      )}
    </>
  )
}
