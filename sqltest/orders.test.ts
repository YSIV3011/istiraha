// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let memberIds: string[]
const uids: string[] = []

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  uids.length = 0
  for (let i = 0; i < 2; i++) {
    uids.push(t.newUid())
    await t.as(uids[i])
    expect(await t.rpc('claim_member', [code, memberIds[i], '1234'])).toBe('ok')
  }
  await t.as(uids[0])
}, 60_000)

async function asDoctor<T>(fn: () => Promise<T>): Promise<T> {
  await t.as(uids[1])
  try { return await fn() } finally { await t.as(uids[0]) }
}

const item = (name: string, priceH: number, members: string[], qty = 1) => JSON.stringify({ name, qty, priceH, memberIds: members })
const close = (items: unknown[], shares: Record<string, number>, totalH: number) => JSON.stringify({
  title: '', totalH, category: 'food', payerId: memberIds[0], splitMethod: 'items', forApartment: false,
  note: '', source: 'order', spentAt: '2026-12-03T19:00:00Z', shares, items,
})

it('closing an order saves one expense with the order items and marks it closed', async () => {
  const id = await t.rpc<string>('start_order', ['البيك'])
  await t.rpc('add_order_item', [id, item('برجر', 2500, [memberIds[0]])])
  await asDoctor(() => t.rpc('add_order_item', [id, item('شاورما', 2000, [memberIds[1]])]))
  const items = [
    { name: 'برجر', qty: 1, priceH: 2500, memberIds: [memberIds[0]] },
    { name: 'شاورما', qty: 1, priceH: 2000, memberIds: [memberIds[1]] },
  ]
  const eid = await t.rpc<string>('close_order', [id, close([...items].reverse(), { [memberIds[0]]: 2500, [memberIds[1]]: 2000 }, 4500)])
  const e = (await t.db.query<{ title: string; source: string; split_method: string }>(`select title, source, split_method from public.expenses where id = $1`, [eid])).rows[0]
  expect(e).toEqual({ title: 'طلب البيك', source: 'order', split_method: 'items' })
  const o = (await t.db.query<{ status: string; expense_id: string }>(`select status, expense_id from public.group_orders where id = $1`, [id])).rows[0]
  expect(o).toEqual({ status: 'closed', expense_id: eid })
  await expect(t.rpc('add_order_item', [id, item('بيبسي', 300, [memberIds[0]])])).rejects.toThrow('closed')
})

it('only the starter closes, and an order that changed since the preview is refused', async () => {
  const id = await asDoctor(() => t.rpc<string>('start_order', ['هرفي']))
  await t.rpc('add_order_item', [id, item('وجبة', 2300, [memberIds[0]])])
  const one = [{ name: 'وجبة', qty: 1, priceH: 2300, memberIds: [memberIds[0]] }]
  await expect(t.rpc('close_order', [id, close(one, { [memberIds[0]]: 2300 }, 2300)])).rejects.toThrow('forbidden')
  await asDoctor(() => t.rpc('add_order_item', [id, item('آيسكريم', 500, [memberIds[1]])]))
  await expect(asDoctor(() => t.rpc('close_order', [id, close(one, { [memberIds[0]]: 2300 }, 2300)]))).rejects.toThrow('items_changed')
})

it('rejects bad items, and only the adder or the starter removes one', async () => {
  const id = await t.rpc<string>('start_order', ['كودو'])
  await expect(t.rpc('add_order_item', [id, item(' ', 1000, [memberIds[0]])])).rejects.toThrow('bad_item')
  await expect(t.rpc('add_order_item', [id, item('x', 0, [memberIds[0]])])).rejects.toThrow('bad_item')
  await expect(t.rpc('add_order_item', [id, item('x', 100, [])])).rejects.toThrow('bad_item')
  await expect(t.rpc('add_order_item', [id, item('x', 100, [memberIds[0], memberIds[0]])])).rejects.toThrow('bad_item')
  const mine = await t.rpc<string>('add_order_item', [id, item('برجر', 2000, [memberIds[0]])])
  const theirs = await asDoctor(() => t.rpc<string>('add_order_item', [id, item('شاورما', 1500, [memberIds[1]])]))
  await expect(asDoctor(() => t.rpc('remove_order_item', [mine]))).rejects.toThrow('forbidden')
  await t.rpc('remove_order_item', [theirs])
  const left = (await t.db.query<{ name: string }>(`select name from public.order_items where order_id = $1`, [id])).rows
  expect(left).toEqual([{ name: 'برجر' }])
})
