import type { ExpenseItem } from '../data/types'
import { computeShares, type Shares } from './split'

export type OrderItem = { id: string; name: string; qty: number; priceH: number; memberIds: string[]; addedBy: string }
export type GroupOrder = {
  id: string; place: string; startedBy: string; status: 'open' | 'closed'; expenseId: string | null; createdAt: string; items: OrderItem[]
}
export type NewOrderItem = { name: string; qty: number; priceH: number; memberIds: string[] }

export const PLACE_MAX = 60
export const ITEM_NAME_MAX = 60
export const QTY_MAX = 99

/** The order's items as expense items: what close_order compares against and saves. */
export const expenseItems = (o: GroupOrder): ExpenseItem[] =>
  o.items.map(({ name, qty, priceH, memberIds }) => ({ name, qty, priceH, memberIds: [...memberIds] }))

/** Same text for the same items, whatever their order: lets the server spot an order that changed under the close sheet. */
export const itemsKey = (items: NewOrderItem[]) =>
  items.map(i => JSON.stringify([i.name, i.qty, i.priceH, i.memberIds])).sort().join('\n')

/** Each member's food before fees and discount. */
export function subtotals(o: GroupOrder, memberOrder: string[]): Shares {
  if (o.items.length === 0) return {}
  return computeShares({ method: 'items', items: o.items, feesH: 0, discountH: 0, payerId: o.startedBy }, memberOrder).shares
}

export const orderTitle = (place: string) => `طلب ${place}`.slice(0, 80)

/** Name 1–60, quantity 1–99, a positive whole price, at least one known member, no repeats. */
export function validItem(i: NewOrderItem, memberIds: string[]): boolean {
  const name = i.name.trim()
  return name.length >= 1 && name.length <= ITEM_NAME_MAX && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= QTY_MAX
    && Number.isInteger(i.priceH) && i.priceH > 0 && i.memberIds.length > 0
    && new Set(i.memberIds).size === i.memberIds.length && i.memberIds.every(id => memberIds.includes(id))
}
