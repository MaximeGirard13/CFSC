-- Rattrapage de la migration 016 (jamais passée en production) : votes fermés une fois la compo
-- définitive choisie, et annulation de la compo définitive par un admin.
-- Sans danger à relancer. Ne reprend pas propose_composition de 016 (remplacée par 023 puis 035).

drop policy if exists votes_insert on public.composition_votes;
drop policy if exists votes_delete on public.composition_votes;

create policy votes_insert on public.composition_votes for insert to authenticated
  with check (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)
      and not exists (select 1 from public.compositions f where f.match_id = c.match_id and f.is_final)));
create policy votes_delete on public.composition_votes for delete to authenticated
  using (exists (select 1 from public.compositions c join public.matches m on m.id = c.match_id
    where c.id = composition_id and m.scheduled_at > now() and player_id = current_player_id(m.group_id)
      and not exists (select 1 from public.compositions f where f.match_id = c.match_id and f.is_final)));

create or replace function public.unset_final_composition(p_composition_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c compositions;
  m matches;
begin
  select * into c from compositions where id = p_composition_id;
  select * into m from matches where id = c.match_id for update;
  if c.id is null or not is_admin(m.group_id) then raise exception 'Réservé aux administrateurs'; end if;
  if m.scheduled_at <= now() then raise exception 'Match verrouillé'; end if;
  update compositions set is_final = false where id = c.id;
end
$$;

revoke execute on function public.unset_final_composition(uuid) from public, anon;
grant execute on function public.unset_final_composition(uuid) to authenticated;

-- Supabase relit la liste des fonctions tout de suite
notify pgrst, 'reload schema';
