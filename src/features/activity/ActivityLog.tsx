import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Money from '../../components/Money'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { ActivityEntry, Expense, StockItem, Transfer, Vote } from '../../data/types'
import { LEVEL_LABEL } from '../../lib/stock'
import { formatRiyadh } from '../../lib/time'
import '../settings/settings.css'
import './activity.css'

/** Verb per action: third person for others, first person for me. */
const VERBS: Record<ActivityEntry['action'], [string, string]> = {
  create: ['سجّل', 'سجّلت'],
  update: ['عدّل', 'عدّلت'],
  delete: ['حذف', 'حذفت'],
  restore: ['رجّع', 'رجّعت'],
}

export default function ActivityLog() {
  const repo = useRepo()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data, isLoading } = useQuery({ queryKey: qk.activity, queryFn: () => repo.activity(100) })
  const name = (id: string | null) => (id && id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? 'واحد')

  const describe = (en: ActivityEntry) => {
    const verb = VERBS[en.action][en.actorId === meId ? 1 : 0]
    const snap = (en.after ?? en.before) as Expense | Transfer | StockItem | Vote | null
    if (en.entity === 'expense' && snap) {
      const e = snap as Expense
      return { text: `${name(en.actorId)} ${verb} مصروف «${e.title}»`, amountH: e.totalH, to: `/expenses/${en.entityId}` }
    }
    if (en.entity === 'transfer' && snap) {
      const t = snap as Transfer
      const what = en.action === 'delete' ? 'تحويل (تراجع عنه)' : 'تحويل'
      return { text: `${name(en.actorId)} ${verb} ${what}: ${name(t.fromId)} لـ ${name(t.toId)}`, amountH: t.amountH, to: '/balances' }
    }
    if (en.entity === 'vote' && snap) {
      const v = snap as Vote
      const who = name(en.actorId)
      return { text: `${who} ${en.actorId === meId ? 'طلبت' : 'طلب'} تصويت على «${v.title}»`, amountH: v.estH, to: '/votes' }
    }
    if (en.entity === 'order' && snap) {
      const o = snap as unknown as { place: string; status: string }
      const mine = en.actorId === meId
      const what = en.action === 'create' ? (mine ? 'فتحت' : 'فتح') + ' طلب جماعي من' : (mine ? 'سكّرت' : 'سكّر') + ' طلب'
      return { text: `${name(en.actorId)} ${what} «${o.place}»`, amountH: null, to: `/orders/${en.entityId}` }
    }
    if ((en.entity === 'night' || en.entity === 'outing' || en.entity === 'idea' || en.entity === 'place') && snap) {
      const p = snap as unknown as { title?: string; name?: string; food?: string; visitedAt?: string | null }
      const mine = en.actorId === meId
      const what = en.entity === 'night' ? `جلسة${p.food ? ` «${p.food}»` : ''}`
        : en.entity === 'outing' ? `طلعة «${p.title}»`
        : en.entity === 'idea' ? `فكرة طلعة «${p.title}»`
        : en.action === 'update' && p.visitedAt ? `إنكم جربتوا «${p.name}»` : `مكان «${p.name}» للقائمة`
      const did = en.entity === 'place' && en.action === 'update' && p.visitedAt ? (mine ? 'سجّلت' : 'سجّل') : verb
      return { text: `${name(en.actorId)} ${did} ${what}`, amountH: null, to: '/plans' }
    }
    if (en.entity === 'watch' && snap) {
      const w = snap as unknown as { title: string; watchedAt: string | null }
      const mine = en.actorId === meId
      const text = en.action === 'update' && w.watchedAt ? `${name(en.actorId)} ${mine ? 'قلت' : 'قال'} إنكم شفتوا «${w.title}»` : `${name(en.actorId)} ${verb} «${w.title}» في وش نشوف`
      return { text, amountH: null, to: '/more/watch' }
    }
    if (en.entity === 'stock' && snap) {
      const s = snap as StockItem
      const level = en.action === 'update' ? `: ${LEVEL_LABEL[s.level]}` : ''
      return { text: `${name(en.actorId)} ${verb} غرض «${s.name}»${level}`, amountH: null, to: '/stock' }
    }
    return { text: `${name(en.actorId)} ${verb}`, amountH: null, to: null }
  }

  return (
    <main className="screen">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>سجل النشاط</h1>
      {isLoading && <p className="muted">لحظة…</p>}
      {data?.length === 0 && <div className="empty"><p className="empty-title">هادي هنا. محد سوّى شي للحين 🦗</p></div>}
      <ul className="activity-list" aria-label="سجل النشاط">
        {data?.map(en => {
          const d = describe(en)
          const body = (
            <>
              <span className="act-text">
                <span>{d.text}</span>
                <span className="muted small">{formatRiyadh(new Date(en.at), 'datetime')}</span>
              </span>
              {d.amountH !== null && <Money h={d.amountH} />}
            </>
          )
          return <li key={en.id}>{d.to ? <Link to={d.to} className="act-row">{body}</Link> : <div className="act-row">{body}</div>}</li>
        })}
      </ul>
    </main>
  )
}
