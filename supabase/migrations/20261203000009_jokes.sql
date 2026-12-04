-- Inside jokes: the group's own lines, kept in the private database (never in the public repo).
-- Situations match SITUATIONS in src/lib/jokes.ts.

create table public.inside_jokes (
  id uuid primary key default gen_random_uuid(),
  situation text not null check (situation in ('dashboard', 'empty_expenses', 'empty_stock', 'empty_plans', 'empty_watch', 'loading', 'error', 'offline', 'expense_added', 'big_expense', 'no_vote_buy', 'settled', 'big_debt', 'stock_out', 'vote_rejected', 'nobody_tonight', 'award_karim', 'award_madyoon', 'award_hader', 'award_ghayeb', 'award_yikhallis', 'award_abta', 'award_talab')),
  text text not null check (length(btrim(text)) between 1 and 200),
  added_by uuid not null references public.members(id),
  created_at timestamptz not null default now()
);

alter table public.inside_jokes enable row level security;
create policy inside_jokes_read on public.inside_jokes for select using (public.is_member());

create function public.add_inside_joke(p_situation text, p_text text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid;
begin
  if length(btrim(coalesce(p_text, ''))) not between 1 and 200 then raise exception 'bad_text'; end if;
  begin
    insert into public.inside_jokes (situation, text, added_by) values (p_situation, btrim(p_text), me) returning id into v_id;
  exception when check_violation then raise exception 'bad_situation';
  end;
  return v_id;
end $$;

-- Any member can remove any inside joke (the group polices itself).
create function public.remove_inside_joke(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_member();
  delete from public.inside_jokes where id = p_id;
end $$;

alter publication supabase_realtime add table public.inside_jokes;
