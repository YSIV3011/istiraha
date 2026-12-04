-- Plans (الطلعات): night-ins, outings, RSVPs, outing ideas and the places wishlist.
-- Same rules as src/data/memoryRepo.ts. Reads go through RLS; every write is an RPC.

create table public.nights (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  food text not null default '' check (length(food) <= 80),
  order_id uuid references public.group_orders(id) on delete set null,
  watch_item_id uuid,
  notes text not null default '' check (length(notes) <= 300),
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  reminded_eve boolean not null default false,
  reminded_2h boolean not null default false
);
create index nights_starts_at on public.nights (starts_at);

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  place_url text check (place_url is null or (length(place_url) <= 500 and place_url ~* '^https?://\S+$')),
  rough_cost_h bigint check (rough_cost_h is null or rough_cost_h >= 0),
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  outing_id uuid
);

create table public.outings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 80),
  place_url text check (place_url is null or (length(place_url) <= 500 and place_url ~* '^https?://\S+$')),
  starts_at timestamptz not null,
  notes text not null default '' check (length(notes) <= 300),
  idea_id uuid references public.ideas(id) on delete set null,
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  reminded_eve boolean not null default false,
  reminded_2h boolean not null default false
);
create index outings_starts_at on public.outings (starts_at);
alter table public.ideas add constraint ideas_outing_fk foreign key (outing_id) references public.outings(id) on delete set null;

create table public.rsvps (
  kind text not null check (kind in ('night', 'outing')),
  ref_id uuid not null,
  member_id uuid not null references public.members(id),
  answer text not null check (answer in ('in', 'out', 'maybe')),
  at timestamptz not null default now(),
  primary key (kind, ref_id, member_id)
);

create table public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  member_id uuid not null references public.members(id),
  primary key (idea_id, member_id)
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('restaurant', 'cafe', 'activity')),
  maps_url text check (maps_url is null or (length(maps_url) <= 500 and maps_url ~* '^https?://\S+$')),
  note text not null default '' check (length(note) <= 300),
  visited_at timestamptz,
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now()
);

create table public.place_ratings (
  place_id uuid not null references public.places(id) on delete cascade,
  member_id uuid not null references public.members(id),
  stars int not null check (stars between 1 and 5),
  review text not null default '' check (length(review) <= 120),
  primary key (place_id, member_id)
);

alter table public.nights enable row level security;
alter table public.outings enable row level security;
alter table public.rsvps enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.places enable row level security;
alter table public.place_ratings enable row level security;
create policy nights_read on public.nights for select using (public.is_member());
create policy outings_read on public.outings for select using (public.is_member());
create policy rsvps_read on public.rsvps for select using (public.is_member());
create policy ideas_read on public.ideas for select using (public.is_member());
create policy idea_votes_read on public.idea_votes for select using (public.is_member());
create policy places_read on public.places for select using (public.is_member());
create policy place_ratings_read on public.place_ratings for select using (public.is_member());

-- Only web links are kept; anything else becomes null (same as cleanUrl in src/lib/plans.ts).
create function public.clean_url(p text) returns text
language sql immutable as $$
  select case when length(btrim(coalesce(p, ''))) between 1 and 500 and btrim(p) ~* '^https?://\S+$' then btrim(p) end
$$;

create function public.plan_time(p text) returns timestamptz
language plpgsql stable as $$
begin
  if p is null or btrim(p) = '' then raise exception 'bad_time'; end if;
  return p::timestamptz;
exception when others then raise exception 'bad_time';
end $$;

create function public.plan_text(p text, p_max int) returns text
language plpgsql immutable as $$
declare t text := btrim(coalesce(p, ''));
begin
  if length(t) > p_max then raise exception 'bad_text'; end if;
  return t;
end $$;

