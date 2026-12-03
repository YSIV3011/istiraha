export type Shares = Record<string, number>

export type SplitInput =
  | { method: 'equal'; totalH: number; participants: string[]; payerId: string }
  | { method: 'custom'; totalH: number; amounts: Shares }
  | { method: 'items'; items: { priceH: number; qty: number; memberIds: string[] }[]; feesH: number; discountH: number; payerId: string }

export type SplitErrorCode = 'no_participants' | 'custom_sum_mismatch' | 'item_without_members' | 'discount_exceeds'

export class SplitError extends Error {
  code: SplitErrorCode
  constructor(code: SplitErrorCode) {
    super(code)
    this.code = code
  }
}

const rank = (order: string[]) => (id: string) => {
  const i = order.indexOf(id)
  return i === -1 ? Number.MAX_SAFE_INTEGER : i
}

/** Split `amount` equally; leftover halalas go one each to the payer first (if sharing), then in member order. */
function distribute(amount: number, people: string[], payerId: string, order: string[], into: Shares) {
  const unique = [...new Set(people)]
  if (unique.length === 0) throw new SplitError('no_participants')
  const r = rank(order)
  const sorted = unique.sort((x, y) => (x === payerId ? -1 : y === payerId ? 1 : r(x) - r(y)))
  const base = Math.floor(amount / sorted.length)
  let rem = amount - base * sorted.length
  for (const id of sorted) {
    into[id] = (into[id] ?? 0) + base + (rem > 0 ? 1 : 0)
    if (rem > 0) rem--
  }
}

const dropZeros = (s: Shares): Shares => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== 0))
const total = (s: Shares) => Object.values(s).reduce((a, b) => a + b, 0)

export function computeShares(input: SplitInput, memberOrder: string[]): { totalH: number; shares: Shares } {
  if (input.method === 'equal') {
    const shares: Shares = {}
    distribute(input.totalH, input.participants, input.payerId, memberOrder, shares)
    return { totalH: input.totalH, shares: dropZeros(shares) }
  }

  if (input.method === 'custom') {
    if (total(input.amounts) !== input.totalH || Object.values(input.amounts).some(v => v < 0 || !Number.isInteger(v))) {
      throw new SplitError('custom_sum_mismatch')
    }
    return { totalH: input.totalH, shares: dropZeros({ ...input.amounts }) }
  }

  // items: each item split among its owners; fees equally among everyone with an item; discount pro-rata to item subtotals.
  const sub: Shares = {}
  for (const it of input.items) {
    if (it.memberIds.length === 0) throw new SplitError('item_without_members')
    distribute(it.priceH * it.qty, it.memberIds, input.payerId, memberOrder, sub)
  }
  const itemsTotal = total(sub)
  if (input.discountH > itemsTotal) throw new SplitError('discount_exceeds')

  const people = Object.keys(sub)
  const shares: Shares = { ...sub }
  if (input.feesH > 0) distribute(input.feesH, people, input.payerId, memberOrder, shares)

  if (input.discountH > 0) {
    const r = rank(memberOrder)
    const parts = people.map(id => {
      const num = input.discountH * sub[id]
      return { id, floor: Math.floor(num / itemsTotal), rem: num % itemsTotal }
    })
    let left = input.discountH - parts.reduce((a, p) => a + p.floor, 0)
    parts.sort((x, y) => y.rem - x.rem || r(x.id) - r(y.id))
    for (const p of parts) {
      const extra = left > 0 ? 1 : 0
      left -= extra
      shares[p.id] -= p.floor + extra
    }
  }

  return { totalH: itemsTotal + input.feesH - input.discountH, shares: dropZeros(shares) }
}
