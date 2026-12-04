import { useQuery } from '@tanstack/react-query'
import { qk } from '../../data/queries'
import { useMembers, useRepo } from '../../data/RepoContext'
import { computeMonthlyReport, type MonthlyReport } from '../../lib/roast'
import { useVotes } from '../votes/useVotes'

const RIYADH = '+03:00'
const nextMonth = (m: string) => {
  const [y, mm] = m.split('-').map(Number)
  return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`
}

/** Everything the month's report needs, then the report itself (computed on read, never stored). */
export function useReport(month: string): { report: MonthlyReport | null; firstExpenseAt: string | null; isLoading: boolean; isError: boolean } {
  const repo = useRepo()
  const members = useMembers()
  const expenses = useQuery({ queryKey: qk.expenses, queryFn: () => repo.expenses() })
  const transfers = useQuery({ queryKey: qk.transfers, queryFn: () => repo.transfers() })
  const votes = useVotes()
  const attendance = useQuery({ queryKey: ['attendance', 'month', month], queryFn: () => repo.attendanceMonth(month) })
  const activity = useQuery({
    queryKey: ['activity', 'stock', month],
    queryFn: () => repo.activityBetween('stock', new Date(`${month}-01T00:00:00${RIYADH}`).toISOString(), new Date(`${nextMonth(month)}-01T00:00:00${RIYADH}`).toISOString()),
  })
  const all = [members, expenses, transfers, votes, attendance, activity]
  const isLoading = all.some(q => q.isLoading)
  const isError = all.some(q => q.isError)
  const order = (members.data ?? []).map(m => m.id)
  const report = isLoading || isError ? null : computeMonthlyReport(month, {
    expenses: expenses.data ?? [], transfers: transfers.data ?? [], votes: votes.data ?? [], attendance: attendance.data ?? [], activity: activity.data ?? [],
  }, order, new Date())
  const firstExpenseAt = (expenses.data ?? []).filter(e => !e.deletedAt).reduce<string | null>((f, e) => (!f || e.spentAt < f ? e.spentAt : f), null)
  return { report, firstExpenseAt, isLoading, isError }
}
