// Types du schéma Supabase (voir supabase/migrations)

export type PlayerPosition = 'Gardien' | 'Défenseur' | 'Milieu' | 'Attaquant' | 'Polyvalent'
export type AvailabilityStatus = 'available' | 'unavailable'
export type AvailabilityMode = 'default' | 'all' | 'players'
export type RequestStatus = 'pending' | 'approved' | 'rejected'
export type SlotType = 'starter' | 'substitute'
export type NotificationType =
  | 'match_rescheduled' | 'selection_published' | 'composition_final' | 'availability_opened'
  /** Suppression du groupe prévue ou annulée (migration 052) : toujours envoyée, pas de réglage */
  | 'group_deletion'
  /** Un membre a quitté le groupe (migration 055) : envoyée aux admins seulement, réglable (062) */
  | 'member_left'
  /** Quelqu'un a rejoint le groupe (migration 057) : envoyée aux admins, réglable dans Mon compte */
  | 'member_joined'
  /** Un administrateur a modifié ma fiche (migration 060) : envoyée au membre seul, réglable (062) */
  | 'profile_edited'
  /** Les 10 refermés après un remplacement : les joueurs du match revotent pour la compo (migration 062) */
  | 'composition_revote'
  /** Match terminé avec des compos, pas encore archivé : rappel aux admins, une fois (migration 064) */
  | 'archive_reminder'
/** Notifications que chacun peut couper dans Mon compte : toutes sauf la suppression du groupe (information obligatoire) */
export type ConfigurableNotification = Exclude<NotificationType, 'group_deletion'>
/** Clé absente = activée (anciennes fiches) */
export type NotificationPrefs = Partial<Record<ConfigurableNotification, { push: boolean; email: boolean }>>
export type SnapshotItem = { key: string; name: string }

/** Valeurs par défaut d'un match de la semaine (jour ISO 1-7, heure HH:MM) */
export type MatchSlot = {
  weekday: number; kickoff: string; duration_min: number
  /** Ouverture automatique des dispos de ce match (migration 039) */
  open_days_before: number; open_time: string
  /** Vote « Homme du match » par défaut pour ce match (migration 040) */
  mvp_vote?: boolean
}

export type GroupRow = {
  id: string; name: string; slug: string; logo_url: string | null
  venue_name: string; venue_address: string; venue_lat: number; venue_lon: number
  match_weekday: number; default_kickoff: string; match_duration_min: number
  max_matches_per_week: number; mvp_vote_enabled: boolean
  /** Valeurs par défaut des matchs 2 et 3 de la semaine (migration 038) */
  extra_matches?: MatchSlot[]
  default_open_weekday: number; default_open_time: string; open_days_before: number; video_share_url: string | null
  /** Abréviation du club, pour le titre « Président CSC » (migration 041) */
  short_name?: string | null
  invite_code: string; timezone: string; is_default: boolean; roster_version: number; created_at: string
  /** Suppression prévue (migration 052) : groupe gelé jusqu'à deletion_scheduled_for, puis effacé */
  deletion_requested_at?: string | null; deletion_scheduled_for?: string | null; deletion_requested_by?: string | null
}

export type DirectoryRow = {
  id: string; group_id: string; first_name: string; last_name: string | null; nickname: string | null
  avatar_path: string | null
  position: PlayerPosition; birth_date: string | null
  is_admin: boolean; is_protected_default: boolean
  is_long_absent: boolean; long_absent_since: string | null; long_absent_until: string | null
  is_injured: boolean; injured_since: string | null; injured_until: string | null
  email: string | null; has_account: boolean
  /** Président du club : une seule personne par groupe (migration 041) */
  is_president?: boolean
}

export type FormerPlayerRow = { id: string; group_id: string; first_name: string }

export type PlayerRow = Omit<DirectoryRow, 'has_account'> & {
  user_id: string | null; phone: string | null
  home_address: string | null; home_lat: number | null; home_lon: number | null
  share_contact_with_group: boolean; allow_external_geocoding: boolean
  notification_prefs: NotificationPrefs; notifications_read_at: string
  gdpr_consent_at: string | null; anonymized_at: string | null
  deleted_at: string | null; deleted_reason: string | null
  created_at: string; updated_at: string
}

export type AccountRequestRow = {
  id: string; group_id: string; user_id: string; email: string; first_name: string; last_name: string | null
  nickname: string | null; birth_date: string | null; position: PlayerPosition
  gdpr_consent_at: string | null; status: RequestStatus
  reviewed_by: string | null; reviewed_at: string | null; player_id: string | null; created_at: string
}

