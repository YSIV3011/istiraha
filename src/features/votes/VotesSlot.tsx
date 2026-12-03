import { Link } from 'react-router-dom'
import Money from '../../components/Money'
import { useMe } from '../../data/RepoContext'
import { statusOf } from '../../lib/votes'
import { registerDashboardSlot } from '../home/slots'
import { useVotes } from './useVotes'
import './votes.css'

/** Dashboard: open votes still waiting for my ballot. */
export function VotesSlot() {
  const { meId } = useMe()
  const { data = [] } = useVotes()
  const now = new Date()
  const waiting = data.filter(v => statusOf(v, now) === 'open' && !v.ballots.some(b => b.memberId === meId))
  if (!meId || waiting.length === 0) return null
  return (
    <section className="pending-votes" aria-labelledby="dash-votes-h">
      <h2 id="dash-votes-h">تصويت ينتظرك</h2>
      <ul>
        {waiting.map(v => (
          <li key={v.id}>
            <Link to="/votes" className="pending-row">
              <span className="pending-title">{v.title}</span>
              <Money h={v.estH} />
              <span className="pending-go">صوّت</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

registerDashboardSlot('votes', VotesSlot)
