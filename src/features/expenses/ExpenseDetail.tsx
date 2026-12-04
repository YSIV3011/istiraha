import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Avatar from '../../components/Avatar'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import { CATEGORY_EMOJI, CATEGORY_LABELS, type ActivityEntry, type Expense } from '../../data/types'
import { needsVoteBadge } from '../../lib/rules'
import { formatRiyadh } from '../../lib/time'
import { useVotes } from '../votes/useVotes'
import { useExpenseForm } from './ExpenseFormContext'
import { expenseChanges, VERB } from './history'
import './expenses.css'
import '../receipt/receipt.css'

/** The stored receipt photo, through a short-lived link; tap to open it full size. */
function ReceiptThumb({ path }: { path: string }) {
  const repo = useRepo()
  const { data: url, isError } = useQuery({ queryKey: ['receipt', path], queryFn: () => repo.receiptUrl(path), staleTime: 50 * 60_000 })
  if (isError) return <p className="muted small">الصورة ما فتحت، تأكد من النت.</p>
  if (!url) return <p className="muted small">لحظة…</p>
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="receipt-thumb">
      <img src={url} alt="صورة الفاتورة" />
    </a>
  )
}

function History({ entries, nameOf }: { entries: ActivityEntry[]; nameOf: (id: string | null) => string }) {
  return (
    <ul className="timeline" aria-label="سجل التعديلات">
      {entries.map(en => {
        const changes = en.action === 'update' && en.before && en.after
          ? expenseChanges(en.before as Expense, en.after as Expense, id => nameOf(id))
          : []
        return (
          <li key={en.id}>
            <p className="tl-head">{VERB[en.action]} {nameOf(en.actorId)}</p>
            <p className="tl-time muted">{formatRiyadh(new Date(en.at), 'datetime')}</p>
            {changes.length > 0 && (
              <ul className="tl-changes">
                {changes.map(c => (
                  <li key={c.label}>
                    <span className="chg-label">{c.label}</span>{' '}
                    {c.kind === 'money' && <><s><Money h={c.from} /></s> ← <Money h={c.to} /></>}
                    {c.kind === 'text' && <><s>{c.from}</s> ← {c.to}</>}
                    {c.kind === 'note' && c.to}
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function ExpenseDetail() {
  const { id = '' } = useParams()
  const repo = useRepo()
  const qc = useQueryClient()
  const nav = useNavigate()
  const toast = useToast()
  const { openExpenseForm } = useExpenseForm()
  const { data: members = [] } = useMembers()
  const { meId } = useMe()
  const expenses = useQuery({ queryKey: qk.expenses, queryFn: () => repo.expenses() })
  const history = useQuery({ queryKey: qk.history(id), queryFn: () => repo.history(id) })
  const { data: votes = [] } = useVotes()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const nameOf = (mid: string | null) => (mid && mid === meId ? 'أنت' : members.find(m => m.id === mid)?.name ?? 'واحد')
  const e = expenses.data?.find(x => x.id === id)

  if (expenses.isLoading) return <main className="screen"><p className="muted">لحظة…</p></main>
  if (!e) {
    return (
      <main className="screen">
        <Link to="/expenses" className="back">→ المصاريف</Link>
        <div className="empty">
          <p className="empty-title">هالمصروف انحذف أو ما عاد موجود 🤷</p>
          <Link to="/more/trash" className="btn btn-ghost">شوف المحذوفات</Link>
        </div>
      </main>
    )
  }

  const remove = async () => {
    setBusy(true)
    try {
      await repo.deleteExpense(e.id)
      toast('انحذفت. تقدر ترجعها من المحذوفات خلال 30 يوم')
    } catch (err) {
      const code = (err as Error).message
      toast(code === 'not_found' ? 'أحد حذفها قبلك 🤷' : code === 'forbidden' ? 'بس اللي أضافها يقدر يحذفها' : 'ما انحذفت، تأكد من النت', 'err')
    } finally {
      setBusy(false)
    }
    for (const key of [['expenses'], ['history'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
    nav('/expenses')
  }

  const shared = members.filter(m => (e.shares[m.id] ?? 0) > 0)
  const vote = e.voteId ? votes.find(v => v.id === e.voteId) : undefined
  return (
    <main className="screen exp-detail">
      <Link to="/expenses" className="back">→ المصاريف</Link>
      <header className="exp-hero">
        <span className="exp-cat big" aria-hidden="true">{CATEGORY_EMOJI[e.category]}</span>
        <h1>{e.title}</h1>
        <Money h={e.totalH} className="hero-amount" />
        <p className="muted">{e.payerId === meId ? 'أنت دفعت' : `دفعها ${nameOf(e.payerId)}`}، {CATEGORY_LABELS[e.category]}</p>
        <p className="muted small">{formatRiyadh(new Date(e.spentAt), 'datetime')}</p>
        {needsVoteBadge(e) && <span className="badge-warn">بدون تصويت</span>}
        {vote && <Link to="/votes" className="muted small vote-ref">انشترى بتصويت «{vote.title}» ✓</Link>}
        {vote && vote.estH !== e.totalH && <p className="muted small vote-ref">الفرق عن التقدير: <Money h={e.totalH - vote.estH} sign /></p>}
      </header>

      <section className="detail-card" aria-labelledby="shares-h">
        <h2 id="shares-h">التقسيم</h2>
        <ul className="share-list">
          {shared.map(m => (
            <li key={m.id}>
              <Avatar emoji={m.emoji} size={36} ring={m.id === e.payerId ? 'owed' : 'none'} />
              <span className="share-name">{nameOf(m.id)}{m.id === e.payerId && <span className="paid-tag">دفع</span>}</span>
              <Money h={e.shares[m.id]} />
            </li>
          ))}
        </ul>
      </section>

      {e.receiptPath && (
        <section className="detail-card" aria-labelledby="receipt-h">
          <h2 id="receipt-h">الفاتورة</h2>
          <ReceiptThumb path={e.receiptPath} />
        </section>
      )}

      {e.items.length > 0 && (
        <section className="detail-card" aria-labelledby="items-h">
          <h2 id="items-h">الأصناف</h2>
          <ul className="item-list">
            {e.items.map((it, i) => (
              <li key={i}><span>{it.qty > 1 ? `${it.qty}× ` : ''}{it.name}</span><Money h={it.priceH * it.qty} /></li>
            ))}
          </ul>
        </section>
      )}

      {e.note && <p className="detail-note">{e.note}</p>}

      {confirming ? (
        <div className="confirm-box">
          <p>متأكد؟ تقدر ترجعها من المحذوفات خلال 30 يوم.</p>
          <div className="detail-actions">
            <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>إيه احذفها</button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>لا، خلها</button>
          </div>
        </div>
      ) : e.createdBy === meId ? (
        <div className="detail-actions">
          <button type="button" className="btn btn-ghost" onClick={() => openExpenseForm({ ...e })}>عدّل</button>
          <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={() => setConfirming(true)}>احذف</button>
        </div>
      ) : (
        <p className="muted small owner-only">بس {nameOf(e.createdBy)} يقدر يعدّلها أو يحذفها، لأنه هو اللي أضافها. فيها غلط؟ كلّمه.</p>
      )}

      <section className="detail-card" aria-labelledby="history-h">
        <h2 id="history-h">السجل</h2>
        {history.data && <History entries={history.data} nameOf={nameOf} />}
      </section>
    </main>
  )
}
