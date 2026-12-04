-- Group food orders (طلب جماعي): everyone adds their own items live; the starter closes it into one expense split per item.

create table public.group_orders (
  id uuid primary key default gen_random_uuid(),
  place text not null check (length(btrim(place)) between 1 and 60),
  started_by uuid not null references public.members(id),
  status text not null default 'open' check (status in ('open','closed')),
  expense_id uuid references public.expenses(id),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.group_orders(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  qty int not null check (qty between 1 and 99),
  price_h bigint not null check (price_h > 0),
  member_ids uuid[] not null check (cardinality(member_ids) >= 1),
  added_by uuid not null references public.members(id),
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items(order_id);

alter table public.group_orders enable row level security;
alter table public.order_items enable row level security;
create policy orders_read on public.group_orders for select using (public.is_member());
create policy order_items_read on public.order_items for select using (public.is_member());

create function public.order_snapshot(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(o) || jsonb_build_object('items', coalesce((
    select jsonb_agg(to_jsonb(i) order by i.created_at, i.id) from public.order_items i where i.order_id = o.id), '[]'::jsonb))
  from public.group_orders o where o.id = p_id
$$;

/** The order's items in the expense shape ({name, qty, priceH, memberIds}), in the order they were added. */
create function public.order_expense_items(p_order uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'qty', qty, 'priceH', price_h, 'memberIds', to_jsonb(member_ids))
                            order by created_at, id), '[]'::jsonb)
  from public.order_items where order_id = p_order
$$;

create function public.start_order(p_place text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid;
begin
  if length(btrim(coalesce(p_place, ''))) not between 1 and 60 then raise exception 'bad_place'; end if;
  insert into public.group_orders (place, started_by) values (btrim(p_place), me) returning id into v_id;
  perform public.log_activity('order', v_id, 'create', null, public.order_snapshot(v_id));
  return v_id;
end $$;

create function public.add_order_item(p_order uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_member();
  v_status text; v_id uuid; v_members uuid[];
  v_name text := btrim(coalesce(p->>'name', ''));
  v_qty int; v_price bigint;
begin
  -- Shares the row lock with close_order, so an item can't slip in while the order is being closed.
  select status into v_status from public.group_orders where id = p_order for share;
  if not found then raise exception 'not_found'; end if;
  if v_status <> 'open' then raise exception 'closed'; end if;
  begin
    v_qty := (p->>'qty')::int;
    v_price := (p->>'priceH')::bigint;
    v_members := array(select jsonb_array_elements_text(p->'memberIds'))::uuid[];
  exception when others then raise exception 'bad_item';
  end;
  if length(v_name) not between 1 and 60 or v_qty is null or v_qty not between 1 and 99 or v_price is null or v_price <= 0
     or cardinality(v_members) = 0
     or cardinality(v_members) <> (select count(distinct x) from unnest(v_members) x)
     or exists (select 1 from unnest(v_members) x where x not in (select id from public.members)) then
    raise exception 'bad_item';
  end if;
  insert into public.order_items (order_id, name, qty, price_h, member_ids, added_by)
  values (p_order, v_name, v_qty, v_price, v_members, me) returning id into v_id;
  return v_id;
end $$;

create function public.remove_order_item(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_order uuid; v_added uuid; v_starter uuid; v_status text;
begin
  select order_id, added_by into v_order, v_added from public.order_items where id = p_id;
  if not found then raise exception 'not_found'; end if;
  select started_by, status into v_starter, v_status from public.group_orders where id = v_order for share;
  if v_status <> 'open' then raise exception 'closed'; end if;
  if me <> v_added and me <> v_starter then raise exception 'forbidden'; end if;
  delete from public.order_items where id = p_id;
end $$;

create function public.close_order(p_order uuid, p_expense jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_member();
  v_starter uuid; v_status text; v_place text; v_items jsonb; v_before jsonb; v_id uuid;
begin
  select started_by, status, place into v_starter, v_status, v_place from public.group_orders where id = p_order for update;
  if not found then raise exception 'not_found'; end if;
  if v_starter <> me then raise exception 'forbidden'; end if;
  if v_status <> 'open' then raise exception 'closed'; end if;
  v_items := public.order_expense_items(p_order);
  if jsonb_array_length(v_items) = 0 then raise exception 'no_items'; end if;
  -- The shares were worked out on the closer's phone: refuse them if items were added or removed since.
  if (select coalesce(array_agg(e::text order by e::text), '{}') from jsonb_array_elements(v_items) e)
     is distinct from
     (select coalesce(array_agg(e::text order by e::text), '{}') from jsonb_array_elements(coalesce(p_expense->'items', '[]'::jsonb)) e) then
    raise exception 'items_changed';
  end if;
  v_before := public.order_snapshot(p_order);
  v_id := public.save_expense((p_expense - 'id') || jsonb_build_object(
    'title', coalesce(nullif(btrim(p_expense->>'title'), ''), left('طلب ' || v_place, 80)),
    'source', 'order', 'splitMethod', 'items', 'items', v_items));
  update public.group_orders set status = 'closed', expense_id = v_id, closed_at = now() where id = p_order;
  perform public.log_activity('order', p_order, 'update', v_before, public.order_snapshot(p_order));
  return v_id;
end $$;

alter publication supabase_realtime add table public.group_orders;
alter publication supabase_realtime add table public.order_items;
