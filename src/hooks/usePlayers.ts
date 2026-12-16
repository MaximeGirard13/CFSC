import { useMemo } from 'react'
import { avatarIdentity } from '@/domain/initials'
import { guestName, isGuest, type SlotKey } from '@/domain/selection'
import { supabase, unwrap } from '@/lib/supabase'
import { useAvatarUrls } from './useAvatarUrls'
import type { DirectoryRow, FormerPlayerRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export const displayName = (p: Pick<DirectoryRow, 'first_name' | 'nickname'>) =>
  p.nickname || p.first_name

export function usePlayers(groupId: string) {
  const query = useRealtimeQuery<DirectoryRow[]>(
    `players:${groupId}`,
    () => unwrap(supabase.from('players_directory').select('*').eq('group_id', groupId).order('first_name')),
    ['groups', 'players'],
  )
  // Joueurs partis ou retirés : leur prénom reste affiché dans les matchs passés (migration 056)
  const former = useRealtimeQuery<FormerPlayerRow[]>(
    `former-players:${groupId}`,
    () => unwrap(supabase.from('former_players').select('id, group_id, first_name').eq('group_id', groupId)),
    ['players'],
  )
  const formerNames = useMemo(() => new Map((former.data ?? []).map((p) => [p.id, p.first_name])), [former.data])
  const players = useMemo(() => query.data ?? [], [query.data])
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])
  const avatarUrls = useAvatarUrls(useMemo(() => players.map((p) => p.avatar_path), [players]))
  /** Adresse de la photo d'un joueur (undefined s'il n'en a pas) */
  const avatarOf = (id: string) => {
    const path = byId.get(id)?.avatar_path
    return path ? avatarUrls.get(path) : undefined
  }

  /** Photo d'un sélectionné : jamais pour un invité */
  const photoOf = (key: SlotKey) => (isGuest(key) ? undefined : avatarOf(key))

  /** Vrai si ce sélectionné est le président (couronne sur sa photo) */
  const isPresident = (key: SlotKey) => !isGuest(key) && Boolean(byId.get(key)?.is_president)

  /** Pastille d'un joueur ou invité : photo, sinon initiales, sinon neutre (+ couronne) */
  const avatarInfo = (key: SlotKey) => avatarIdentity(key, byId.get(key), photoOf(key))

  /** Nom affiché d'un sélectionné (joueur ou invité) */
  const nameOf = (key: SlotKey) => {
    if (isGuest(key)) return `${guestName(key)} (invité)`
    const player = byId.get(key)
    return player ? displayName(player) : formerNames.get(key) ?? 'Ancien joueur'
  }

  /**
   * Nom d'un joueur figé dans l'historique (équipes, votants, auteur) : toujours son
   * surnom actuel s'il est encore là, son prénom s'il est parti, sinon le nom enregistré
   * à l'archivage (invité, joueur anonymisé).
   */
  const currentName = (key: string | null, saved: string) => {
    if (!key || isGuest(key)) return saved
    const player = byId.get(key)
    return player ? displayName(player) : formerNames.get(key) ?? saved
  }

  return { ...query, players, byId, nameOf, currentName, avatarOf, photoOf, isPresident, avatarInfo }
}
