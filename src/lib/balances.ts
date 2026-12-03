import type { Shares } from './split'

export type LedgerExpense = { payerId: string; totalH: number; shares: Shares; deletedAt?: string | null }
export type LedgerTransfer = { fromId: string; toId: string; amountH: number; deletedAt?: string | null }
export type Debt = { fromId: string; toId: string; amountH: number }

const live = <T extends { deletedAt?: string | null }>(xs: T[]) => xs.filter(x => !x.deletedAt)

/** Net position per member: positive = the group owes him, negative = he owes. Always sums to zero. */
export function netBalances(exps: LedgerExpense[], transfers: LedgerTransfer[], memberIds: string[]): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(memberIds.map(id => [id, 0]))
  const add = (id: string, h: number) => { net[id] = (net[id] ?? 0) + h }
  for (const e of live(exps)) {
    add(e.payerId, e.totalH)
    for (const [id, share] of Object.entries(e.shares)) add(id, -share)
  }
  for (const t of live(transfers)) {
    add(t.fromId, t.amountH)
    add(t.toId, -t.amountH)
  }
  return net
}

/** Fewest transfers: repeatedly match the biggest debtor with the biggest creditor (ties by member order). */
export function simplifyDebts(net: Record<string, number>, memberOrder: string[]): Debt[] {
  const pos = (id: string) => { const i = memberOrder.indexOf(id); return i === -1 ? Infinity : i }
  const bal = { ...net }
  const out: Debt[] = []
  for (;;) {
    const ids = Object.keys(bal)
    const debtor = ids.filter(id => bal[id] < 0).sort((x, y) => bal[x] - bal[y] || pos(x) - pos(y))[0]
    const creditor = ids.filter(id => bal[id] > 0).sort((x, y) => bal[y] - bal[x] || pos(x) - pos(y))[0]
    if (!debtor || !creditor) return out
    const amountH = Math.min(-bal[debtor], bal[creditor])
    out.push({ fromId: debtor, toId: creditor, amountH })
    bal[debtor] += amountH
    bal[creditor] -= amountH
  }
}

/** Who owes whom, pair by pair, without simplifying across people. */
export function pairwiseDebts(exps: LedgerExpense[], transfers: LedgerTransfer[], memberOrder: string[]): Debt[] {
  const owes = new Map<string, number>() // "from|to" → halalas from owes to
  const add = (from: string, to: string, h: number) => {
    if (from === to) return
    owes.set(`${from}|${to}`, (owes.get(`${from}|${to}`) ?? 0) + h)
  }
  for (const e of live(exps)) for (const [id, share] of Object.entries(e.shares)) add(id, e.payerId, share)
  for (const t of live(transfers)) add(t.toId, t.fromId, t.amountH)

  const pos = (id: string) => { const i = memberOrder.indexOf(id); return i === -1 ? Infinity : i }
  const people = [...new Set([...owes.keys()].flatMap(k => k.split('|')))].sort((x, y) => pos(x) - pos(y))
  const out: Debt[] = []
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const [x, y] = [people[i], people[j]]
      const diff = (owes.get(`${x}|${y}`) ?? 0) - (owes.get(`${y}|${x}`) ?? 0)
      if (diff > 0) out.push({ fromId: x, toId: y, amountH: diff })
      if (diff < 0) out.push({ fromId: y, toId: x, amountH: -diff })
    }
  }
  return out
}
