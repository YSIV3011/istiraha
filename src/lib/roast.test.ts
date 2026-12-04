import type { ActivityEntry, Attendance, Expense, Transfer, Vote } from '../data/types'
import { computeMonthlyReport, monthsSince, previousMonth } from './roast'

const M = ['a', 'b', 'c', 'd', 'e']

const exp = (id: string, o: Partial<Expense> & Pick<Expense, 'payerId' | 'totalH' | 'shares' | 'spentAt'>): Expense => ({
  id, title: id, category: 'food', splitMethod: 'custom', forApartment: false, voteId: null, receiptPath: null, note: '', source: 'manual',
  items: [], createdBy: o.payerId, updatedAt: o.spentAt, deletedAt: null, ...o,
})
const tr = (id: string, fromId: string, toId: string, amountH: number, createdAt: string, deletedAt: string | null = null): Transfer =>
  ({ id, fromId, toId, amountH, createdAt, createdBy: fromId, deletedAt })
const att = (memberId: string, day: string, status: Attendance['status']): Attendance => ({ memberId, day, status, eta: null })
const out = (actorId: string, at: string): ActivityEntry =>
  ({ id: `${actorId}${at}`, at, actorId, entity: 'stock', entityId: 's1', action: 'update', before: { level: 'low' }, after: { level: 'out' } })
const vote = (requestedBy: string, createdAt: string): Vote =>
  ({ id: `${requestedBy}${createdAt}`, title: 'x', estH: 60000, reason: '', link: null, requestedBy, createdAt, closesAt: createdAt, expenseId: null, ballots: [] })

const expenses = [
  exp('e1', { payerId: 'a', totalH: 30000, shares: { a: 10000, b: 10000, c: 10000 }, spentAt: '2026-11-05T18:00:00Z' }),
  exp('e2', { payerId: 'b', totalH: 20000, shares: { b: 5000, c: 15000 }, spentAt: '2026-11-10T18:00:00Z', category: 'outing' }),
  exp('deleted', { payerId: 'c', totalH: 100000, shares: { c: 100000 }, spentAt: '2026-11-11T18:00:00Z', category: 'fun', deletedAt: '2026-11-12T00:00:00Z' }),
  exp('december', { payerId: 'd', totalH: 9999, shares: { d: 9999 }, spentAt: '2026-11-30T21:30:00Z' }),
  exp('stock', { payerId: 'e', totalH: 1000, shares: { e: 1000 }, spentAt: '2026-11-12T10:00:00Z', category: 'supplies', source: 'stock' }),
]
const transfers = [tr('t1', 'c', 'a', 5000, '2026-11-20T10:00:00Z'), tr('gone', 'c', 'b', 15000, '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z')]
const attendance = [
  att('a', '2026-11-01', 'here'), att('a', '2026-11-02', 'coming'), att('a', '2026-11-03', 'here'), att('b', '2026-11-01', 'here'),
  att('c', '2026-11-01', 'not'), att('e', '2026-11-02', 'here'), att('e', '2026-11-03', 'here'), att('d', '2026-12-01', 'here'),
]
const activity = [out('b', '2026-11-03T10:00:00Z'), out('b', '2026-11-15T10:00:00Z'), out('e', '2026-11-12T09:00:00Z'), out('b', '2026-10-20T10:00:00Z')]
const votes = [vote('d', '2026-11-04T10:00:00Z'), vote('a', '2026-11-05T10:00:00Z'), vote('d', '2026-11-06T10:00:00Z'), vote('a', '2026-11-07T10:00:00Z'),
  vote('c', '2026-10-01T10:00:00Z'), vote('c', '2026-10-02T10:00:00Z'), vote('c', '2026-10-03T10:00:00Z')]
const data = { expenses, transfers, attendance, activity, votes }

it('a fixture month gives every award to the right person with the right value', () => {
  const r = computeMonthlyReport('2026-11', data, M)
  expect(r.month).toBe('2026-11')
  expect(r.totalH).toBe(51000)
  expect(r.byCategory).toEqual({ food: 30000, outing: 20000, supplies: 1000 })
  expect(r.awards).toEqual({
    karim: { memberId: 'a', value: 30000 },
    madyoon: { memberId: 'c', value: 20000 },
    hader: { memberId: 'a', value: 3 },
    ghayeb: { memberId: 'c', value: 0 },
    yikhallis: { memberId: 'b', value: 2 },
    abta: { memberId: 'c', value: 26 },
    talab: { memberId: 'a', value: 2 },
  })
})

it('a month still running counts only the days that have ended', () => {
  const r = computeMonthlyReport('2026-11', data, M, new Date('2026-11-12T12:00:00Z'))
  expect(r.awards.abta).toEqual({ memberId: 'c', value: 7 })
})

it('a tie goes to the member who comes first', () => {
  const r = computeMonthlyReport('2026-11', { ...data, votes: [vote('e', '2026-11-04T10:00:00Z'), vote('b', '2026-11-05T10:00:00Z')] }, M)
  expect(r.awards.talab).toEqual({ memberId: 'b', value: 1 })
})

it('deleted expenses and transfers do not count', () => {
  const r = computeMonthlyReport('2026-11', data, M)
  expect(r.byCategory.fun).toBeUndefined()
  expect(r.awards.karim?.memberId).not.toBe('c')
})

it('an expense at 00:30 Riyadh on 1 December counts in December', () => {
  const r = computeMonthlyReport('2026-12', data, M)
  expect(r.totalH).toBe(9999)
  expect(r.awards.karim).toEqual({ memberId: 'd', value: 9999 })
})

it('an empty month has no awards, and ghayeb is null when nobody recorded attendance', () => {
  const r = computeMonthlyReport('2026-09', data, M)
  expect(r.totalH).toBe(0)
  expect(Object.values(r.awards).every(a => a === null)).toBe(true)
})

it('months run from the first expense to now, newest first; the default is last month', () => {
  expect(previousMonth(new Date('2026-12-01T00:30:00+03:00'))).toBe('2026-11')
  expect(previousMonth(new Date('2026-01-15T12:00:00Z'))).toBe('2025-12')
  expect(monthsSince('2026-10-31T22:00:00Z', new Date('2027-01-02T00:00:00Z'))).toEqual(['2027-01', '2026-12', '2026-11'])
})