export type MatchRow = {
  id: string; group_id: string; week_key: string; scheduled_at: string; duration_min: number
  availability_mode: AvailabilityMode; availability_opens_at: string | null
  cancelled_at: string | null; availability_announced_at: string | null; availability_notified_ids: string[]; availability_opens_custom: boolean
  availability_reminded_at: string | null; created_at: string
  /** Rang du match dans la semaine : 1, 2 ou 3 (migration 039) */
  slot?: number
  /** Vote « Homme du match » : null = valeur par défaut du rang (migration 040) */
  mvp_vote?: boolean | null
}

export type EarlyAccessRow = { match_id: string; player_id: string }
export type AvailabilityRow = {
  match_id: string; player_id: string; status: AvailabilityStatus
  updated_by: string | null; updated_at: string
}
export type SelectionRow = {
  id: string; match_id: string; published_at: string; published_by: string | null
  /** Cadenas posé par un admin (migration 050) : les 10 ne bougent plus */
  locked_at: string | null; locked_by: string | null
}
export type DraftEntry = { slot_type: SlotType; player_id: string | null; guest_name: string | null }
export type SelectionDraftRow = {
  match_id: string; entries: DraftEntry[]; updated_by: string | null; updated_at: string
}
export type SelectionEntryRow = {
  id: string; selection_id: string; slot_type: SlotType; rank: number
  player_id: string | null; guest_name: string | null
}
export type CompositionRow = {
  id: string; match_id: string; title: string; author_player_id: string | null
  team_turquoise: string[]; team_noire: string[]
  signature: string; selection_signature: string; is_final: boolean; created_at: string
  /** Proposée par le système (compo déjà jouée avec les mêmes 10), migration 031 */
  is_system?: boolean
}
export type VoteRow = { composition_id: string; player_id: string; created_at: string }
export type HistoryRow = {
  id: string; group_id: string; match_id: string; week_key: string; played_at: string; title: string
  turquoise: SnapshotItem[]; noire: SnapshotItem[]
  score_turquoise: number | null; score_noire: number | null
  author_player_id: string | null; author_name: string; voters: SnapshotItem[]
  archived_by: string | null; archived_at: string
}
/** Blessés et absents longue durée relevés au coup d'envoi, lisibles par les admins (migration 067) */
export type MatchAbsenceRow = { match_id: string; player_id: string; reason: 'injured' | 'long_absent' }
export type MatchVideoRow = { id: string; match_id: string; label: string; url: string; position: number; created_at: string }
export type MvpVoteRow = { match_id: string; voter_player_id: string; voted_player_id: string; created_at: string }
export type NotificationRow = {
  id: string; group_id: string; match_id: string | null; type: NotificationType
  payload: {
    old?: string; new?: string; cancelled?: boolean; title?: string; starters?: number; scheduled_at?: string; reminder?: boolean
    /** Suppression du groupe (052) */
    scheduled_for?: string; group_name?: string
    /** Membre parti (055) */
    name?: string
    /** Fiche modifiée par un admin (060) : son nom et les champs modifiés */
    admin?: string; fields?: string[]
    /** Rappel d'archivage (064) : vote de l'homme du match activé pour ce match */
    mvp?: boolean
    /** Les 10 publiés et verrouillés en une fois, après un remplacement ou non (065) */
    locked?: boolean; revote?: boolean
    /** Premier verrouillage des 10 : les compos sont ouvertes (065) */
    opened?: boolean
  }
  recipient_ids: string[] | null
  created_at: string
}
export type AuditLogRow = {
  id: string; group_id: string; actor_hash: string | null; action: string
  target_hash: string | null; details: Record<string, unknown>; created_at: string
}

/** Les jetons de connexion ne sont jamais lisibles depuis l'appli */
export type FootbarConnectionRow = { user_id: string; connected_at: string; last_sync_at: string | null }
export type FootbarSessionRow = {
  user_id: string; session_id: number; match_id: string | null; start_date: string
  data: import('@/services/footbar').FootbarSession; fetched_at: string
}

type Table<R> ={ Row: R; Insert: Partial<R>; Update: Partial<R>; Relationships: [] }
type Fn<A, R> = { Args: A; Returns: R }

