import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Avatar, { type Ring } from '../../components/Avatar'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { Vote } from '../../data/types'
import { formatRiyadh } from '../../lib/time'
import { statusOf, tally, YES_NEEDED, type VoteStatus } from '../../lib/votes'
import { useExpenseForm } from '../expenses/ExpenseFormContext'
import { safeLink, timeLeft } from './useVotes'

const STATUS_LABEL: Record<VoteStatus, string> = { open: 'مفتوح', approved: 'انقبل', rejected: 'انرفض', expired: 'انتهى بلا قرار' }

export default function VoteCard({ vote: v }: { vote: Vote }) {
  const titleId = useId()
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { openExpenseForm } = useExpenseForm()
  const [busy, setBusy] = useState(false)
  const now = new Date()
  const status = statusOf(v, now)
  const { yes, no } = tally(v.ballots)
  const mine = v.ballots.find(b => b.memberId === meId)?.choice
  const link = safeLink(v.link)
  const nameOf = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? 'واحد')
  const when = status === 'open' ? timeLeft(Date.parse(v.closesAt) - now.getTime()) : formatRiyadh(new Date(v.createdAt), 'date')

  const cast = async (choice: boolean) => {
    if (mine === choice) return
    setBusy(true)
    try {
      await repo.castBallot(v.id, choice)
    } catch (err) {
      toast((err as Error).message === 'closed' ? 'التصويت انقفل قبل صوتك' : 'ما انحسب صوتك، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
      void qc.invalidateQueries({ queryKey: qk.votes })
    }
  }

  const ring = (id: string): Ring => {
    const b = v.ballots.find(x => x.memberId === id)
    return !b ? 'none' : b.choice ? 'owed' : 'owe'
  }

  return (
    <article className={`vote-card st-${status}`} aria-labelledby={titleId}>
      <div className="vote-top">
        <h3 id={titleId}>{v.title}</h3>
        <span className="vote-status">{STATUS_LABEL[status]}</span>
      </div>
      <p className="vote-est"><span className="muted">تقريباً</span> <Money h={v.estH} /></p>
      {v.reason && <p className="vote-reason">{v.reason}</p>}
      {link && <a href={link} target="_blank" rel="noopener noreferrer" className="vote-link">افتح الرابط</a>}
      <p className="muted small vote-meta">{v.requestedBy === meId ? 'أنت طلبته' : `طلبه ${nameOf(v.requestedBy)}`}، {when}</p>

      <div className="vote-tally">
        <ul className="vote-faces" aria-label="مين صوّت">
          {members.map(m => {
            const r = ring(m.id)
            return (
              <li key={m.id} title={nameOf(m.id)}>
                <Avatar emoji={m.emoji} size={34} ring={r} dim={r === 'none'} />
              </li>
            )
          })}
        </ul>
        <span className="vote-count">
          <span className="yes">{yes} موافق</span>
          <span className="no">{no} رافض</span>
          {status === 'open' && <span className="muted">يبيله {YES_NEEDED}</span>}
        </span>
      </div>

      {status === 'open' && (
        <div className="vote-actions">
          <button type="button" className="btn vote-yes" aria-pressed={mine === true} disabled={busy} onClick={() => void cast(true)}>
            موافق <span aria-hidden="true">👍</span>
          </button>
          <button type="button" className="btn vote-no" aria-pressed={mine === false} disabled={busy} onClick={() => void cast(false)}>
            لا <span aria-hidden="true">👎</span>
          </button>
        </div>
      )}
      {status === 'approved' && !v.expenseId && (
        <button type="button" className="btn btn-primary"
          onClick={() => openExpenseForm({ forApartment: true, voteId: v.id, totalH: v.estH, title: v.title, category: 'other' })}>
          سجّل الشراء
        </button>
      )}
      {status === 'approved' && v.expenseId && (
        <Link to={`/expenses/${v.expenseId}`} className="vote-done">انسجل ✓ شوف المصروف</Link>
      )}
    </article>
  )
}
