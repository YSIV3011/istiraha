import { Link } from 'react-router-dom'
import { registerDashboardSlot } from '../home/slots'
import { useOrders } from './useOrders'
import './orders.css'

/** Dashboard: every open group order, one tap to add your item. Hidden when none is open. */
export function OrdersSlot() {
  const { data = [] } = useOrders()
  const open = data.filter(o => o.status === 'open')
  if (open.length === 0) return null
  return (
    <section className="order-slot" aria-label="طلب مفتوح">
      {open.map(o => (
        <Link key={o.id} to={`/orders/${o.id}`} className="order-slot-link">
          <span aria-hidden="true">🍔</span>
          <span>طلب مفتوح من {o.place} — ضيف طلبك</span>
        </Link>
      ))}
    </section>
  )
}

registerDashboardSlot('orders', OrdersSlot)
