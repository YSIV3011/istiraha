import { useQuery } from '@tanstack/react-query'
import { useJokeLine } from '../jokes/useJokes'
import { Link } from 'react-router-dom'
import Money from '../../components/Money'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import { CATEGORY_EMOJI, type Expense, type Member } from '../../data/types'
import { needsVoteBadge } from '../../lib/rules'
import { formatRiyadh, riyadhDate } from '../../lib/time'
import { useExpenseForm } from './ExpenseFormContext'
import './expenses.css'

export function dayLabel(iso: string, now = new Date()): string {
  const d = riyadhDate(new Date(iso))
  if (d === riyadhDate(now)) return 'اليوم'
  if (d === riyadhDate(new Date(now.getTime() - 86_400_000))) return 'أمس'
  return formatRiyadh(new Date(iso), 'date')
}

/** What this expense means for me: lent (green), owe (pink), or nothing. */
export function MyShare({ e, meId }: { e: Expense; meId: string | null }) {
  if (!meId) return null
  const mine = e.shares[meId] ?? 0
  if (e.payerId === meId) {
    const lent = e.totalH - mine
    return lent > 0 ? <span className="my-share">لك <Money h={lent} tone="owed" /></span> : <span className="my-share muted">عليك بس</span>
  }
  if (mine > 0) return <span className="my-share">عليك <Money h={mine} tone="owe" /></span>
  return <span className="my-share muted">ما تخصك</span>
}

export function ExpenseRow({ e, meId, byId }: { e: Expense; meId: string | null; byId: Map<string, Member> }) {
  const payer = e.payerId === meId ? 'أنت دفعت' : `دفعها ${byId.get(e.payerId)?.name ?? '؟'}`
  return (
    <Link to={`/expenses/${e.id}`} className="exp-row">
      <span className="exp-cat" aria-hidden="true">{CATEGORY_EMOJI[e.category]}</span>
      <span className="exp-main">
        <span className="exp-title">{e.title}</span>
        <span className="exp-sub">
          {payer}
          {needsVoteBadge(e) && <span className="badge-warn">بدون تصويت</span>}
        </span>
      </span>
      <span className="exp-amounts">
        <Money h={e.totalH} className="exp-total" />
        <MyShare e={e} meId={meId} />
      </span>
    </Link>
  )
}

export default function ExpenseList() {
  const repo = useRepo()
  const { data: expenses, isLoading, isError, refetch } = useQuery({ queryKey: qk.expenses, queryFn: () => repo.expenses() })
  const emptyLine = useJokeLine('empty_expenses')
  const errorLine = useJokeLine('error')
  const { data: members = [] } = useMembers()
  const { meId } = useMe()
  const { openExpenseForm } = useExpenseForm()
  const byId = new Map(members.map(m => [m.id, m]))

  const groups: [string, Expense[]][] = []
  for (const e of expenses ?? []) {
    const label = dayLabel(e.spentAt)
    const last = groups[groups.length - 1]
    if (last && last[0] === label) last[1].push(e)
    else groups.push([label, [e]])
  }

  return (
    <main className="screen">
      <h1>المصاريف</h1>
      {isLoading && <p className="muted">لحظة…</p>}
      {isError && (
        <div className="empty">
          <p>ما قدرنا نجيب المصاريف. {errorLine}</p>
          <button type="button" className="btn btn-ghost" onClick={() => refetch()}>جرّب مرة ثانية</button>
        </div>
      )}
      {expenses?.length === 0 && (
        <div className="empty">
          <p className="empty-title">ما فيه مصاريف للحين</p>
          <p className="muted">{emptyLine}</p>
          <button type="button" className="btn btn-primary" onClick={() => openExpenseForm()}>سجّل أول مصروف</button>
        </div>
      )}
      {groups.map(([label, list]) => (
        <section key={label} className="exp-day" aria-label={label}>
          <h2 className="exp-day-h">{label}</h2>
          <ul className="exp-list">
            {list.map(e => <li key={e.id}><ExpenseRow e={e} meId={meId} byId={byId} /></li>)}
          </ul>
        </section>
      ))}
    </main>
  )
}
