-- Explicit grants. Newer Supabase projects give the API roles nothing by default, so every access is listed here.
-- Members read through RLS (authenticated = signed in, anonymous sign-in included); every write goes through an RPC.

grant usage on schema public to anon, authenticated, service_role;

-- Members: read-only, filtered by the RLS policies. Locked tables (member_secrets, push_subscriptions,
-- report_pushes, app_settings) are deliberately absent.
grant select on
  public.members, public.member_devices, public.expenses, public.expense_shares, public.expense_items,
  public.transfers, public.attendance, public.activity_log, public.stock_items, public.votes, public.vote_ballots,
  public.notification_prefs, public.group_orders, public.order_items, public.nights, public.ideas, public.outings,
  public.rsvps, public.idea_votes, public.places, public.place_ratings, public.watch_items, public.watch_votes,
  public.watch_ratings, public.inside_jokes
to authenticated;

-- RPCs and the helpers RLS policies call. The internal helpers are taken back right after.
grant execute on all functions in schema public to authenticated;
revoke execute on function public.log_activity(text, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.expense_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.stock_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.order_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.order_expense_items(uuid) from public, anon, authenticated;
revoke execute on function public.vote_status(uuid) from public, anon, authenticated;
revoke execute on function public.link_vote() from public, anon, authenticated;

-- The server role (Edge Functions: tick, send-push, scan-receipt) bypasses RLS and needs full access.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
