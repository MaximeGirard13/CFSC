-- 043 : le titre devient « Président CSC » (abréviation du club du groupe par défaut).
-- Reprend aussi le droit de la 042 (sans effet si déjà lancé), pour n'avoir qu'un SQL à lancer.
-- Modifiable ensuite dans Réglages › Abréviation du club.
grant update (short_name) on public.groups to authenticated;
update public.groups set short_name = 'CSC' where is_default;
