import { computeShares, SplitError, type Shares } from './split'
import { seeded } from './testRandom'

const order = ['a', 'b', 'c', 'd', 'e']
const sum = (s: Shares) => Object.values(s).reduce((x, y) => x + y, 0)

it('equal: payer absorbs the remainder', () =>
  expect(computeShares({ method: 'equal', totalH: 10000, participants: ['a', 'b', 'c'], payerId: 'a' }, order).shares).toEqual({ a: 3334, b: 3333, c: 3333 }))

it('equal: payer not sharing → remainder in member order', () =>
  expect(computeShares({ method: 'equal', totalH: 101, participants: ['c', 'b'], payerId: 'a' }, order).shares).toEqual({ b: 51, c: 50 }))

it('equal: nobody to split with', () => {
  expect(() => computeShares({ method: 'equal', totalH: 100, participants: [], payerId: 'a' }, order)).toThrow(SplitError)
  try { computeShares({ method: 'equal', totalH: 100, participants: [], payerId: 'a' }, order) } catch (e) { expect((e as SplitError).code).toBe('no_participants') }
})

it('equal: tiny total leaves out zero shares', () =>
  expect(computeShares({ method: 'equal', totalH: 2, participants: ['a', 'b', 'c'], payerId: 'c' }, order).shares).toEqual({ c: 1, a: 1 }))

it('custom must add up', () =>
  expect(() => computeShares({ method: 'custom', totalH: 1000, amounts: { a: 600, b: 300 } }, order)).toThrow('custom_sum_mismatch'))

it('custom that adds up is kept, zeros dropped', () =>
  expect(computeShares({ method: 'custom', totalH: 1000, amounts: { a: 600, b: 400, c: 0 } }, order)).toEqual({ totalH: 1000, shares: { a: 600, b: 400 } }))

it('items with shared fries, fees and discount', () => {
  const r = computeShares({ method: 'items', payerId: 'a', feesH: 1000, discountH: 1000, items: [
    { priceH: 2500, qty: 1, memberIds: ['a'] }, { priceH: 2000, qty: 1, memberIds: ['b'] }, { priceH: 1500, qty: 1, memberIds: ['a', 'b'] }] }, order)
  expect(r).toEqual({ totalH: 6000, shares: { a: 3208, b: 2792 } })
})

it('items: quantity multiplies the price', () =>
  expect(computeShares({ method: 'items', payerId: 'a', feesH: 0, discountH: 0, items: [{ priceH: 300, qty: 3, memberIds: ['b'] }] }, order)).toEqual({ totalH: 900, shares: { b: 900 } }))

it('items: an item nobody owns', () =>
  expect(() => computeShares({ method: 'items', payerId: 'a', feesH: 0, discountH: 0, items: [{ priceH: 100, qty: 1, memberIds: [] }] }, order)).toThrow('item_without_members'))

it('discount larger than the bill', () =>
  expect(() => computeShares({ method: 'items', payerId: 'a', feesH: 0, discountH: 5000, items: [{ priceH: 1000, qty: 1, memberIds: ['a'] }] }, order)).toThrow('discount_exceeds'))

it('shares always add up (200 seeded random cases, all three methods)', () => {
  const r = seeded(42)
  for (let i = 0; i < 200; i++) {
    const kind = r.pick(['equal', 'custom', 'items'] as const)
    if (kind === 'equal') {
      const out = computeShares({ method: 'equal', totalH: r.int(1, 500000), participants: r.subset(order), payerId: r.pick(order) }, order)
      expect(sum(out.shares)).toBe(out.totalH)
    } else if (kind === 'custom') {
      const people = r.subset(order)
      const amounts = Object.fromEntries(people.map(p => [p, r.int(1, 90000)]))
      const out = computeShares({ method: 'custom', totalH: sum(amounts), amounts }, order)
      expect(sum(out.shares)).toBe(out.totalH)
    } else {
      const items = Array.from({ length: r.int(1, 8) }, () => ({ priceH: r.int(1, 9000), qty: r.int(1, 4), memberIds: r.subset(order) }))
      const itemsTotal = items.reduce((s, it) => s + it.priceH * it.qty, 0)
      const feesH = r.int(0, 2500)
      const out = computeShares({ method: 'items', items, feesH, discountH: r.int(0, itemsTotal), payerId: r.pick(order) }, order)
      expect(sum(out.shares)).toBe(out.totalH)
      expect(Object.values(out.shares).every(v => v > 0)).toBe(true)
    }
  }
})
