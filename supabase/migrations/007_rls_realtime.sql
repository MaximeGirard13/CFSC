-- Row Level Security sur 100 % des tables, vue annuaire, droits et temps réel

alter table public.groups enable row level security;
alter table public.players enable row level security;
alter table public.account_requests enable row level security;
alter table public.matches enable row level security;
alter table public.match_early_access enable row level security;
alter table public.availabilities enable row level security;
alter table public.weekly_selections enable row level security;
alter table public.selection_entries enable row level security;
alter table public.compositions enable row level security;
alter table public.composition_votes enable row level security;
alter table public.composition_history enable row level security;
alter table public.mvp_votes enable row level security;
alter table public.notifications_feed enable row level security;
alter table public.gdpr_audit_logs enable row level security;
alter table private.audit_salt enable row level security;

create policy groups_read on public.groups for select to authenticated using (is_approved_member(id));
create policy groups_update on public.groups for update to authenticated using (is_admin(id)) with check (is_admin(id));

-- La fiche complète n'est lisible que par son propriétaire et les admins (les autres passent par la vue)
create policy players_read on public.players for select to authenticated
  using ((user_id = auth.uid() and deleted_at is null) or is_admin(group_id));
create policy players_insert on public.players for insert to authenticated with check (is_admin(group_id));
create policy players_update on public.players for update to authenticated
  using ((user_id = auth.uid() and deleted_at is null) or is_admin(group_id))
  with check (user_id = auth.uid() or is_admin(group_id));

create policy requests_read on public.account_requests for select to authenticated
  using (user_id = auth.uid() or is_admin(group_id));

create policy matches_read on public.matches for select to authenticated using (is_approved_member(group_id));
create policy matches_insert on public.matches for insert to authenticated with check (is_admin(group_id));
create policy matches_update on public.matches for update to authenticated
  using (is_admin(group_id)) with check (is_admin(group_id));

create policy early_read on public.match_early_access for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy early_write on public.match_early_access for all to authenticated
  using (is_admin(match_group_id(match_id))) with check (is_admin(match_group_id(match_id)));

create policy availability_read on public.availabilities for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy availability_insert on public.availabilities for insert to authenticated
  with check (can_edit_availability(match_id, player_id));
create policy availability_update on public.availabilities for update to authenticated
  using (can_edit_availability(match_id, player_id)) with check (can_edit_availability(match_id, player_id));
create policy availability_delete on public.availabilities for delete to authenticated
  using (can_edit_availability(match_id, player_id));

create policy selections_read on public.weekly_selections for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy entries_read on public.selection_entries for select to authenticated
  using (exists (select 1 from public.weekly_selections w where w.id = selection_id));

create policy compositions_read on public.compositions for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy compositions_delete on public.compositions for delete to authenticated
  using (is_admin(match_group_id(match_id)) or (
    author_player_id = current_player_id(match_group_id(match_id))
    and exists (select 1 from public.matches m where m.id = match_id and m.scheduled_at > now())));

create policy votes_read on public.composition_votes for select to authenticated
  using (exists (select 1 from public.compositions c where c.id = composition_id));
create policy votes_insert on public.composition_votes for insert to authenticated
  with check (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)));
create policy votes_delete on public.composition_votes for delete to authenticated
  using (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)));

create policy history_read on public.composition_history for select to authenticated
  using (is_approved_member(group_id));
create policy history_update on public.composition_history for update to authenticated
  using (is_admin(group_id)) with check (is_admin(group_id));
create policy history_delete on public.composition_history for delete to authenticated using (is_admin(group_id));

create policy mvp_read on public.mvp_votes for select to authenticated
  using (is_approved_member(match_group_id(match_id)));
create policy mvp_insert on public.mvp_votes for insert to authenticated
  with check (can_vote_mvp(match_id, voter_player_id, voted_player_id));
create policy mvp_update on public.mvp_votes for update to authenticated
  using (voter_player_id = current_player_id(match_group_id(match_id)))
  with check (can_vote_mvp(match_id, voter_player_id, voted_player_id));

create policy notifications_read on public.notifications_feed for select to authenticated
  using (is_approved_member(group_id));
create policy audit_read on public.gdpr_audit_logs for select to authenticated using (is_admin(group_id));

-- Annuaire : colonnes publiques uniquement ; email seulement avec consentement (ou soi-même / admin)
create view public.players_directory with (security_barrier = true) as
  select id, group_id, first_name, nickname, position, birth_date, is_admin, is_protected_default,
         is_long_absent, long_absent_since, long_absent_until, is_injured, injured_since, injured_until,
         case when share_contact_with_group or user_id = auth.uid() or is_admin(group_id)
              then email end as email,
         user_id is not null as has_account
  from public.players
  where deleted_at is null and is_approved_member(group_id);

-- Droits : rien pour les visiteurs anonymes
revoke all on all tables in schema public from anon;
revoke all on public.players_directory from authenticated;
grant select on public.players_directory to authenticated;
revoke update on public.composition_history from authenticated;
grant update (score_turquoise, score_noire) on public.composition_history to authenticated;
revoke update on public.groups from authenticated;
grant update (name, logo_url, venue_name, venue_address, venue_lat, venue_lon, match_weekday,
  default_kickoff, match_duration_min, max_matches_per_week, mvp_vote_enabled,
  default_open_weekday, default_open_time) on public.groups to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke all on schema private from public, anon, authenticated;

alter publication supabase_realtime add table
  public.groups, public.players, public.account_requests, public.matches, public.match_early_access,
  public.availabilities, public.weekly_selections, public.selection_entries, public.compositions,
  public.composition_votes, public.composition_history, public.mvp_votes, public.notifications_feed;
