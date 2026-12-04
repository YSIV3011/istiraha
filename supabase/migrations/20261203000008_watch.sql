-- وش نشوف: the watch list. Same rules as src/data/memoryRepo.ts.

create table public.watch_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  kind text not null check (kind in ('movie', 'show', 'youtube')),
  url text check (url is null or (length(url) <= 500 and url ~* '^https?://\S+$')),
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  watched_at timestamptz
);

create table public.watch_votes (
  item_id uuid not null references public.watch_items(id) on delete cascade,
  member_id uuid not null references public.members(id),
  primary key (item_id, member_id)
);

create table public.watch_ratings (
  item_id uuid not null references public.watch_items(id) on delete cascade,
  member_id uuid not null references public.members(id),
  stars int not null check (stars between 1 and 5),
  primary key (item_id, member_id)
);

-- A night-in's watch pick (nights.watch_item_id was left unlinked until this table existed).
alter table public.nights add constraint nights_watch_fk foreign key (watch_item_id) references public.watch_items(id) on delete set null;

alter table public.watch_items enable row level security;
alter table public.watch_votes enable row level security;
alter table public.watch_ratings enable row level security;
create policy watch_items_read on public.watch_items for select using (public.is_member());
create policy watch_votes_read on public.watch_votes for select using (public.is_member());
create policy watch_ratings_read on public.watch_ratings for select using (public.is_member());

create function public.add_watch_item(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid; v_title text := btrim(coalesce(p->>'title', ''));
begin
  if length(v_title) not between 1 and 80 then raise exception 'bad_title'; end if;
  if coalesce(p->>'kind', '') not in ('movie', 'show', 'youtube') then raise exception 'bad_kind'; end if;
  insert into public.watch_items (title, kind, url, created_by) values (v_title, p->>'kind', public.clean_url(p->>'url'), me)
  returning id into v_id;
  perform public.log_activity('watch', v_id, 'create', null, (select to_jsonb(w) from public.watch_items w where w.id = v_id));
  return v_id;
end $$;

create function public.toggle_watch_vote(p_item uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_watched timestamptz;
begin
  select watched_at into v_watched from public.watch_items where id = p_item for update;
  if not found then raise exception 'not_found'; end if;
  if v_watched is not null then raise exception 'watched'; end if;
  delete from public.watch_votes where item_id = p_item and member_id = me;
  if not found then insert into public.watch_votes (item_id, member_id) values (p_item, me); end if;
end $$;

create function public.mark_watched(p_item uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_member();
  perform 1 from public.watch_items where id = p_item;
  if not found then raise exception 'not_found'; end if;
  update public.watch_items set watched_at = now() where id = p_item and watched_at is null;
  if found then
    perform public.log_activity('watch', p_item, 'update', null, (select to_jsonb(w) from public.watch_items w where w.id = p_item));
  end if;
end $$;

create function public.rate_watch(p_item uuid, p_stars int) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_watched timestamptz;
begin
  select watched_at into v_watched from public.watch_items where id = p_item;
  if not found then raise exception 'not_found'; end if;
  if v_watched is null then raise exception 'not_watched'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'bad_stars'; end if;
  insert into public.watch_ratings (item_id, member_id, stars) values (p_item, me, p_stars)
  on conflict (item_id, member_id) do update set stars = excluded.stars;
end $$;

alter publication supabase_realtime add table public.watch_items, public.watch_votes, public.watch_ratings;
