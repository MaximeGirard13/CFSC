-- 042 : le titre devient « Président CSC » (abréviation du club du groupe par défaut).
-- Modifiable ensuite dans Réglages › Abréviation du club.
update public.groups set short_name = 'CSC' where is_default;
