// @vitest-environment node
import { beforeEach, expect, it } from 'vitest'
import { makeDb, type TestDb } from './pglite'

const five = JSON.stringify(['الكابتن', 'الدكتور', 'المهندس', 'الشيف', 'الحكم'].map(name => ({ name, emoji: '🙂' })))
let t: TestDb
let code: string
let memberIds: string[]
const uids: string[] = []

beforeEach(async () => {
  t = await makeDb()
  await t.as(t.newUid())
  code = await t.rpc<string>('setup_group', [five])
  memberIds = (await t.db.query<{ id: string }>(`select id from public.list_join_members($1)`, [code])).rows.map(r => r.id)
  uids.length = 0
  for (let i = 0; i < 5; i++) {
    uids.push(t.newUid())
    await t.as(uids[i])
    expect(await t.rpc('claim_member', [code, memberIds[i], '1234'])).toBe('ok')
  }
  await t.as(uids[0])
}, 60_000)

const vote = (extra: Record<string, unknown> = {}) => JSON.stringify({ title: 'مكيف', estH: 120000, reason: 'الحر', link: null, ...extra })
const ballots = async (id: string) =>
  (await t.db.query<{ member_id: string; choice: boolean }>(`select member_id, choice from public.vote_ballots where vote_id = $1 order by at`, [id])).rows
/** vote_status is internal (no API access): read it as the server would, then go back to the same signed-in member. */
const status = async (id: string) => {
  await t.db.exec('reset role')
  const r = await t.rpc<string>('vote_status', [id])
  await t.db.exec('set role authenticated')
  return r
}
const castAs = async (i: number, id: string, choice: boolean) => {
  await t.as(uids[i])
  try { await t.rpc('cast_ballot', [id, choice]) } finally { await t.as(uids[0]) }
}
const expense = (voteId: string | null) => JSON.stringify({
  title: 'مكيف', totalH: 125000, category: 'other', payerId: memberIds[0], splitMethod: 'equal', forApartment: true,
  note: '', source: 'manual', voteId, shares: Object.fromEntries(memberIds.map(id => [id, 25000])), items: [],
})

it('create_vote puts the requester yes on it and closes in 7 days', async () => {
  const id = await t.rpc<string>('create_vote', [vote()])
  expect(await ballots(id)).toEqual([{ member_id: memberIds[0], choice: true }])
  const v = (await t.db.query<{ days: number; requested_by: string }>(
    `select extract(epoch from closes_at - created_at) / 86400 as days, requested_by from public.votes where id = $1`, [id])).rows[0]
  expect(Number(v.days)).toBe(7)
  expect(v.requested_by).toBe(memberIds[0])
  await expect(t.rpc('create_vote', [vote({ estH: 0 })])).rejects.toThrow('bad_amount')
  await expect(t.rpc('create_vote', [vote({ title: ' ' })])).rejects.toThrow('bad_title')
})

it('a changed ballot counts once; 3 yes approves and then ballots are closed', async () => {
  const id = await t.rpc<string>('create_vote', [vote()])
  await t.rpc('cast_ballot', [id, false])
  await t.rpc('cast_ballot', [id, true])
  expect(await ballots(id)).toHaveLength(1)
  await castAs(1, id, true)
  expect(await status(id)).toBe('open')
  await castAs(2, id, true)
  expect(await status(id)).toBe('approved')
  await expect(castAs(3, id, false)).rejects.toThrow('closed')
})

it('3 no rejects; a split vote expires at closes_at', async () => {
  const no = await t.rpc<string>('create_vote', [vote()])
  for (const i of [1, 2, 3]) await castAs(i, no, false)
  expect(await status(no)).toBe('rejected')
  const split = await t.rpc<string>('create_vote', [vote()])
  await castAs(1, split, false)
  await t.db.exec('reset role')
  await t.db.query(`update public.votes set closes_at = now() - interval '1 minute' where id = $1`, [split])
  await t.as(uids[0])
  expect(await status(split)).toBe('expired')
})

it('saving an expense with an approved vote links it, once; an open vote cannot be used', async () => {
  const id = await t.rpc<string>('create_vote', [vote()])
  await castAs(1, id, true)
  await castAs(2, id, true)
  const eid = await t.rpc<string>('save_expense', [expense(id)])
  const linked = (await t.db.query<{ expense_id: string }>(`select expense_id from public.votes where id = $1`, [id])).rows[0]
  expect(linked.expense_id).toBe(eid)
  await expect(t.rpc('save_expense', [expense(id)])).rejects.toThrow('vote_used')
  const open = await t.rpc<string>('create_vote', [vote()])
  await expect(t.rpc('save_expense', [expense(open)])).rejects.toThrow('bad_vote')
})

it('editing the expense to drop the vote frees the vote again', async () => {
  const id = await t.rpc<string>('create_vote', [vote()])
  await castAs(1, id, true)
  await castAs(2, id, true)
  const eid = await t.rpc<string>('save_expense', [expense(id)])
  await t.rpc('save_expense', [JSON.stringify({ ...JSON.parse(expense(null)), id: eid })])
  const v = (await t.db.query<{ expense_id: string | null }>(`select expense_id from public.votes where id = $1`, [id])).rows[0]
  expect(v.expense_id).toBeNull()
})
