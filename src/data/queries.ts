import type { QueryKey } from '@tanstack/react-query'

export const qk = {
  groupStatus: ['groupStatus'] as const,
  me: ['me'] as const,
  members: ['members'] as const,
  attendance: (day: string) => ['attendance', day] as const,
  expenses: ['expenses', 'live'] as const,
  trash: ['expenses', 'trash'] as const,
  history: (id: string) => ['history', id] as const,
  activity: ['activity'] as const,
  transfers: ['transfers'] as const,
  stock: ['stock'] as const,
  votes: ['votes'] as const,
  prefs: ['prefs'] as const,
  orders: ['orders'] as const,
}

/** Which cached queries go stale when a table changes (realtime). Tables not listed invalidate [table]. */
export const TABLE_KEYS: Record<string, QueryKey[]> = {
  members: [qk.members],
  attendance: [['attendance']],
  expenses: [['expenses'], ['history'], ['activity']],
  expense_shares: [['expenses']],
  expense_items: [['expenses']],
  activity_log: [['history'], ['activity']],
  transfers: [['transfers'], ['activity']],
  stock_items: [qk.stock],
  votes: [qk.votes],
  vote_ballots: [qk.votes],
  notification_prefs: [qk.prefs],
  group_orders: [qk.orders],
  order_items: [qk.orders],
}
