// @vitest-environment node
// scripts/audit.sql (run against the live database by .github/workflows/audit.yml) must run, stay silent on a healthy
// database, catch a change made behind the app's back, and never print names, titles or amounts.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let m: string[]

const statements = readFileSync(join(process.cwd(), 'scripts', 'audit.sql'), 'utf8')
  .split('\n').filter(l => !l.startsWith('\\') && !l.startsWith('--')).join('\n')
  .split(/;\s*\n/).map(s => s.trim()).filter(s => s && !/^(begin|rollback)/i.test(s))

async function audit() {
  await t.as(null)
  const out: Record<string, unknown>[][] = []
  for (const s of statements) out.push((await t.db.query<Record<string, unknown>>(s)).rows)
  return out
}

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  const code = await t.rpc<string>('setup_group', [five])
  m = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  await t.as(t.newUid())
  await t.rpc('claim_member', [code, m[0], '1234'])
  const e = (extra = {}) => JSON.stringify({ title: 'شاورما سرية', totalH: 1501, category: 'food', payerId: m[0], splitMethod: 'equal',
    forApartment: false, note: '', source: 'manual', shares: { [m[0]]: 501, [m[1]]: 500, [m[2]]: 500 }, items: [], ...extra })
  const id = await t.rpc<string>('save_expense', [e()])
  await t.rpc('save_expense', [e({ id, totalH: 900, shares: { [m[0]]: 300, [m[1]]: 600 } })])
  await t.rpc('add_transfer', [m[1], m[0], 250])
}, 60_000)

it('a healthy database: shares add up, balances sum to zero, everything matches its log', async () => {
  const [counts, sums, balance, unlogged, changes] = await audit()
  expect(counts[0]).toMatchObject({ live_expenses: 1, live_transfers: 1 })
  expect(Number(sums[0].bad_share_sums)).toBe(0)
  expect(Number(balance[0].balances_sum)).toBe(0)
  expect(Number(unlogged[0].expenses_not_matching_their_log)).toBe(0)
  expect(changes.map(c => [c.entity, c.action, c.by_whom])).toEqual([
    ['expense', 'create', 'creator'], ['expense', 'update', 'creator'], ['transfer', 'create', 'creator']])
  expect(changes[1].fields_changed).toBe('shares,total_h')
})

it('catches an expense changed behind the app (no log entry)', async () => {
  await t.as(null)
  await t.db.query(`update public.expense_shares set share_h = share_h + 100 where share_h = 300`)
  const [, sums, , unlogged] = await audit()
  expect(Number(sums[0].bad_share_sums)).toBe(1)
  expect(Number(unlogged[0].expenses_not_matching_their_log)).toBe(1)
})

it('prints no names, titles or amounts', async () => {
  const text = JSON.stringify(await audit())
  for (const secret of ['شاورما', 'الكابتن', 'الدكتور', '900', '250', '1501']) expect(text).not.toContain(secret)
})
