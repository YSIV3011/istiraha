export type AttendanceStatus = 'here' | 'coming' | 'not'
export type Attendance = { memberId: string; day: string; status: AttendanceStatus; eta: string | null }

/** ETA chips in the status sheet: evening hours, then "late". */
export const ETA_OPTIONS = ['8', '9', '10', '11', 'late'] as const

export function etaLabel(eta: string): string {
  return eta === 'late' ? 'متأخر' : `${eta}م`
}

/** The words under each avatar, so status never depends on the ring colour alone. */
export function statusLabel(a: Attendance | undefined): string {
  if (!a) return 'ما حدد'
  if (a.status === 'here') return 'موجود'
  if (a.status === 'not') return 'مو جاي'
  return a.eta ? `جاي ${etaLabel(a.eta)}` : 'جاي'
}

/** Who a new expense is split between by default: whoever is here or coming tonight, else everyone. */
export function defaultParticipants(att: Attendance[], memberOrder: string[]): string[] {
  const going = new Set(att.filter(a => a.status === 'here' || a.status === 'coming').map(a => a.memberId))
  const list = memberOrder.filter(id => going.has(id))
  return list.length > 0 ? list : [...memberOrder]
}