export type Database = {
  public: {
    Tables: {
      groups: Table<GroupRow>
      players: Table<PlayerRow>
      account_requests: Table<AccountRequestRow>
      matches: Table<MatchRow>
      match_early_access: Table<EarlyAccessRow>
      availabilities: Table<AvailabilityRow>
      weekly_selections: Table<SelectionRow>
      selection_entries: Table<SelectionEntryRow>
      selection_drafts: Table<SelectionDraftRow>
      compositions: Table<CompositionRow>
      composition_votes: Table<VoteRow>
      composition_history: Table<HistoryRow>
      mvp_votes: Table<MvpVoteRow>
      match_videos: Table<MatchVideoRow>
      match_absences: Table<MatchAbsenceRow>
      notifications_feed: Table<NotificationRow>
      gdpr_audit_logs: Table<AuditLogRow>
      footbar_connections: Table<FootbarConnectionRow>
      footbar_sessions: Table<FootbarSessionRow>
    }
    Views: {
      players_directory: { Row: DirectoryRow; Relationships: [] }
      /** Prénom des joueurs partis ou retirés, pour les matchs passés (migration 056) */
      former_players: { Row: FormerPlayerRow; Relationships: [] }
    }
    Functions: {
      claim_player_profile: Fn<Record<string, never>, null>
      editor_contact_email: Fn<Record<string, never>, string | null>
      /** Adresse universelle de l'éditeur, réservée à l'administrateur principal (migration 054) */
      set_editor_contact_email: Fn<{ p_email: string }, string>
      is_app_editor: Fn<Record<string, never>, boolean>
      join_group: Fn<{
        p_invite_code: string; p_first_name: string; p_last_name: string | null; p_nickname: string | null
        p_birth_date: string | null; p_position: PlayerPosition; p_consent: boolean
        p_claim_player_id: string | null
      }, string>
      list_claimable_players: Fn<
        { p_invite_code: string },
        { id: string; first_name: string; nickname: string | null; position: PlayerPosition; has_last_name: boolean; has_birth_date: boolean }[]
      >
      create_group: Fn<{ p_name: string }, string>
      save_push_subscription: Fn<{
        p_player_id: string; p_endpoint: string; p_p256dh: string; p_auth: string; p_user_agent: string | null
      }, null>
      delete_push_subscription: Fn<{ p_endpoint: string }, null>
      submit_access_request: Fn<{
        p_invite_code: string | null; p_first_name: string; p_nickname: string
        p_birth_date: string | null; p_position: PlayerPosition; p_consent: boolean; p_last_name: string | null
      }, null>
      approve_account_request: Fn<{ p_request_id: string; p_merge_player_id: string | null }, string>
      reject_account_request: Fn<{ p_request_id: string }, null>
      set_president: Fn<{ p_group_id: string; p_player_id: string | null }, null>
      request_group_deletion: Fn<{ p_group_id: string; p_confirm_name: string }, string>
      cancel_group_deletion: Fn<{ p_group_id: string }, null>
      remove_player: Fn<{ p_player_id: string; p_reason: string }, null>
      bulk_create_players: Fn<{ p_group_id: string; p_names: string[] }, number>
      regenerate_invite_code: Fn<{ p_group_id: string }, string>
      announce_open_availability: Fn<Record<string, never>, number>
      ensure_week_matches: Fn<{ p_group_id: string; p_week_key: string }, null>
      publish_selection: Fn<{
        p_match_id: string
        p_entries: { slot_type: SlotType; player_id: string | null; guest_name: string | null }[]
        /** Publier et verrouiller en une fois (migration 065, 10 titulaires) */
        p_lock?: boolean
      }, null>
      save_selection_draft: Fn<{ p_match_id: string; p_entries: DraftEntry[] }, null>
      discard_selection_draft: Fn<{ p_match_id: string }, null>
      set_selection_lock: Fn<{ p_match_id: string; p_locked: boolean }, null>
      suggest_past_compositions: Fn<{ p_match_id: string; p_force?: boolean }, number>
      invert_final_composition: Fn<{ p_composition_id: string }, null>
      propose_composition: Fn<
        { p_match_id: string; p_turquoise: string[]; p_noire: string[]; p_title: string | null },
        { id: string; duplicate: boolean }
      >
      set_final_composition: Fn<{ p_composition_id: string }, null>
      archive_composition: Fn<{
        p_composition_id: string; p_score_turquoise: number | null; p_score_noire: number | null
      }, null>
      disconnect_footbar: Fn<Record<string, never>, null>
      unset_final_composition: Fn<{ p_composition_id: string }, null>
      update_history_teams: Fn<{ p_history_id: string; p_turquoise: string[]; p_noire: string[] }, null>
      anonymize_player: Fn<{ p_player_id: string }, null>
      leave_group: Fn<{ p_group_id: string }, null>
      update_my_profile: Fn<{ p_player_id: string; p_profile: Partial<PlayerRow> }, null>
      update_profile: Fn<{ p_player_id: string; p_profile: Partial<PlayerRow> }, null>
      account_deletion_blocker: Fn<Record<string, never>, string | null>
      delete_my_account: Fn<Record<string, never>, null>
      export_my_data: Fn<Record<string, never>, Record<string, unknown>>
      purge_gdpr_data: Fn<{ p_group_id: string }, { requests: number; logs: number }>
      remind_availability: Fn<{ p_match_id: string }, { recipients: number }>
      reannounce_availability: Fn<{ p_match_id: string }, 'sent' | 'cooldown' | 'queued' | 'scheduled' | 'closed'>
      schema_version: Fn<Record<string, never>, number>
      reset_upcoming_weeks: Fn<{ p_group_id: string; p_from: string }, { from_week: string; weeks: string[]; skipped: number }>
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
