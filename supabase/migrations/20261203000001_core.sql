-- استراحة core schema: members + PIN join, expenses, transfers, attendance, activity log.
-- Money is integer halalas (bigint). All writes go through security-definer RPCs; tables are read-only to members.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ── Tables ────────────────────────────────────────────────────────────────────

create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 40),
  emoji text not null default '🙂',
  stc_phone text check (stc_phone is null or stc_phone ~ '^05[0-9]{8}$'),
  sort int not null,
  created_at timestamptz not null default now()
);

-- PIN data lives apart from members so the API can never read it (RLS on, no policies, no grants).
create table public.member_secrets (
  member_id uuid primary key references public.members(id) on delete cascade,
  pin_hash text,
  failed_pins int not null default 0,
  locked_until timestamptz
);

create table public.member_devices (
  user_id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  id int primary key default 1 check (id = 1),
  invite_code text not null
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  total_h bigint not null check (total_h > 0),
  category text not null check (category in ('food','drinks','supplies','cleaning','maintenance','outing','fun','other')),
  payer_id uuid not null references public.members(id),
  spent_at timestamptz not null default now(),
  split_method text not null check (split_method in ('equal','custom','items')),
  for_apartment boolean not null default false,
  vote_id uuid,
  receipt_path text,
  note text not null default '',
  source text not null default 'manual' check (source in ('manual','order','stock','qr','ai')),
  created_by uuid references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index expenses_spent_at on public.expenses (spent_at desc);

create table public.expense_shares (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.members(id),
  share_h bigint not null check (share_h > 0),
  primary key (expense_id, member_id)
);

create table public.expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  name text not null,
  qty int not null check (qty > 0),
  price_h bigint not null check (price_h >= 0),
  member_ids uuid[] not null,
  sort int not null default 0
);

create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.members(id),
  to_id uuid not null references public.members(id),
  amount_h bigint not null check (amount_h > 0),
  created_by uuid references public.members(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (from_id <> to_id)
);

create table public.attendance (
  member_id uuid not null references public.members(id),
  day date not null,
  status text not null check (status in ('here','coming','not')),
  eta text,
  updated_at timestamptz not null default now(),
  primary key (member_id, day)
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default clock_timestamp(),
  actor_id uuid references public.members(id),
  entity text not null,
  entity_id uuid not null,
  action text not null check (action in ('create','update','delete','restore')),
  before jsonb,
  after jsonb
);
create index activity_log_entity on public.activity_log (entity_id);
create index activity_log_at on public.activity_log (at desc);

-- ── Who is calling ───────────────────────────────────────────────────────────

create function public.current_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select member_id from public.member_devices where user_id = auth.uid()
$$;

create function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.member_devices where user_id = auth.uid())
$$;

create function public.require_member() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare me uuid := public.current_member_id();
begin
  if me is null then raise exception 'not_member'; end if;
  return me;
end $$;

-- ── Row-level security: members read everything; nobody writes tables directly ─

alter table public.members enable row level security;
alter table public.member_devices enable row level security;
alter table public.member_secrets enable row level security;
alter table public.app_settings enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.expense_items enable row level security;
alter table public.transfers enable row level security;
alter table public.attendance enable row level security;
alter table public.activity_log enable row level security;

create policy members_read on public.members for select using (public.is_member());
create policy devices_read_own on public.member_devices for select using (user_id = auth.uid());
create policy expenses_read on public.expenses for select using (public.is_member());
create policy shares_read on public.expense_shares for select using (public.is_member());
create policy items_read on public.expense_items for select using (public.is_member());
create policy transfers_read on public.transfers for select using (public.is_member());
create policy attendance_read on public.attendance for select using (public.is_member());
create policy activity_read on public.activity_log for select using (public.is_member());


-- ── Setup and join ───────────────────────────────────────────────────────────

create function public.group_status() returns text
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.app_settings) then 'ready' else 'empty' end
$$;

create function public.setup_group(p_members jsonb) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text := '';
  i int;
