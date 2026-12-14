-- Contact de l'éditeur (LCEN, RGPD) : un administrateur renseigne une adresse email de contact
-- dans les réglages du groupe. Elle est publique : affichée dans les mentions légales, la charte
-- et le pied de page, y compris pour les visiteurs non connectés.

alter table public.groups add column contact_email text
  check (contact_email is null or (length(contact_email) <= 254
    and contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));
grant update (contact_email) on public.groups to authenticated;

-- Adresse publique de l'éditeur : celle du groupe par défaut, sinon du plus ancien groupe qui en a une.
create or replace function public.editor_contact_email()
returns text language sql stable security definer set search_path = public as $$
  select contact_email from public.groups
  where contact_email is not null
  order by is_default desc, created_at
  limit 1
$$;
revoke all on function public.editor_contact_email() from public;
grant execute on function public.editor_contact_email() to anon, authenticated;
