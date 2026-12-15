-- 042 : l'admin peut modifier l'abréviation du club (groups.short_name).
-- La migration 041 a ajouté la colonne sans le droit de modification par colonne :
-- « Enregistrer les réglages » échouait avec « permission denied for table groups ».
-- La règle RLS groups_update (admin du groupe) continue de s'appliquer.
grant update (short_name) on public.groups to authenticated;
