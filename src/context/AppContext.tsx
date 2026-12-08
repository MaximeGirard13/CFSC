import { createContext, useContext, type ReactNode } from 'react'
import { useMatchWeek } from '@/hooks/useMatchWeek'
import { usePlayers } from '@/hooks/usePlayers'
import type { GroupRow, PlayerRow } from '@/types/database.types'

type Props = {
  me: PlayerRow
  group: GroupRow
  groups: GroupRow[]
  selectGroup: (id: string) => void
  refreshSession: () => Promise<void>
}

function useAppValue(props: Props) {
  const roster = usePlayers(props.group.id)
  const week = useMatchWeek(props.group)
  return { ...props, roster, week, timezone: props.group.timezone }
}

const AppContext = createContext<ReturnType<typeof useAppValue> | null>(null)

/** Données partagées par tous les écrans d'un membre validé */
export function AppProvider({ children, ...props }: Props & { children: ReactNode }) {
  return <AppContext value={useAppValue(props)}>{children}</AppContext>
}

export function useApp() {
  const value = useContext(AppContext)
  if (!value) throw new Error('useApp doit être utilisé dans AppProvider')
  return value
}
