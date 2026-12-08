-- Données initiales (rejouable sans doublon)

insert into public.groups (id, name, slug, logo_url, venue_name, venue_address, venue_lat, venue_lon, is_default)
values ('c1a551c0-0000-4000-8000-000000000001', 'Classico Foot Social Club', 'classico-fsc', '/logo.jpg',
        'Classico Foot', '3 rue des Frères Peugeot, 31830 Plaisance-du-Touch', 43.5658, 1.2952, true)
on conflict do nothing;

insert into public.players
  (group_id, email, first_name, nickname, position, birth_date, is_admin, is_protected_default)
values
  ('c1a551c0-0000-4000-8000-000000000001', 'maxime.g.13@gmail.com', 'Maxime', 'Max', 'Polyvalent',
   '1994-12-18', true, true),
  ('c1a551c0-0000-4000-8000-000000000001', 'maxime.girard.13@gmail.com', 'Maxime 2', null, 'Polyvalent',
   '1996-03-14', false, false)
on conflict do nothing;

-- Les autres membres arrivent via le lien d'invitation ou l'import rapide (Admin).
