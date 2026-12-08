-- Requête minimale appelée chaque jour par la Freebox pour éviter la mise en pause
-- du projet Supabase gratuit. Ne renvoie aucune donnée.
create function public.ping() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups)
$$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon;
