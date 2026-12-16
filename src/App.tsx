import { lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router'
import { AppShell } from '@/components/layout/AppShell'
import { Button, Spinner } from '@/components/ui/basics'
import { ToastProvider } from '@/components/ui/Toast'
import { AppProvider } from '@/context/AppContext'
import { AccessRequestScreen } from '@/features/auth/AccessRequestScreen'
import { saveInviteCode } from '@/features/auth/invite'
import { LoginScreen } from '@/features/auth/LoginScreen'
import { NewPasswordScreen } from '@/features/auth/NewPasswordScreen'
import { PrivacyPage } from '@/features/auth/PrivacyPage'
import { LegalPage } from '@/features/auth/LegalPage'
import { AvailabilityTab } from '@/features/availability/AvailabilityTab'
import { GroupTab } from '@/features/group/GroupTab'
import { SelectionTab } from '@/features/selection/SelectionTab'
import { useAuth } from '@/hooks/useAuth'
import { useCurrentGroup } from '@/hooks/useCurrentGroup'
import { useGroupLink } from '@/hooks/useGroupLink'

const LineupTab = lazy(() => import('@/features/lineup/LineupTab'))
const HistoryTab = lazy(() => import('@/features/history/HistoryTab'))
const StatsTab = lazy(() => import('@/features/stats/StatsTab'))
const RouteWeatherTab = lazy(() => import('@/features/route-weather/RouteWeatherTab'))
const ProfileScreen = lazy(() => import('@/features/profile/ProfileScreen'))
const AdminScreen = lazy(() => import('@/features/admin/AdminScreen'))

function JoinRoute() {
  const { code } = useParams()
  if (code) saveInviteCode(code)
  return <Navigate to="/" replace />
}

function Member({ userId, email }: { userId: string; email: string }) {
  const session = useCurrentGroup(userId)
  // Notification d'un autre groupe touchée : on ouvre ce groupe
  useGroupLink(session)
  if (session.loading) return <Spinner label="Ouverture du vestiaire…" />
  if (session.error && !session.data) {
    return (
      <div className="space-y-3 p-8 text-center">
        <p role="alert" className="text-sm text-rose-300">{session.error}</p>
        <Button onClick={() => void session.refresh()}>Réessayer</Button>
      </div>
    )
  }
  if (!session.me || !session.group) {
    return (
      <AccessRequestScreen request={session.request} email={email}
        onJoined={async (groupId) => { session.selectGroup(groupId); await session.refresh() }} />
    )
  }

  return (
    <AppProvider key={session.group.id} me={session.me} group={session.group} groups={session.groups}
      selectGroup={session.selectGroup} refreshSession={session.refresh}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<GroupTab />} />
          <Route path="dispos" element={<AvailabilityTab />} />
          <Route path="les-10" element={<SelectionTab />} />
          <Route path="compos" element={<LineupTab />} />
          <Route path="historique" element={<HistoryTab />} />
          <Route path="stats" element={<StatsTab />} />
          <Route path="trajet" element={<RouteWeatherTab />} />
          <Route path="compte" element={<ProfileScreen />} />
          <Route path="admin" element={session.me.is_admin ? <AdminScreen /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppProvider>
  )
}

function Root() {
  const auth = useAuth()
  if (auth.loading) return <Spinner />
  if (!auth.session) return <LoginScreen />
  if (auth.recovery) return <NewPasswordScreen onDone={auth.endRecovery} />
  const { id, email = '' } = auth.session.user
  return <Member key={id} userId={id} email={email} />
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="join/:code" element={<JoinRoute />} />
          <Route path="confidentialite" element={<PrivacyPage />} />
          <Route path="mentions-legales" element={<LegalPage />} />
          <Route path="*" element={<Root />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  )
}
