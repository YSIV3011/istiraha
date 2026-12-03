import { useState } from 'react'
import Avatar, { type Ring } from '../../components/Avatar'
import { useMe, useMembers } from '../../data/RepoContext'
import { statusLabel, type Attendance } from '../../lib/attendance'
import StatusSheet from './StatusSheet'
import { useTonight } from './useTonight'
import './attendance.css'

const RING: Record<Attendance['status'], Ring> = { here: 'owed', coming: 'accent', not: 'none' }

function summary(att: Attendance[], memberCount: number): string {
  const count = (st: Attendance['status']) => att.filter(a => a.status === st).length
  const [here, coming, not] = [count('here'), count('coming'), count('not')]
  if (att.length === 0) return 'محد حدد للحين'
  if (not >= memberCount && memberCount > 0) return 'كلكم معتذرين؟ استراحة أشباح 👻'
  const part = (n: number, one: string, many: string) => (n === 1 ? `واحد ${one}` : `${n} ${many}`)
  return [
    here && part(here, 'موجود', 'موجودين'),
    coming && part(coming, 'جاي', 'جايين'),
    not && part(not, 'معتذر', 'معتذرين'),
  ].filter(Boolean).join('، ')
}

export default function TonightStrip() {
  const { data: members = [] } = useMembers()
  const { meId } = useMe()
  const { attendance, set } = useTonight()
  const [open, setOpen] = useState(false)
  const byMember = new Map(attendance.map(a => [a.memberId, a]))

  return (
    <section className="tonight" aria-labelledby="tonight-h">
      <header className="tonight-head">
        <h2 id="tonight-h">الليلة</h2>
        <span className="muted">{summary(attendance, members.length)}</span>
      </header>
      <ul className="tonight-list">
        {members.map(m => {
          const a = byMember.get(m.id)
          return (
            <li key={m.id} data-testid={`tonight-${m.id}`} className={`tonight-member st-${a?.status ?? 'unknown'}`}>
              <Avatar emoji={m.emoji} ring={a ? RING[a.status] : 'none'} dim={a?.status === 'not'} />
              <span className="tonight-name">{m.id === meId ? 'أنت' : m.name}</span>
              <span className="tonight-status">{statusLabel(a)}</span>
            </li>
          )
        })}
      </ul>
      {set.isError && <p className="tonight-error" role="alert">ما انحفظ وضعك، تأكد من النت وجرّب.</p>}
      <button type="button" className="btn btn-ghost tonight-cta" onClick={() => setOpen(true)}>وش وضعك الليلة؟</button>
      <StatusSheet
        open={open}
        onClose={() => setOpen(false)}
        current={meId ? byMember.get(meId) : undefined}
        onPick={(status, eta) => { set.mutate({ status, eta }); setOpen(false) }}
      />
    </section>
  )
}
