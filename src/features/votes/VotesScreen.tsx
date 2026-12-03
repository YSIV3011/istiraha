import { useState } from 'react'
import type { Vote } from '../../data/types'
import { statusOf } from '../../lib/votes'
import NewVoteSheet from './NewVoteSheet'
import VoteCard from './VoteCard'
import { useVotes } from './useVotes'
import './votes.css'

function Group({ title, votes }: { title: string; votes: Vote[] }) {
  if (votes.length === 0) return null
  return (
    <section className="vote-group" aria-label={title}>
      <h2>{title}</h2>
      <div className="vote-list">{votes.map(v => <VoteCard key={v.id} vote={v} />)}</div>
    </section>
  )
}

export default function VotesScreen() {
  const { data: votes = [], isLoading } = useVotes()
  const [asking, setAsking] = useState(false)
  const now = new Date()
  const by = (...s: string[]) => votes.filter(v => s.includes(statusOf(v, now)))

  return (
    <main className="screen votes">
      <div className="votes-title">
        <h1>التصويت</h1>
        <button type="button" className="btn btn-primary btn-small" onClick={() => setAsking(true)}>اطلب تصويت</button>
      </div>
      <p className="muted small votes-rule">أي شي للاستراحة بـ500 أو أكثر يبيله 3 موافقين من 5.</p>

      {isLoading && <p className="muted">لحظة…</p>}
      {!isLoading && votes.length === 0 && (
        <div className="empty">
          <p className="empty-title">ما فيه ولا تصويت 🤔</p>
          <p className="muted">يا إنكم متفقين على كل شي، يا إن محد يبي يصرف.</p>
        </div>
      )}
      <Group title="مفتوح" votes={by('open')} />
      <Group title="انقبل" votes={by('approved')} />
      <Group title="انتهى" votes={by('rejected', 'expired')} />

      {asking && <NewVoteSheet onClose={() => setAsking(false)} />}
    </main>
  )
}
