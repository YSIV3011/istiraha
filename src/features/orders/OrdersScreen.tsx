import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMe, useMembers } from '../../data/RepoContext'
import StartOrderSheet from './StartOrderSheet'
import { useOrders } from './useOrders'
import './orders.css'

/** Open orders first, then the last closed ones. */
export default function OrdersScreen() {
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: orders = [], isLoading } = useOrders()
  const [starting, setStarting] = useState(false)
  const nameOf = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? 'واحد')
  const open = orders.filter(o => o.status === 'open')
  const closed = orders.filter(o => o.status === 'closed').slice(0, 15)
  const row = (o: (typeof orders)[number]) => (
    <li key={o.id}>
      <Link to={`/orders/${o.id}`} className="orders-row">
        <span className="orders-place">{o.place}</span>
        <span className="muted small">{nameOf(o.startedBy)}، {o.items.length} أصناف</span>
      </Link>
    </li>
  )

  return (
    <main className="screen">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>الطلبات</h1>
      <button type="button" className="btn btn-primary orders-start" onClick={() => setStarting(true)}>
        ابدأ طلب جماعي <span aria-hidden="true">🍔</span>
      </button>
      {isLoading && <p className="muted">لحظة…</p>}
      {open.length > 0 && (<><h2 className="orders-h">مفتوحة</h2><ul className="orders-list" aria-label="مفتوحة">{open.map(row)}</ul></>)}
      {closed.length > 0 && (<><h2 className="orders-h">انسكّرت</h2><ul className="orders-list" aria-label="انسكّرت">{closed.map(row)}</ul></>)}
      {!isLoading && orders.length === 0 && (
        <div className="empty"><p className="empty-title">ولا طلب للحين. غريبة، كنت أحسبكم تاكلون أكثر من كذا 🤔</p></div>
      )}
      {starting && <StartOrderSheet onClose={() => setStarting(false)} />}
    </main>
  )
}
