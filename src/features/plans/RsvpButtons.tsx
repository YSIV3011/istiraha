import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { RSVP_LABEL, type Rsvp, type RsvpAnswer, type RsvpKind } from '../../lib/plans'

const ANSWERS: RsvpAnswer[] = ['in', 'maybe', 'out']
const GROUP_LABEL: Record<RsvpAnswer, string> = { in: 'جايين', maybe: 'يمكن', out: 'مو جايين' }

/** جاي / يمكن / مو جاي for me, and who answered what for everyone. */
export default function RsvpButtons({ kind, refId, rsvps }: { kind: RsvpKind; refId: string; rsvps: Rsvp[] }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const mine = rsvps.find(r => r.memberId === meId)?.answer
  const name = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? '')

  const answer = async (a: RsvpAnswer) => {
    try {
      await repo.rsvp(kind, refId, a)
      await qc.invalidateQueries({ queryKey: kind === 'night' ? qk.nights : qk.outings })
    } catch {
      toast('ما وصل ردك، تأكد من النت 📡', 'err')
    }
  }

  const silent = members.filter(m => !rsvps.some(r => r.memberId === m.id))
  return (
    <div className="rsvp">
      <div className="rsvp-buttons" role="group" aria-label="جاي؟">
        {ANSWERS.map(a => (
          <button key={a} type="button" className={`rsvp-btn rsvp-${a}`} aria-pressed={mine === a} onClick={() => void answer(a)}>
            {RSVP_LABEL[a]}
          </button>
        ))}
      </div>
      <ul className="rsvp-who">
        {ANSWERS.map(a => {
          const who = members.filter(m => rsvps.some(r => r.memberId === m.id && r.answer === a))
          return who.length > 0 && <li key={a} className={`who-${a}`}>{GROUP_LABEL[a]}: {who.map(m => name(m.id)).join('، ')}</li>
        })}
        {silent.length > 0 && <li className="who-silent">ما رد: {silent.map(m => name(m.id)).join('، ')}</li>}
      </ul>
    </div>
  )
}
