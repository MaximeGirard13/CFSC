-- 054 : le contact de l'éditeur devient UNIVERSEL. Une seule adresse pour toute l'application,
-- visible de tous les groupes (mentions légales, charte, pied de page, Mon compte, visiteurs non connectés),
-- que seul l'éditeur, c'est-à-dire l'administrateur principal (is_admin et is_protected_default), peut changer.
-- Un changement vaut aussitôt pour tous les groupes. Remplace groups.contact_email (024) et son garde-fou (053).

-- Réglages globaux : une seule ligne (id = true)
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  editor_contact_email text not null
    check (length(editor_contact_email) <= 254
      and editor_contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.app_settings (id, editor_contact_email) values (true, 'five.cfsc@gmail.com')
  on conflict (id) do nothing;

-- Lecture publique ; aucune écriture directe (seulement via set_editor_contact_email)
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
drop policy if exists app_settings_read on public.app_settings;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);

-- Adresse publique, lue par l'appli (même nom qu'avant : les pages publiques ne changent pas)
create or replace function public.editor_contact_email()
returns text language sql stable security definer set search_path = public as $$
  select editor_contact_email from app_settings where id
$$;
revoke all on function public.editor_contact_email() from public;
grant execute on function public.editor_contact_email() to anon, authenticated;

-- L'éditeur : administrateur principal actif, quel que soit le groupe
create or replace function public.is_app_editor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from players
    where user_id = auth.uid() and is_admin and is_protected_default
      and deleted_at is null and anonymized_at is null
  )
$$;
revoke all on function public.is_app_editor() from public;
grant execute on function public.is_app_editor() to authenticated;

-- Changement d'adresse, réservé à l'éditeur ; s'applique à tous les groupes
create or replace function public.set_editor_contact_email(p_email text)
returns text language plpgsql security definer set search_path = public as $$
declare
  clean text := lower(trim(coalesce(p_email, '')));
begin
  if not is_app_editor() then
    raise exception 'Seul l''éditeur (administrateur principal) peut modifier l''adresse de contact';
  end if;
  if clean = '' then
    raise exception 'L''adresse de contact est obligatoire (mentions légales, RGPD)';
  end if;
  if length(clean) > 254 or clean !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Adresse email de contact invalide';
  end if;
  update app_settings set editor_contact_email = clean, updated_at = now(), updated_by = auth.uid() where id;
  return clean;
end
$$;
revoke all on function public.set_editor_contact_email(text) from public;
grant execute on function public.set_editor_contact_email(text) to authenticated;

-- Ancienne adresse par groupe : retirée (l'appli ne l'utilise plus)
drop trigger if exists guard_contact_email on public.groups;
drop function if exists private.guard_contact_email();
alter table public.groups drop column if exists contact_email;
