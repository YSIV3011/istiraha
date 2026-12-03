import type { QueryKey } from '@tanstack/react-query'

export const qk = {
  groupStatus: ['groupStatus'] as const,
  me: ['me'] as const,
  members: ['members'] as const,
  attendance: (day: string) => ['attendance', day] as const,
}

/** Which cached queries go stale when a table changes (realtime). Tables not listed invalidate [table]. */
export const TABLE_KEYS: Record<string, QueryKey[]> = {
  members: [qk.members],
  attendance: [['attendance']],
}
