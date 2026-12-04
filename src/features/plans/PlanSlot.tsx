import { Link } from 'react-router-dom'
import { useMe } from '../../data/RepoContext'
import { nextUpcoming, RSVP_LABEL } from '../../lib/plans'
import { formatRiyadh } from '../../lib/time'
import { registerDashboardSlot } from '../home/slots'
import { useNights, useOutings } from './usePlans'
import './plans.css'

/** Dashboard: the next night-in or outing, and whether I answered. */
export function PlanSlot() {
  const { meId } = useMe()
  const { data: nights = [] } = useNights()
  const { data: outings = [] } = useOutings()
  const next = nextUpcoming(nights, outings, new Date())
  if (!next) return null
  const mine = next.item.rsvps.find(r => r.memberId === meId)?.answer
  const going = next.item.rsvps.filter(r => r.answer === 'in').length
  const what = next.kind === 'night' ? `جلسة${next.item.food ? `: ${next.item.food}` : ''}` : next.item.title
  return (
    <section className="plan-slot" aria-labelledby="dash-plan-h">
      <h2 id="dash-plan-h">الخطة الجاية</h2>
      <Link to="/plans" className="plan-slot-row">
        <span className="plan-slot-what">{what}</span>
        <span className="muted small">{formatRiyadh(new Date(next.item.startsAt), 'datetime')}</span>
        <span className="plan-slot-rsvp">{mine ? `ردك: ${RSVP_LABEL[mine]}` : 'ما رديت 👀'} <span className="muted">({going} جايين)</span></span>
      </Link>
    </section>
  )
}

registerDashboardSlot('plan', PlanSlot)