begin
  lock table public.app_settings in exclusive mode;
  if exists (select 1 from public.app_settings) then raise exception 'already_setup'; end if;
  if jsonb_typeof(p_members) <> 'array' or jsonb_array_length(p_members) <> 5 then raise exception 'need_five'; end if;
  if exists (select 1 from jsonb_array_elements(p_members) m where length(btrim(coalesce(m->>'name', ''))) = 0) then
    raise exception 'need_five';
  end if;

  insert into public.members (name, emoji, sort)
  select btrim(m->>'name'), coalesce(nullif(m->>'emoji', ''), '🙂'), (ord - 1)::int
  from jsonb_array_elements(p_members) with ordinality as t(m, ord);
  insert into public.member_secrets (member_id) select id from public.members;

  for i in 1..6 loop
    v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  insert into public.app_settings (invite_code) values (v_code);
  return v_code;
end $$;

create function public.list_join_members(p_code text)
returns table (id uuid, name text, emoji text, has_pin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.app_settings s where s.invite_code = upper(btrim(p_code))) then
    raise exception 'bad_code';
  end if;
  return query select m.id, m.name, m.emoji, s.pin_hash is not null
    from public.members m join public.member_secrets s on s.member_id = m.id order by m.sort;
end $$;

create function public.claim_member(p_code text, p_member uuid, p_pin text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare m public.member_secrets%rowtype;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  if not exists (select 1 from public.app_settings s where s.invite_code = upper(btrim(p_code))) then return 'bad_code'; end if;
  select * into m from public.member_secrets where member_id = p_member for update;
  if not found then return 'bad_code'; end if;

  if m.locked_until is not null and m.locked_until > now() then return 'locked'; end if;
  if m.locked_until is not null then
    update public.member_secrets set locked_until = null, failed_pins = 0 where member_id = m.member_id;
    m.failed_pins := 0;
  end if;

  if m.pin_hash is null then
    if p_pin !~ '^[0-9]{4}$' then return 'bad_pin'; end if;
    update public.member_secrets set pin_hash = crypt(p_pin, gen_salt('bf')) where member_id = m.member_id;
  elsif m.pin_hash <> crypt(p_pin, m.pin_hash) then
    update public.member_secrets
       set failed_pins = m.failed_pins + 1,
           locked_until = case when m.failed_pins + 1 >= 5 then now() + interval '15 minutes' end
     where member_id = m.member_id;
    return 'bad_pin';
  end if;

  update public.member_secrets set failed_pins = 0 where member_id = m.member_id;
  insert into public.member_devices (user_id, member_id) values (auth.uid(), m.member_id)
  on conflict (user_id) do update set member_id = excluded.member_id;
  return 'ok';
end $$;

create function public.release_device() returns void
language sql security definer set search_path = public as $$
  delete from public.member_devices where user_id = auth.uid()
$$;

create function public.update_me(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  update public.members set
    emoji = case when p ? 'emoji' then coalesce(nullif(p->>'emoji', ''), emoji) else emoji end,
    stc_phone = case when p ? 'stcPhone' then nullif(p->>'stcPhone', '') else stc_phone end
  where id = me;
end $$;

-- ── Expenses ─────────────────────────────────────────────────────────────────

create function public.expense_snapshot(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(e)
    || jsonb_build_object('shares', coalesce((select jsonb_object_agg(s.member_id, s.share_h) from public.expense_shares s where s.expense_id = e.id), '{}'::jsonb))
    || jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'priceH', i.price_h, 'memberIds', i.member_ids) order by i.sort) from public.expense_items i where i.expense_id = e.id), '[]'::jsonb))
  from public.expenses e where e.id = p_id
$$;

