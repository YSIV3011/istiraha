import { toActivity, toExpense, toIdea, toNight, toOrder, toPlace, toVote, toWatch, type ExpenseRow } from './supabaseRepo'

const base: ExpenseRow = {
  id: 'e1', title: 'فحم', total_h: 3000, category: 'supplies', payer_id: 'a', spent_at: '2026-12-03T19:00:00Z', split_method: 'equal',
  for_apartment: false, vote_id: null, receipt_path: null, note: '', source: 'manual', created_by: 'a',
  updated_at: '2026-12-03T19:00:00Z', deleted_at: null,
}

describe('supabase row mapping', () => {
  it('maps a table row with nested shares and items', () => {
    const e = toExpense({
      ...base,
      expense_shares: [{ member_id: 'a', share_h: 1500 }, { member_id: 'b', share_h: 1500 }],
      expense_items: [{ name: 'ب', qty: 1, price_h: 100, member_ids: ['b'], sort: 1 }, { name: 'أ', qty: 2, price_h: 50, member_ids: ['a'], sort: 0 }],
    })
    expect(e).toMatchObject({ id: 'e1', totalH: 3000, payerId: 'a', splitMethod: 'equal', forApartment: false, shares: { a: 1500, b: 1500 } })
    expect(e.items.map(i => i.name)).toEqual(['أ', 'ب'])
    expect(e.items[0]).toEqual({ name: 'أ', qty: 2, priceH: 50, memberIds: ['a'] })
  })

  it('maps an activity snapshot (expense_snapshot shape) to the same Expense shape', () => {
    const a = toActivity({
      id: 'l1', at: '2026-12-03T19:00:00Z', actor_id: 'a', entity: 'expense', entity_id: 'e1', action: 'update',
      before: { ...base, shares: { a: 3000 }, items: [] }, after: { ...base, total_h: 4000, shares: { a: 4000 }, items: [] },
    })
    expect(a).toMatchObject({ actorId: 'a', entityId: 'e1', action: 'update' })
    expect(a.before).toMatchObject({ totalH: 3000, shares: { a: 3000 } })
    expect(a.after).toMatchObject({ totalH: 4000 })
  })

  it('maps a stock snapshot from the activity log to a StockItem', () => {
    const row = { id: 's1', name: 'ثلج', emoji: '🧊', level: 'out', sort: 11, updated_by: 'a', updated_at: '2026-12-03T19:00:00Z', deleted_at: null }
    const a = toActivity({ id: 'l2', at: '2026-12-03T19:00:00Z', actor_id: 'a', entity: 'stock', entity_id: 's1', action: 'update', before: null, after: row })
    expect(a.after).toEqual({ id: 's1', name: 'ثلج', emoji: '🧊', level: 'out', sort: 11, updatedBy: 'a', updatedAt: '2026-12-03T19:00:00Z' })
  })

  it('maps a vote row with its ballots', () => {
    const v = toVote({
      id: 'v1', title: 'مكيف', est_h: 120000, reason: 'الحر', link: null, requested_by: 'a', created_at: '2026-12-03T19:00:00Z',
      closes_at: '2026-12-10T19:00:00Z', expense_id: null, vote_ballots: [{ member_id: 'a', choice: true }, { member_id: 'b', choice: false }],
    })
    expect(v).toEqual({
      id: 'v1', title: 'مكيف', estH: 120000, reason: 'الحر', link: null, requestedBy: 'a', createdAt: '2026-12-03T19:00:00Z',
      closesAt: '2026-12-10T19:00:00Z', expenseId: null, ballots: [{ memberId: 'a', choice: true }, { memberId: 'b', choice: false }],
    })
  })
})

it('toOrder keeps items in the order they were added, with numeric prices', () => {
  const o = toOrder({
    id: 'o1', place: 'البيك', started_by: 'a', status: 'open', expense_id: null, created_at: '2026-12-03T19:00:00Z',
    order_items: [
      { id: 'i2', name: 'شاورما', qty: 1, price_h: '2000' as unknown as number, member_ids: ['b'], added_by: 'b', created_at: '2026-12-03T19:05:00Z' },
      { id: 'i1', name: 'برجر', qty: 2, price_h: 2500, member_ids: ['a'], added_by: 'a', created_at: '2026-12-03T19:01:00Z' },
    ],
  })
  expect(o).toEqual({
    id: 'o1', place: 'البيك', startedBy: 'a', status: 'open', expenseId: null, createdAt: '2026-12-03T19:00:00Z',
    items: [
      { id: 'i1', name: 'برجر', qty: 2, priceH: 2500, memberIds: ['a'], addedBy: 'a' },
      { id: 'i2', name: 'شاورما', qty: 1, priceH: 2000, memberIds: ['b'], addedBy: 'b' },
    ],
  })
})

it('plan rows map to the app shapes: RSVPs by kind, vote lists, ratings and numeric costs', () => {
  const rsvps = [
    { kind: 'night' as const, ref_id: 'n1', member_id: 'a', answer: 'in' as const },
    { kind: 'outing' as const, ref_id: 'n1', member_id: 'b', answer: 'out' as const },
  ]
  expect(toNight({ id: 'n1', starts_at: '2026-12-04T21:00:00+03:00', food: 'كبسة', order_id: null, watch_item_id: null, notes: '', created_by: 'a' }, rsvps))
    .toMatchObject({ startsAt: '2026-12-04T18:00:00.000Z', rsvps: [{ memberId: 'a', answer: 'in' }] })
  expect(toIdea({ id: 'i', title: 'بولينج', place_url: null, rough_cost_h: '6000' as unknown as number, created_by: 'a', created_at: 'x', outing_id: null, idea_votes: [{ member_id: 'b' }] }))
    .toMatchObject({ roughCostH: 6000, votes: ['b'] })
  expect(toPlace({ id: 'p', name: 'كافيه', kind: 'cafe', maps_url: null, note: '', visited_at: null, created_by: 'a', created_at: 'x', place_ratings: [{ member_id: 'a', stars: 4, review: 'حلو' }] }).ratings)
    .toEqual([{ memberId: 'a', stars: 4, review: 'حلو' }])
})

it('toWatch collects votes and ratings', () => {
  expect(toWatch({ id: 'w', title: 'الدحيح', kind: 'show', url: null, created_by: 'a', created_at: 'x', watched_at: null, watch_votes: [{ member_id: 'b' }], watch_ratings: [{ member_id: 'c', stars: 4 }] }))
    .toMatchObject({ votes: ['b'], ratings: [{ memberId: 'c', stars: 4 }], watchedAt: null })
})

describe('fetchAll', () => {
  it('pages past the server row cap (1000) so balances see every expense', async () => {
    const { fetchAll } = await import('./supabaseRepo')
    const rows = Array.from({ length: 2500 }, (_, i) => ({ n: i }))
    const asked: [number, number][] = []
    const all = await fetchAll<{ n: number }>((from, to) => {
      asked.push([from, to])
      return Promise.resolve({ data: rows.slice(from, Math.min(to + 1, from + 1000)), error: null })
    })
    expect(all).toHaveLength(2500)
    expect(all[2499]).toEqual({ n: 2499 })
    expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })

  it('stops after one short page and passes errors on', async () => {
    const { fetchAll } = await import('./supabaseRepo')
    let calls = 0
    expect(await fetchAll(() => { calls++; return Promise.resolve({ data: [{ a: 1 }], error: null }) })).toEqual([{ a: 1 }])
    expect(calls).toBe(1)
    await expect(fetchAll(() => Promise.resolve({ data: null, error: { message: 'boom', code: 'X' } }))).rejects.toThrow()
  })
})
