-- Brouillon des 10 : enregistré par l'admin, visible des seuls admins, jamais notifié.
-- Il disparaît dès que la sélection est publiée.

create table public.selection_drafts (
  match_id uuid primary key references public.matches on delete cascade,
  entries jsonb not null default '[]'::jsonb check (jsonb_typeof(entries) = 'array'),
  updated_by uuid references public.players on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.selection_drafts enable row level security;
revoke all on public.selection_drafts from anon;
revoke insert, update, delete on public.selection_drafts from authenticated;
create policy drafts_admin_read on public.selection_drafts for select to authenticated
  using (is_admin(match_group_id(match_id)));

create function public.save_selection_draft(p_match_id uuid, p_entries jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches;
begin
  select * into m from matches where id = p_match_id;
  if m.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 40 then
    raise exception 'Brouillon invalide';
  end if;
  insert into selection_drafts (match_id, entries, updated_by)
  values (m.id, p_entries, current_player_id(m.group_id))
  on conflict (match_id) do update
    set entries = excluded.entries, updated_by = excluded.updated_by, updated_at = now();
end
$$;

create function public.discard_selection_draft(p_match_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin(match_group_id(p_match_id)) then raise exception 'Réservé aux administrateurs'; end if;
  delete from selection_drafts where match_id = p_match_id;
end
$$;

-- Publier les 10 efface le brouillon
create function private.clear_selection_draft() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from selection_drafts where match_id = new.match_id;
  return new;
end
$$;

create trigger clear_draft_on_publish after insert or update on public.weekly_selections
  for each row execute function private.clear_selection_draft();

revoke execute on function public.save_selection_draft(uuid, jsonb), public.discard_selection_draft(uuid)
  from public, anon;
grant execute on function public.save_selection_draft(uuid, jsonb), public.discard_selection_draft(uuid)
  to authenticated;

alter publication supabase_realtime add table public.selection_drafts;
