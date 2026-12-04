// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let memberIds: string[]
let me: string

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  me = t.newUid()
  await t.as(me)
  expect(await t.rpc('claim_member', [code, memberIds[0], '1234'])).toBe('ok')
}, 60_000)

const items = async () =>
  (await t.db.query<{ id: string; name: string; level: string; updated_by: string | null }>(
    `select id, name, level, updated_by from public.stock_items where deleted_at is null order by sort`)).rows
const idOf = async (name: string) => (await items()).find(i => i.name === name)!.id
const levelOf = async (name: string) => (await items()).find(i => i.name === name)!.level

const fiveWay = (totalH: number) => Object.fromEntries(memberIds.map(id => [id, totalH / 5]))
const purchase = (extra: Record<string, unknown> = {}) => JSON.stringify({
  title: 'ثلج، ماي', totalH: 5000, category: 'supplies', payerId: memberIds[0], splitMethod: 'equal', forApartment: true,
  note: '', source: 'stock', spentAt: '2026-12-03T19:00:00Z', shares: fiveWay(5000), items: [], ...extra,
})

it('seeds the twelve items, all available', async () => {
  const rows = await items()
  expect(rows.map(r => r.name)).toEqual([
    'ماي', 'شاهي', 'قهوة', 'سكر', 'حليب', 'مشروبات غازية', 'سناكس', 'مناديل', 'أكياس زبالة', 'صابون مواعين', 'كاسات وصحون ورق', 'ثلج',
  ])
  expect(rows.every(r => r.level === 'ok')).toBe(true)
})

it('set_stock_level records who changed it and logs it as stock', async () => {
  const ice = await idOf('ثلج')
  await t.rpc('set_stock_level', [ice, 'out'])
  expect((await items()).find(i => i.id === ice)).toMatchObject({ level: 'out', updated_by: memberIds[0] })
  const log = (await t.db.query<{ entity: string; action: string; actor_id: string }>(
    `select entity, action, actor_id from public.activity_log where entity_id = $1`, [ice])).rows
  expect(log).toEqual([{ entity: 'stock', action: 'update', actor_id: memberIds[0] }])
  await expect(t.rpc('set_stock_level', [ice, 'gone'])).rejects.toThrow('bad_level')
})

it('outsiders cannot change levels, and members cannot write the table directly', async () => {
  const ice = await idOf('ثلج')
  await t.as(t.newUid())
  await expect(t.rpc('set_stock_level', [ice, 'out'])).rejects.toThrow('not_member')
  await t.as(me)
  await expect(t.db.query(`update public.stock_items set level = 'out' where id = $1`, [ice])).rejects.toThrow(/permission denied/)
  expect(await levelOf('ثلج')).toBe('ok')
})

it('buy_stock saves a stock expense and puts the bought items back to ok', async () => {
  const [ice, water] = [await idOf('ثلج'), await idOf('ماي')]
  await t.rpc('set_stock_level', [ice, 'out'])
  await t.rpc('set_stock_level', [water, 'low'])
  const id = await t.rpc<string>('buy_stock', [[ice, water], purchase()])
  const e = (await t.db.query<{ source: string; for_apartment: boolean; total_h: string }>(
    `select source, for_apartment, total_h from public.expenses where id = $1`, [id])).rows[0]
  expect(e).toMatchObject({ source: 'stock', for_apartment: true })
  expect(Number(e.total_h)).toBe(5000)
  expect(await levelOf('ثلج')).toBe('ok')
  expect(await levelOf('ماي')).toBe('ok')
})

it('buy_stock with bad shares changes nothing: the whole transaction rolls back', async () => {
  const ice = await idOf('ثلج')
  await t.rpc('set_stock_level', [ice, 'out'])
  await expect(t.rpc('buy_stock', [[ice], purchase({ shares: { [memberIds[0]]: 100 } })])).rejects.toThrow('shares_mismatch')
  expect(await levelOf('ثلج')).toBe('out')
  expect((await t.db.query(`select 1 from public.expenses`)).rows).toHaveLength(0)
})

it('members can add and remove items', async () => {
  const id = await t.rpc<string>('add_stock_item', ['فحم', '🔥'])
  expect((await items()).at(-1)).toMatchObject({ id, name: 'فحم', level: 'ok' })
  await expect(t.rpc('add_stock_item', ['   ', '🔥'])).rejects.toThrow('bad_name')
  await t.rpc('remove_stock_item', [await idOf('ثلج')])
  expect((await items()).map(i => i.name)).not.toContain('ثلج')
})