create function public.save_night(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_member();
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_at timestamptz := public.plan_time(p->>'startsAt');
  v_food text := public.plan_text(p->>'food', 80);
  v_notes text := public.plan_text(p->>'notes', 300);
  v_order uuid := (select id from public.group_orders where id = nullif(p->>'orderId', '')::uuid);
  v_watch uuid := nullif(p->>'watchItemId', '')::uuid;
  v_before jsonb;
begin
  if v_id is null then
    insert into public.nights (starts_at, food, order_id, watch_item_id, notes, created_by)
    values (v_at, v_food, v_order, v_watch, v_notes, me) returning id into v_id;
    perform public.log_activity('night', v_id, 'create', null, (select to_jsonb(n) from public.nights n where n.id = v_id));
  else
    select to_jsonb(n) into v_before from public.nights n where n.id = v_id for update;
    if v_before is null then raise exception 'not_found'; end if;
    update public.nights set starts_at = v_at, food = v_food, order_id = v_order, watch_item_id = v_watch, notes = v_notes,
      reminded_eve = case when starts_at = v_at then reminded_eve else false end,
      reminded_2h = case when starts_at = v_at then reminded_2h else false end
    where id = v_id;
    perform public.log_activity('night', v_id, 'update', v_before, (select to_jsonb(n) from public.nights n where n.id = v_id));
  end if;
  return v_id;
end $$;

create function public.save_outing(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := public.require_member();
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_title text := btrim(coalesce(p->>'title', ''));
  v_at timestamptz;
  v_notes text;
  v_before jsonb;
begin
  if length(v_title) not between 1 and 80 then raise exception 'bad_title'; end if;
  v_at := public.plan_time(p->>'startsAt');
  v_notes := public.plan_text(p->>'notes', 300);
  if v_id is null then
    insert into public.outings (title, place_url, starts_at, notes, created_by)
    values (v_title, public.clean_url(p->>'placeUrl'), v_at, v_notes, me) returning id into v_id;
    perform public.log_activity('outing', v_id, 'create', null, (select to_jsonb(o) from public.outings o where o.id = v_id));
  else
    select to_jsonb(o) into v_before from public.outings o where o.id = v_id for update;
    if v_before is null then raise exception 'not_found'; end if;
    update public.outings set title = v_title, place_url = public.clean_url(p->>'placeUrl'), starts_at = v_at, notes = v_notes,
      reminded_eve = case when starts_at = v_at then reminded_eve else false end,
      reminded_2h = case when starts_at = v_at then reminded_2h else false end
    where id = v_id;
    perform public.log_activity('outing', v_id, 'update', v_before, (select to_jsonb(o) from public.outings o where o.id = v_id));
  end if;
  return v_id;
end $$;

create function public.set_rsvp(p_kind text, p_ref uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member();
begin
  if p_answer not in ('in', 'out', 'maybe') then raise exception 'bad_answer'; end if;
  if p_kind = 'night' then perform 1 from public.nights where id = p_ref;
  elsif p_kind = 'outing' then perform 1 from public.outings where id = p_ref;
  else raise exception 'not_found';
  end if;
  if not found then raise exception 'not_found'; end if;
  insert into public.rsvps (kind, ref_id, member_id, answer) values (p_kind, p_ref, me, p_answer)
  on conflict (kind, ref_id, member_id) do update set answer = excluded.answer, at = now();
end $$;

create function public.add_idea(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid; v_title text := btrim(coalesce(p->>'title', '')); v_cost bigint;
begin
  if length(v_title) not between 1 and 80 then raise exception 'bad_title'; end if;
  begin
    v_cost := (p->>'roughCostH')::bigint;
  exception when others then raise exception 'bad_cost';
  end;
  if v_cost is not null and v_cost < 0 then raise exception 'bad_cost'; end if;
  insert into public.ideas (title, place_url, rough_cost_h, created_by) values (v_title, public.clean_url(p->>'placeUrl'), v_cost, me)
  returning id into v_id;
  perform public.log_activity('idea', v_id, 'create', null, (select to_jsonb(i) from public.ideas i where i.id = v_id));
  return v_id;
end $$;

create function public.toggle_idea_vote(p_idea uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_outing uuid;
begin
  select outing_id into v_outing from public.ideas where id = p_idea for update;
  if not found then raise exception 'not_found'; end if;
  if v_outing is not null then raise exception 'promoted'; end if;
  delete from public.idea_votes where idea_id = p_idea and member_id = me;
  if not found then insert into public.idea_votes (idea_id, member_id) values (p_idea, me); end if;
end $$;

create function public.promote_idea(p_idea uuid, p_starts_at text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_idea public.ideas; v_id uuid;
begin
  select * into v_idea from public.ideas where id = p_idea for update;
  if not found then raise exception 'not_found'; end if;
  if v_idea.outing_id is not null then raise exception 'promoted'; end if;
  insert into public.outings (title, place_url, starts_at, idea_id, created_by)
  values (v_idea.title, v_idea.place_url, public.plan_time(p_starts_at), p_idea, me) returning id into v_id;
  update public.ideas set outing_id = v_id where id = p_idea;
  perform public.log_activity('outing', v_id, 'create', null, (select to_jsonb(o) from public.outings o where o.id = v_id));
  return v_id;
end $$;

create function public.save_place(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_id uuid := nullif(p->>'id', '')::uuid; v_name text := btrim(coalesce(p->>'name', '')); v_note text;
begin
  if length(v_name) not between 1 and 60 then raise exception 'bad_name'; end if;
  if coalesce(p->>'kind', '') not in ('restaurant', 'cafe', 'activity') then raise exception 'bad_kind'; end if;
  v_note := public.plan_text(p->>'note', 300);
  if v_id is null then
    insert into public.places (name, kind, maps_url, note, created_by) values (v_name, p->>'kind', public.clean_url(p->>'mapsUrl'), v_note, me)
    returning id into v_id;
    perform public.log_activity('place', v_id, 'create', null, (select to_jsonb(x) from public.places x where x.id = v_id));
  else
    update public.places set name = v_name, kind = p->>'kind', maps_url = public.clean_url(p->>'mapsUrl'), note = v_note where id = v_id;
    if not found then raise exception 'not_found'; end if;
  end if;
  return v_id;
end $$;

create function public.mark_visited(p_place uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_member();
  perform 1 from public.places where id = p_place;
  if not found then raise exception 'not_found'; end if;
  update public.places set visited_at = now() where id = p_place and visited_at is null;
  if found then
    perform public.log_activity('place', p_place, 'update', null, (select to_jsonb(x) from public.places x where x.id = p_place));
  end if;
end $$;

create function public.rate_place(p_place uuid, p_stars int, p_review text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.require_member(); v_visited timestamptz;
begin
  select visited_at into v_visited from public.places where id = p_place;
  if not found then raise exception 'not_found'; end if;
  if v_visited is null then raise exception 'not_visited'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'bad_stars'; end if;
  insert into public.place_ratings (place_id, member_id, stars, review) values (p_place, me, p_stars, public.plan_text(p_review, 120))
  on conflict (place_id, member_id) do update set stars = excluded.stars, review = excluded.review;
end $$;

alter publication supabase_realtime add table public.nights, public.outings, public.rsvps, public.ideas, public.idea_votes, public.places, public.place_ratings;
