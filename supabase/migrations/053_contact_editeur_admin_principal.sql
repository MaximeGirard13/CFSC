-- 053 : le contact de l'éditeur reste public (mentions légales, charte, pied de page, Mon compte),
-- mais seul l'éditeur, c'est-à-dire l'administrateur principal (non supprimable, is_protected_default),
-- peut le modifier. Les autres administrateurs ne le peuvent plus, même en passant par l'API.
-- Un déclencheur plutôt qu'un droit de colonne : « Enregistrer les réglages » renvoie toutes les colonnes,
-- contact compris ; seul un vrai changement d'adresse est refusé.
create or replace function private.guard_contact_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.contact_email is not distinct from old.contact_email then return new; end if;
  -- Tâches du serveur (purge, maintenance, éditeur SQL) : pas d'utilisateur connecté
  if auth.uid() is null then return new; end if;
  if not exists (
    select 1 from players
    where id = current_player_id(new.id) and is_admin and is_protected_default
  ) then
    raise exception 'Seul l''éditeur (administrateur principal) peut modifier l''adresse de contact';
  end if;
  return new;
end
$$;
revoke all on function private.guard_contact_email() from public;

drop trigger if exists guard_contact_email on public.groups;
create trigger guard_contact_email before update of contact_email on public.groups
  for each row execute function private.guard_contact_email();
