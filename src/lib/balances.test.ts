import { netBalances, pairwiseDebts, simplifyDebts, type Debt, type LedgerExpense } from './balances'
import { seeded } from './testRandom'

const ids = ['a', 'b', 'c', 'd', 'e']
const sumOf = (n: Record<string, number>) => Object.values(n).reduce((x, y) => x + y, 0)

it('payer is owed the others’ shares', () => {
  expect(netBalances([{ payerId: 'a', totalH: 15000, shares: { a: 5000, b: 5000, c: 5000 } }], [], ids)).toEqual({ a: 10000, b: -5000, c: -5000, d: 0, e: 0 })
})

it('a transfer pays it down', () => {
  const n = netBalances([{ payerId: 'a', totalH: 15000, shares: { a: 5000, b: 5000, c: 5000 } }], [{ fromId: 'b', toId: 'a', amountH: 5000 }], ids)
  expect(n.b).toBe(0)
  expect(n.a).toBe(5000)
})

it('ignores deleted expenses and transfers', () => {
  const n = netBalances([{ payerId: 'a', totalH: 100, shares: { b: 100 }, deletedAt: '2026-12-01' }], [{ fromId: 'c', toId: 'd', amountH: 50, deletedAt: '2026-12-01' }], ids)
  expect(n).toEqual({ a: 0, b: 0, c: 0, d: 0, e: 0 })
})

it('simplifies a chain into one transfer', () =>
  expect(simplifyDebts({ a: -1000, b: 0, c: 1000, d: 0, e: 0 }, ids)).toEqual([{ fromId: 'a', toId: 'c', amountH: 1000 }]))

it('largest debtor pays largest creditor first', () =>
  expect(simplifyDebts({ a: 6000, b: -1000, c: -5000, d: 0, e: 0 }, ids)).toEqual([{ fromId: 'c', toId: 'a', amountH: 5000 }, { fromId: 'b', toId: 'a', amountH: 1000 }]))

it('everyone square → nothing to do', () => expect(simplifyDebts({ a: 0, b: 0, c: 0, d: 0, e: 0 }, ids)).toEqual([]))

it('pairwise nets each pair', () =>
  expect(pairwiseDebts([
    { payerId: 'a', totalH: 3000, shares: { b: 3000 } },
    { payerId: 'b', totalH: 1000, shares: { a: 1000 } }], [], ids)).toEqual([{ fromId: 'b', toId: 'a', amountH: 2000 }]))

it('pairwise counts transfers between the pair', () =>
  expect(pairwiseDebts([{ payerId: 'a', totalH: 3000, shares: { b: 3000 } }], [{ fromId: 'b', toId: 'a', amountH: 3000 }], ids)).toEqual([]))

it('editing an expense after a transfer still sums to zero', () => {
  const before: LedgerExpense = { payerId: 'a', totalH: 15000, shares: { a: 5000, b: 5000, c: 5000 } }
  const transfer = { fromId: 'b', toId: 'a', amountH: 5000 }
  expect(sumOf(netBalances([before], [transfer], ids))).toBe(0)
  const edited: LedgerExpense = { payerId: 'a', totalH: 9000, shares: { a: 3000, b: 3000, c: 3000 } }
  const n = netBalances([edited], [transfer], ids)
  expect(sumOf(n)).toBe(0)
  expect(n.b).toBe(2000) // b over-paid after the edit, so a now owes b
  expect(simplifyDebts(n, ids)).toEqual([{ fromId: 'c', toId: 'b', amountH: 2000 }, { fromId: 'c', toId: 'a', amountH: 1000 }])
})

it('property: simplified debts zero every balance in at most n-1 transfers', () => {
  const r = seeded(7)
  for (let i = 0; i < 200; i++) {
    const exps: LedgerExpense[] = Array.from({ length: r.int(1, 12) }, () => {
      const people = r.subset(ids)
      const shares = Object.fromEntries(people.map(p => [p, r.int(1, 20000)]))
      return { payerId: r.pick(ids), totalH: sumOf(shares), shares }
    })
    const net = netBalances(exps, [], ids)
    expect(sumOf(net)).toBe(0)
    const debts: Debt[] = simplifyDebts(net, ids)
    expect(debts.length).toBeLessThanOrEqual(ids.length - 1)
    const after = { ...net }
    for (const d of debts) { after[d.fromId] += d.amountH; after[d.toId] -= d.amountH; expect(d.amountH).toBeGreaterThan(0) }
    expect(Object.values(after).every(v => v === 0)).toBe(true)
  }
})
