-- Stock (الأغراض): regular items with a level, and the "اشتريتها" purchase.

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 40),
  emoji text not null default '📦',
  level text not null default 'ok' check (level in ('ok','low','out')),
  sort int not null default 0,
  updated_by uuid references public.members(id),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.stock_items enable row level security;
create policy stock_read on public.stock_items for select using (public.is_member());

insert into public.stock_items (name, emoji, sort) values
  ('ماي', '💧', 0), ('شاهي', '🫖', 1), ('قهوة', '☕', 2), ('سكر', '🍬', 3), ('حليب', '🥛', 4),
  ('مشروبات غازية', '🥤', 5), ('سناكس', '🍿', 6), ('مناديل', '🧻', 7), ('أكياس زبالة', '🗑️', 8),
  ('صابون مواعين', '🧼', 9), ('كاسات وصحون ورق', '🥡', 10), ('ثلج', '🧊', 11);

create function public.stock_snapshot(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(s) from public.stock_items s where s.id = p_id
$$;

create function public.set_stock_level(p_id uuid, p_level text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_before jsonb;
begin
  if p_level is null or p_level not in ('ok','low','out') then raise exception 'bad_level'; end if;
  perform 1 from public.stock_items where id = p_id and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  v_before := public.stock_snapshot(p_id);
  update public.stock_items set level = p_level, updated_by = me, updated_at = now() where id = p_id;
  perform public.log_activity('stock', p_id, 'update', v_before, public.stock_snapshot(p_id));
end $$;

create function public.add_stock_item(p_name text, p_emoji text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid;
begin
  if length(btrim(coalesce(p_name, ''))) not between 1 and 40 then raise exception 'bad_name'; end if;
  insert into public.stock_items (name, emoji, sort, updated_by)
  values (btrim(p_name), coalesce(nullif(btrim(p_emoji), ''), '📦'),
          (select coalesce(max(sort), -1) + 1 from public.stock_items), me)
  returning id into v_id;
  perform public.log_activity('stock', v_id, 'create', null, public.stock_snapshot(v_id));
  return v_id;
end $$;

create function public.remove_stock_item(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_before jsonb;
begin
  perform public.require_member();
  v_before := public.stock_snapshot(p_id);
  update public.stock_items set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
  perform public.log_activity('stock', p_id, 'delete', v_before, public.stock_snapshot(p_id));
end $$;

-- One transaction: the items go back to ok, then the expense is saved. If the save fails, the levels roll back too.
-- The expense is always a new apartment expense from stock, whatever the client sends.
create function public.buy_stock(p_item_ids uuid[], p_expense jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_wanted int; v_found int;
begin
  select count(distinct x) into v_wanted from unnest(coalesce(p_item_ids, '{}')) x;
  if v_wanted = 0 then raise exception 'no_items'; end if;
  update public.stock_items set level = 'ok', updated_by = me, updated_at = now()
  where id = any(p_item_ids) and deleted_at is null;
  get diagnostics v_found = row_count;
  if v_found <> v_wanted then raise exception 'not_found'; end if;
  return public.save_expense((p_expense - 'id') || jsonb_build_object('source', 'stock', 'forApartment', true));
end $$;

alter publication supabase_realtime add table public.stock_items;
