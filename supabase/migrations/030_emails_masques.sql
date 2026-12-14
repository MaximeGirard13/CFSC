-- Emails des membres : plus affichés dans la liste du groupe. L'annuaire ne donne l'email
-- qu'à la personne elle-même et aux administrateurs (pour rattacher une fiche à un compte).
-- Le réglage « Partager mon email au groupe » disparaît : il est remis à non pour tout le monde.

create or replace view public.players_directory with (security_barrier = true) as
  select id, group_id, first_name, nickname, position, birth_date, is_admin, is_protected_default,
         is_long_absent, long_absent_since, long_absent_until, is_injured, injured_since, injured_until,
         case when user_id = auth.uid() or is_admin(group_id) then email end as email,
         user_id is not null as has_account,
         last_name,
         avatar_path
  from public.players
  where deleted_at is null and is_approved_member(group_id);

update public.players set share_contact_with_group = false where share_contact_with_group;
