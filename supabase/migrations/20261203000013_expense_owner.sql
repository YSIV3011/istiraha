-- Only the member who added an expense may edit, delete or restore it (all three are updates of the row).
-- Server-side work with no member behind it (service role, migrations) is not affected.
create function public.guard_expense_owner() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_member_id();
begin
  if me is not null and old.created_by <> me then
    raise exception 'forbidden';
  end if;
  return new;
end $$;

revoke execute on function public.guard_expense_owner() from public, anon, authenticated;

create trigger expenses_owner_only before update on public.expenses
  for each row execute function public.guard_expense_owner();
