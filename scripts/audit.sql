-- Read-only health check of the live data. Prints NO names, titles, notes or amounts:
-- only counts, dates, categories, the kind of change, and which fields changed. The repo's run logs are public.
begin read only;

\echo '== 1. Counts'
select
  (select count(*) from public.expenses where deleted_at is null) as live_expenses,
  (select count(*) from public.expenses where deleted_at is not null) as deleted_expenses,
  (select count(*) from public.transfers where deleted_at is null) as live_transfers,
  (select count(*) from public.transfers where deleted_at is not null) as deleted_transfers;

\echo '== 2. Every expense: shares add up to its total (expect 0 bad)'
select count(*) as bad_share_sums from public.expenses e
where e.deleted_at is null
  and e.total_h <> coalesce((select sum(s.share_h) from public.expense_shares s where s.expense_id = e.id), 0);

\echo '== 3. Everyone''s balances add up to zero (expect 0)'
with paid as (
  select e.payer_id m, sum(e.total_h) v from public.expenses e where e.deleted_at is null group by 1),
owed as (
  select s.member_id m, sum(s.share_h) v from public.expense_shares s join public.expenses e on e.id = s.expense_id where e.deleted_at is null group by 1),
sent as (select from_id m, sum(amount_h) v from public.transfers where deleted_at is null group by 1),
got  as (select to_id m, sum(amount_h) v from public.transfers where deleted_at is null group by 1)
select coalesce(sum(coalesce(p.v,0) - coalesce(o.v,0) + coalesce(sn.v,0) - coalesce(g.v,0)), 0) as balances_sum
from public.members mb
left join paid p on p.m = mb.id left join owed o on o.m = mb.id
left join sent sn on sn.m = mb.id left join got g on g.m = mb.id;

\echo '== 4. Changes made outside the app''s logged path (expect 0)'
with last as (
  select distinct on (entity_id) entity_id, after from public.activity_log
  where entity = 'expense' order by entity_id, at desc, id desc)
select count(*) as expenses_not_matching_their_log from public.expenses e
left join last l on l.entity_id = e.id
where l.after is null
   or (public.expense_snapshot(e.id) - 'updated_at' - 'deleted_at') <> (l.after - 'updated_at' - 'deleted_at')
   or (e.deleted_at is null) <> (l.after->>'deleted_at' is null);

\echo '== 5. Every change, oldest first (no names or amounts)'
select to_char(a.at at time zone 'Asia/Riyadh', 'MM-DD HH24:MI') as riyadh_time,
       a.entity, a.action, left(a.entity_id::text, 6) as ref,
       coalesce(a.after->>'category', a.before->>'category', '') as category,
       coalesce(a.after->>'source', a.before->>'source', '') as source,
       case when a.actor_id is null then 'system'
            when a.actor_id = coalesce((a.after->>'created_by')::uuid, (a.before->>'created_by')::uuid) then 'creator'
            else 'someone else' end as by_whom,
       coalesce((select string_agg(k, ',' order by k) from (
          select key k from jsonb_each(coalesce(a.after, '{}')) x
          where a.action = 'update' and key not in ('updated_at')
            and x.value is distinct from a.before->key) d), '') as fields_changed
from public.activity_log a
where a.entity in ('expense', 'transfer')
order by a.at, a.id;

rollback;
