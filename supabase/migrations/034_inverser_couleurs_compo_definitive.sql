-- Compo définitive : un admin peut inverser les couleurs (Turquoises <-> Noirs) jusqu'au coup d'envoi.
-- Si une autre compo du match avait déjà ces équipes avec ces couleurs, elle est effacée (même compo).

create or replace function public.invert_final_composition(p_composition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
  sig text;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if not c.is_final then raise exception 'Seule la compo définitive peut changer de couleurs'; end if;
  if m.scheduled_at <= now() or m.cancelled_at is not null then raise exception 'Match verrouillé'; end if;

  select string_agg(v, ',' order by v) into sig from jsonb_array_elements_text(c.team_noire) v;
  sig := sig || '|' || (select string_agg(v, ',' order by v) from jsonb_array_elements_text(c.team_turquoise) v);
  delete from compositions where match_id = m.id and signature = sig and id <> c.id;
  update compositions set team_turquoise = c.team_noire, team_noire = c.team_turquoise, signature = sig
  where id = c.id;
end
$$;

revoke execute on function public.invert_final_composition(uuid) from anon;
