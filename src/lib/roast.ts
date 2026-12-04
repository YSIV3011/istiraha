/** تقرير الفضايح: the monthly report, computed from the data whenever it is read. Nothing is stored. */
import type { ActivityEntry, Attendance, Category, Expense, Transfer, Vote } from '../data/types'
import { netBalances } from './balances'
import { riyadhMonthKey } from './time'

export type AwardKey = 'karim' | 'madyoon' | 'hader' | 'ghayeb' | 'yikhallis' | 'abta' | 'talab'
export type Award = { memberId: string; value: number } | null
export type MonthlyReport = { month: string; totalH: number; byCategory: Partial<Record<Category, number>>; awards: Record<AwardKey, Award> }
export type ReportData = { expenses: Expense[]; transfers: Transfer[]; attendance: Attendance[]; activity: ActivityEntry[]; votes: Vote[] }

export const AWARD_ORDER: AwardKey[] = ['karim', 'madyoon', 'hader', 'ghayeb', 'yikhallis', 'abta', 'talab']
export const AWARD_TITLE: Record<AwardKey, string> = {
  karim: 'الكريم', madyoon: 'المديون / بخيل الشهر', hader: 'الحاضر الدائم', ghayeb: 'الغايب',
  yikhallis: 'يخلّص ولا يشتري', abta: 'أبطأ واحد يسدد', talab: 'أكثر واحد يطلب تصويت',
}

/** A late payer is someone whose day ended more than 50 SAR in the red. */
const ABTA_THRESHOLD_H = -5000
const RIYADH = '+03:00'

/** "2026-11" → its first instant, and the first instant of the next month, as epoch ms (Riyadh calendar). */
function monthBounds(month: string): [number, number] {
  const [y, m] = month.split('-').map(Number)
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  return [Date.parse(`${month}-01T00:00:00${RIYADH}`), Date.parse(`${next}-01T00:00:00${RIYADH}`)]
}

/** First in member order wins a tie; a winning value of 0 means nobody gets it. */
function top(values: Record<string, number>, order: string[], pick: 'max' | 'min' = 'max', allowZero = false): Award {
  let best: Award = null
  for (const id of order) {
    const v = values[id] ?? 0
    if (!best || (pick === 'max' ? v > best.value : v < best.value)) best = { memberId: id, value: v }
  }
  if (!best || (!allowZero && best.value <= 0)) return null
  return best
}

const countBy = <T,>(list: T[], key: (x: T) => string, order: string[]) => {
  const out: Record<string, number> = Object.fromEntries(order.map(id => [id, 0]))
  for (const x of list) {
    const k = key(x)
    if (k in out) out[k] += 1
  }
  return out
}

/** now: days that have not ended yet are not counted (a month still running). */
export function computeMonthlyReport(month: string, d: ReportData, memberOrder: string[], now: Date = new Date(8.64e15)): MonthlyReport {
  const [start, end] = monthBounds(month)
  const inMonth = (iso: string) => riyadhMonthKey(new Date(iso)) === month
  const live = d.expenses.filter(e => !e.deletedAt)
  const liveTransfers = d.transfers.filter(t => !t.deletedAt)
  const monthExpenses = live.filter(e => inMonth(e.spentAt))

  const byCategory: Partial<Record<Category, number>> = {}
  for (const e of monthExpenses) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.totalH
  const totalH = monthExpenses.reduce((s, e) => s + e.totalH, 0)

  const paid: Record<string, number> = Object.fromEntries(memberOrder.map(id => [id, 0]))
  for (const e of monthExpenses) if (e.payerId in paid) paid[e.payerId] += e.totalH

  /** Everyone's all-time net balance at an instant. */
  const netAt = (t: number) => netBalances(
    live.filter(e => Date.parse(e.spentAt) < t), liveTransfers.filter(x => Date.parse(x.createdAt) < t), memberOrder)

  const endNet = netAt(end)
  const owed = Object.fromEntries(memberOrder.map(id => [id, Math.max(0, -(endNet[id] ?? 0))]))

  const redDays: Record<string, number> = Object.fromEntries(memberOrder.map(id => [id, 0]))
  for (let dayEnd = start + 86_400_000; dayEnd <= Math.min(end, now.getTime()); dayEnd += 86_400_000) {
    const net = netAt(dayEnd)
    for (const id of memberOrder) if ((net[id] ?? 0) < ABTA_THRESHOLD_H) redDays[id] += 1
  }

  const monthAttendance = d.attendance.filter(a => a.day.startsWith(`${month}-`))
  const present = countBy(monthAttendance.filter(a => a.status === 'here' || a.status === 'coming'), a => a.memberId, memberOrder)

  const outs = countBy(d.activity.filter(a => a.entity === 'stock' && a.actorId && inMonth(a.at)
    && (a.after as { level?: string } | null)?.level === 'out'), a => a.actorId!, memberOrder)
  const restocks = countBy(monthExpenses.filter(e => e.source === 'stock'), e => e.payerId, memberOrder)
  const takers = Object.fromEntries(memberOrder.map(id => [id, outs[id] - restocks[id]]))

  return {
    month, totalH, byCategory,
    awards: {
      karim: top(paid, memberOrder),
      madyoon: top(owed, memberOrder),
      hader: top(present, memberOrder),
      ghayeb: monthAttendance.length === 0 ? null : top(present, memberOrder, 'min', true),
      yikhallis: top(takers, memberOrder),
      abta: top(redDays, memberOrder),
      talab: top(countBy(d.votes.filter(v => inMonth(v.createdAt)), v => v.requestedBy, memberOrder), memberOrder),
    },
  }
}

/** The month before the one we are in, Riyadh time. */
export function previousMonth(now: Date): string {
  const [y, m] = riyadhMonthKey(now).split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** Every month from the first expense's to now, newest first. */
export function monthsSince(firstIso: string | null, now: Date): string[] {
  if (!firstIso) return []
  const first = riyadhMonthKey(new Date(firstIso))
  const out: string[] = []
  for (let m = riyadhMonthKey(now); m >= first && out.length < 240; ) {
    out.push(m)
    const [y, mm] = m.split('-').map(Number)
    m = mm === 1 ? `${y - 1}-12` : `${y}-${String(mm - 1).padStart(2, '0')}`
  }
  return out
}

/** Arabic month name for "2026-11". */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('ar-SA-u-nu-latn-ca-gregory', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-15T00:00:00Z`))
}
