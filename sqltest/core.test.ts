// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let code: string
let memberIds: string[]

async function join(uid: string, memberIndex: number, pin = '1234') {
  await t.as(uid)
  return t.rpc<string>('claim_member', [code, memberIds[memberIndex], pin])
}

const expense = (extra: Record<string, unknown> = {}) => ({
  title: 'شاورما', totalH: 1500, category: 'food', payerId: memberIds[0], splitMethod: 'equal', forApartment: false,
  note: '', source: 'manual', spentAt: '2026-12-03T19:00:00Z',
  shares: { [memberIds[0]]: 500, [memberIds[1]]: 500, [memberIds[2]]: 500 }, items: [], ...extra,
})

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  expect(await t.rpc('group_status')).toBe('empty')
  code = await t.rpc<string>('setup_group', [five])
  const rows = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows
  memberIds = rows.map(r => r.id)
}, 60_000)

it('setup needs five and runs once', async () => {
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  expect(memberIds).toHaveLength(5)
  expect(await t.rpc('group_status')).toBe('ready')
  await expect(t.rpc('setup_group', [five])).rejects.toThrow('already_setup')
})

it('setup rejects four members', async () => {
  const fresh = await makeDb()
  await fresh.as(fresh.newUid())
  const four = JSON.stringify(['أ', 'ب', 'ج', 'د'].map(name => ({ name, emoji: '🙂' })))
  await expect(fresh.rpc('setup_group', [four])).rejects.toThrow('need_five')
}, 60_000)

it('a bad code is refused', async () => {
  await expect(t.db.query(`select * from public.list_join_members('ZZZZZZ')`)).rejects.toThrow('bad_code')
  await t.as(t.newUid())
  expect(await t.rpc('claim_member', ['ZZZZZZ', memberIds[0], '1234'])).toBe('bad_code')
})

it('claim with a new PIN binds the device; code is case-insensitive', async () => {
  await t.as(t.newUid())
  expect(await t.rpc('claim_member', [` ${code.toLowerCase()} `, memberIds[0], '1234'])).toBe('ok')
  expect(await t.rpc('current_member_id')).toBe(memberIds[0])
  const pins = (await t.db.query<{ has_pin: boolean }>(`select has_pin from public.list_join_members($1)`, [code])).rows
  expect(pins[0].has_pin).toBe(true)
})

it('members can never read PIN hashes or lock state', async () => {
  await join(t.newUid(), 0)
  const row = (await t.db.query<Record<string, unknown>>(`select * from public.members limit 1`)).rows[0]
  expect(Object.keys(row)).not.toContain('pin_hash')
  expect(Object.keys(row)).not.toContain('failed_pins')
  await expect(t.db.query(`select * from public.member_secrets`)).rejects.toThrow(/permission denied/)
})

it('a new PIN must be 4 digits', async () => {
  expect(await join(t.newUid(), 0, '12a4')).toBe('bad_pin')
})

it('locks after 5 wrong PINs', async () => {
  expect(await join(t.newUid(), 1, '4321')).toBe('ok')
  const thief = t.newUid()
  for (let i = 0; i < 5; i++) expect(await join(thief, 1, '0000')).toBe('bad_pin')
  expect(await join(thief, 1, '4321')).toBe('locked')
  await t.as(null)
  await t.db.exec(`update public.member_secrets set locked_until = now() - interval '1 second'`)
  expect(await join(thief, 1, '4321')).toBe('ok')
})

it('save_expense rejects shares that do not add up', async () => {
  await join(t.newUid(), 0)
  const p = expense({ totalH: 1000, shares: { [memberIds[0]]: 600, [memberIds[1]]: 300 } })
  await expect(t.rpc('save_expense', [JSON.stringify(p)])).rejects.toThrow('shares_mismatch')
})

it('save, edit, delete, restore, with activity log', async () => {
  await join(t.newUid(), 0)
  const id = await t.rpc<string>('save_expense', [JSON.stringify(expense())])
  await t.rpc('save_expense', [JSON.stringify(expense({ id, totalH: 900, shares: { [memberIds[0]]: 300, [memberIds[1]]: 300, [memberIds[2]]: 300 } }))])
  const e = (await t.db.query<{ total_h: number }>(`select total_h from public.expenses where id = $1`, [id])).rows[0]
  expect(Number(e.total_h)).toBe(900)
  await t.rpc('delete_expense', [id])
  await expect(t.rpc('save_expense', [JSON.stringify(expense({ id }))])).rejects.toThrow('not_found')
  await t.rpc('restore_expense', [id])
  const log = (await t.db.query<{ action: string }>(`select action from public.activity_log where entity_id = $1`, [id])).rows.map(r => r.action)
  expect(log.sort()).toEqual(['create', 'delete', 'restore', 'update'])
})

it('only the member who added an expense can edit, delete or restore it', async () => {
  await join(t.newUid(), 0)
  const id = await t.rpc<string>('save_expense', [JSON.stringify(expense())])
  await join(t.newUid(), 1) // in the split, but didn't add it
  await expect(t.rpc('save_expense', [JSON.stringify(expense({ id, title: 'تغيير' }))])).rejects.toThrow('forbidden')
  await expect(t.rpc('delete_expense', [id])).rejects.toThrow('forbidden')
  const mine = await t.rpc<string>('save_expense', [JSON.stringify(expense({ title: 'حقي' }))])
  await t.rpc('delete_expense', [mine])
  await join(t.newUid(), 0)
  await expect(t.rpc('restore_expense', [mine])).rejects.toThrow('forbidden')
  await t.rpc('delete_expense', [id])
  await t.rpc('restore_expense', [id])
  const row = (await t.db.query<{ title: string; deleted_at: string | null }>(`select title, deleted_at from public.expenses where id = $1`, [id])).rows[0]
  expect(row).toEqual({ title: 'شاورما', deleted_at: null })
})

it('restore is refused after 30 days', async () => {
  await join(t.newUid(), 0)
  const id = await t.rpc<string>('save_expense', [JSON.stringify(expense())])
  await t.rpc('delete_expense', [id])
  await t.as(null)
  await t.db.query(`update public.expenses set deleted_at = now() - interval '31 days' where id = $1`, [id])
  await join(t.newUid(), 0)
  await expect(t.rpc('restore_expense', [id])).rejects.toThrow('too_old')
})

it('outsiders see nothing and nobody writes tables directly', async () => {
  await join(t.newUid(), 0)
  await t.rpc('save_expense', [JSON.stringify(expense())])
  await t.as(t.newUid()) // signed in anonymously, never joined
  expect((await t.db.query(`select * from public.expenses`)).rows).toHaveLength(0)
  expect((await t.db.query(`select * from public.members`)).rows).toHaveLength(0)
  await expect(t.rpc('save_expense', [JSON.stringify(expense())])).rejects.toThrow('not_member')
  await join(t.newUid(), 1)
  await expect(t.db.query(`insert into public.transfers (from_id, to_id, amount_h) values ($1, $2, 100)`, [memberIds[0], memberIds[1]])).rejects.toThrow()
})

it('transfers and attendance go through RPCs', async () => {
  await join(t.newUid(), 1)
  const tid = await t.rpc<string>('add_transfer', [memberIds[1], memberIds[0], 2500])
  expect(tid).toBeTruthy()
  await t.rpc('set_attendance', ['2026-12-03', 'coming', '21:00'])
  const att = (await t.db.query<{ member_id: string; status: string }>(`select member_id, status from public.attendance`)).rows
  expect(att).toEqual([{ member_id: memberIds[1], status: 'coming' }])
})
