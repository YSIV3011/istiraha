-- Web push: one row per phone that allowed notifications, and per-member mutes.
-- Only the send-push function (service role) reads subscriptions; members can't read anyone's.

create table public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) <= 1000),
  member_id uuid not null references public.members(id) on delete cascade,
  user_id uuid not null,
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_member on public.push_subscriptions (member_id);

create table public.notification_prefs (
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('expense','vote','transfer','stock_out','reminder','report')),
  enabled boolean not null,
  primary key (member_id, kind)
);

alter table public.push_subscriptions enable row level security;
alter table public.notification_prefs enable row level security;
create policy prefs_read_own on public.notification_prefs for select using (member_id = public.current_member_id());
revoke all on public.push_subscriptions from anon, authenticated;

-- The same phone may switch member (sign out, join as someone else): the endpoint follows the current member.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  insert into public.push_subscriptions (endpoint, member_id, user_id, p256dh, auth)
  values (p_endpoint, me, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, user_id = excluded.user_id,
    p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;

create function public.set_notification_pref(p_kind text, p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  insert into public.notification_prefs (member_id, kind, enabled) values (me, p_kind, coalesce(p_enabled, true))
  on conflict (member_id, kind) do update set enabled = excluded.enabled;
end $$;

-- Signing out also stops this phone's pushes.
create or replace function public.release_device() returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where user_id = auth.uid();
  delete from public.member_devices where user_id = auth.uid();
$$;
