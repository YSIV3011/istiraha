-- Internal helpers run inside the member RPCs (as their owner) or from the service role (tick).
-- Postgres and Supabase let anon/authenticated execute new functions by default; these must not be API endpoints.
revoke execute on function public.log_activity(text, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.expense_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.stock_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.order_snapshot(uuid) from public, anon, authenticated;
revoke execute on function public.order_expense_items(uuid) from public, anon, authenticated;
revoke execute on function public.vote_status(uuid) from public, anon, authenticated;
revoke execute on function public.link_vote() from public, anon, authenticated;
