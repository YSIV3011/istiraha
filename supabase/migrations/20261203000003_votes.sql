-- Votes (التصويت): an apartment purchase of 500 SAR or more needs 3 of 5.

create table public.votes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  est_h bigint not null check (est_h > 0),
  reason text not null default '' check (length(reason) <= 300),
  link text check (link is null or length(link) <= 500),
  requested_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  closes_at timestamptz not null default now() + interval '7 days',
  expense_id uuid references public.expenses(id),
  nudged boolean not null default false
);
create index votes_created_at on public.votes (created_at desc);

create table public.vote_ballots (
  vote_id uuid not null references public.votes(id) on delete cascade,
  member_id uuid not null references public.members(id),
  choice boolean not null,
  at timestamptz not null default now(),
  primary key (vote_id, member_id)
);

alter table public.expenses add constraint expenses_vote_fk foreign key (vote_id) references public.votes(id);

alter table public.votes enable row level security;
alter table public.vote_ballots enable row level security;
create policy votes_read on public.votes for select using (public.is_member());
create policy ballots_read on public.vote_ballots for select using (public.is_member());

-- Same rule as src/lib/votes.ts: 3 yes approves, 3 no rejects (both stay decided), otherwise it expires at closes_at.
create function public.vote_status(p_vote uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when count(*) filter (where b.choice) >= 3 then 'approved'
    when count(*) filter (where not b.choice) >= 3 then 'rejected'
    when now() >= v.closes_at then 'expired'
    else 'open'
  end
  from public.votes v left join public.vote_ballots b on b.vote_id = v.id
  where v.id = p_vote
  group by v.id, v.closes_at
$$;

create function public.create_vote(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid; v_est bigint := (p->>'estH')::bigint;
begin
  if length(btrim(coalesce(p->>'title', ''))) not between 1 and 80 then raise exception 'bad_title'; end if;
  if v_est is null or v_est <= 0 then raise exception 'bad_amount'; end if;
  insert into public.votes (title, est_h, reason, link, requested_by)
  values (btrim(p->>'title'), v_est, left(coalesce(btrim(p->>'reason'), ''), 300), nullif(btrim(coalesce(p->>'link', '')), ''), me)
  returning id into v_id;
  insert into public.vote_ballots (vote_id, member_id, choice) values (v_id, me, true);
  perform public.log_activity('vote', v_id, 'create', null, (select to_jsonb(v) from public.votes v where v.id = v_id));
  return v_id;
end $$;

-- One ballot per member, changeable while the vote is open. Once decided or expired, it is closed.
create function public.cast_ballot(p_vote uuid, p_choice boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  perform 1 from public.votes where id = p_vote for update;
  if not found then raise exception 'not_found'; end if;
  if public.vote_status(p_vote) <> 'open' then raise exception 'closed'; end if;
  insert into public.vote_ballots (vote_id, member_id, choice) values (p_vote, me, p_choice)
  on conflict (vote_id, member_id) do update set choice = excluded.choice, at = now();
end $$;

-- save_expense writes expenses.vote_id; keep votes.expense_id in step. A vote must be approved and links one expense.
create function public.link_vote() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.vote_id is not null and old.vote_id is distinct from new.vote_id then
    update public.votes set expense_id = null where id = old.vote_id and expense_id = new.id;
  end if;
  if new.vote_id is not null then
    if coalesce(public.vote_status(new.vote_id), '') <> 'approved' then raise exception 'bad_vote'; end if;
    update public.votes set expense_id = new.id where id = new.vote_id and (expense_id is null or expense_id = new.id);
    if not found then raise exception 'vote_used'; end if;
  end if;
  return null;
end $$;

create trigger expenses_link_vote after insert or update of vote_id on public.expenses
for each row execute function public.link_vote();

alter publication supabase_realtime add table public.votes, public.vote_ballots;
