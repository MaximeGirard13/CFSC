-- Notifications push (téléphone, appli fermée)
-- 1. Chaque appareil enregistre son abonnement dans push_subscriptions.
-- 2. À chaque nouvelle notification, la base appelle la fonction Edge « send-push » (via pg_net),
--    qui envoie le message aux appareils abonnés. Tant que private.push_config est vide, rien ne part.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  user_agent text check (user_agent is null or length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index push_subscriptions_player_idx on public.push_subscriptions (player_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
revoke insert, update, delete on public.push_subscriptions from authenticated;
create policy push_own_read on public.push_subscriptions for select to authenticated
  using (exists (select 1 from public.players p where p.id = player_id and p.user_id = auth.uid()));

-- Enregistre (ou met à jour) l'abonnement d'un appareil pour ma fiche
create function public.save_push_subscription(
  p_player_id uuid, p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from players where id = p_player_id and user_id = auth.uid()
      and deleted_at is null and anonymized_at is null
  ) then
    raise exception 'Fiche introuvable';
  end if;
  insert into push_subscriptions (player_id, endpoint, p256dh, auth, user_agent)
  values (p_player_id, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set player_id = excluded.player_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent;
  -- 10 appareils maximum par joueur : les plus anciens sont retirés
  delete from push_subscriptions where player_id = p_player_id and id not in (
    select id from push_subscriptions where player_id = p_player_id order by created_at desc, id limit 10);
end
$$;

create function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from push_subscriptions s using players p
  where s.endpoint = p_endpoint and p.id = s.player_id and p.user_id = auth.uid();
end
$$;

revoke execute on function public.save_push_subscription(uuid, text, text, text, text),
  public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(uuid, text, text, text, text),
  public.delete_push_subscription(text) to authenticated;

-- Une fiche retirée ou anonymisée n'a plus d'appareil abonné
create function private.drop_push_on_removal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deleted_at is not null or new.anonymized_at is not null then
    delete from push_subscriptions where player_id = new.id;
  end if;
  return null;
end
$$;
create trigger players_drop_push after update of deleted_at, anonymized_at on public.players
  for each row execute function private.drop_push_on_removal();

-- Adresse de la fonction d'envoi et secret partagé (remplis une fois, voir DEPLOY.md)
create table private.push_config (
  id boolean primary key default true check (id),
  url text not null,
  secret text not null
);

create function private.push_on_notification() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cfg record;
begin
  select url, secret into cfg from private.push_config;
  if cfg.url is null then return null; end if;
  perform net.http_post(
    url := cfg.url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', cfg.secret),
    body := jsonb_build_object('record', to_jsonb(new))
  );
  return null;
exception when others then
  return null; -- un problème d'envoi ne doit jamais bloquer une notification
end
$$;
create trigger notifications_push after insert on public.notifications_feed
  for each row execute function private.push_on_notification();