create function public.log_activity(p_entity text, p_id uuid, p_action text, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.activity_log (actor_id, entity, entity_id, action, before, after)
  values (public.current_member_id(), p_entity, p_id, p_action, p_before, p_after)
$$;

create function public.save_expense(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_member();
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_total bigint := (p->>'totalH')::bigint;
  v_sum bigint;
  v_before jsonb;
  v_action text := 'create';
begin
  select coalesce(sum(value::bigint), 0) into v_sum from jsonb_each_text(coalesce(p->'shares', '{}'::jsonb));
  if v_total is null or v_total <= 0 or v_sum <> v_total
     or exists (select 1 from jsonb_each_text(coalesce(p->'shares', '{}'::jsonb)) where value::bigint <= 0) then
    raise exception 'shares_mismatch';
  end if;

  if v_id is not null then
    perform 1 from public.expenses where id = v_id and deleted_at is null for update;
    if not found then raise exception 'not_found'; end if;
    v_before := public.expense_snapshot(v_id);
    v_action := 'update';
    update public.expenses set
      title = btrim(p->>'title'), total_h = v_total, category = p->>'category', payer_id = (p->>'payerId')::uuid,
      spent_at = coalesce((p->>'spentAt')::timestamptz, spent_at), split_method = p->>'splitMethod',
      for_apartment = coalesce((p->>'forApartment')::boolean, false), vote_id = nullif(p->>'voteId', '')::uuid,
      receipt_path = nullif(p->>'receiptPath', ''), note = coalesce(p->>'note', ''),
      source = coalesce(nullif(p->>'source', ''), source), updated_at = now()
    where id = v_id;
    delete from public.expense_shares where expense_id = v_id;
    delete from public.expense_items where expense_id = v_id;
  else
    insert into public.expenses (title, total_h, category, payer_id, spent_at, split_method, for_apartment, vote_id, receipt_path, note, source, created_by)
    values (btrim(p->>'title'), v_total, p->>'category', (p->>'payerId')::uuid, coalesce((p->>'spentAt')::timestamptz, now()),
            p->>'splitMethod', coalesce((p->>'forApartment')::boolean, false), nullif(p->>'voteId', '')::uuid,
            nullif(p->>'receiptPath', ''), coalesce(p->>'note', ''), coalesce(nullif(p->>'source', ''), 'manual'), me)
    returning id into v_id;
  end if;

  insert into public.expense_shares (expense_id, member_id, share_h)
  select v_id, key::uuid, value::bigint from jsonb_each_text(p->'shares');

  insert into public.expense_items (expense_id, name, qty, price_h, member_ids, sort)
  select v_id, it->>'name', (it->>'qty')::int, (it->>'priceH')::bigint,
         array(select jsonb_array_elements_text(it->'memberIds'))::uuid[], (ord - 1)::int
  from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) with ordinality as t(it, ord);

  perform public.log_activity('expense', v_id, v_action, v_before, public.expense_snapshot(v_id));
  return v_id;
end $$;

create function public.delete_expense(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_before jsonb;
begin
  perform public.require_member();
  v_before := public.expense_snapshot(p_id);
  update public.expenses set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
  perform public.log_activity('expense', p_id, 'delete', v_before, public.expense_snapshot(p_id));
end $$;

create function public.restore_expense(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_deleted timestamptz;
begin
  perform public.require_member();
  select deleted_at into v_deleted from public.expenses where id = p_id for update;
  if v_deleted is null then raise exception 'not_found'; end if;
  if v_deleted < now() - interval '30 days' then raise exception 'too_old'; end if;
  update public.expenses set deleted_at = null, updated_at = now() where id = p_id;
  perform public.log_activity('expense', p_id, 'restore', null, public.expense_snapshot(p_id));
end $$;

-- ── Transfers ────────────────────────────────────────────────────────────────

create function public.add_transfer(p_from uuid, p_to uuid, p_amount bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid;
begin
  insert into public.transfers (from_id, to_id, amount_h, created_by) values (p_from, p_to, p_amount, me) returning id into v_id;
  perform public.log_activity('transfer', v_id, 'create', null, (select to_jsonb(t) from public.transfers t where t.id = v_id));
  return v_id;
end $$;

create function public.delete_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_before jsonb;
begin
  perform public.require_member();
  select to_jsonb(t) into v_before from public.transfers t where t.id = p_id and t.deleted_at is null;
  if v_before is null then raise exception 'not_found'; end if;
  update public.transfers set deleted_at = now() where id = p_id;
  perform public.log_activity('transfer', p_id, 'delete', v_before, null);
end $$;

-- ── Attendance ───────────────────────────────────────────────────────────────

create function public.set_attendance(p_day date, p_status text, p_eta text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  insert into public.attendance (member_id, day, status, eta) values (me, p_day, p_status, nullif(p_eta, ''))
  on conflict (member_id, day) do update set status = excluded.status, eta = excluded.eta, updated_at = now();
end $$;

-- ── Realtime ─────────────────────────────────────────────────────────────────

alter publication supabase_realtime add table
  public.members, public.expenses, public.expense_shares, public.expense_items,
  public.transfers, public.attendance, public.activity_log;

-- Belt and braces: the API roles get no privileges at all on PIN data.
revoke all on public.member_secrets from anon, authenticated;
