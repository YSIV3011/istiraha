import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { GroupOrder } from '../../data/types'
import { parseSAR } from '../../lib/money'
import { ITEM_NAME_MAX, QTY_MAX, subtotals } from '../../lib/orders'
import CloseOrderSheet from './CloseOrderSheet'
import { useOrders } from './useOrders'
import '../expenses/expenses.css'
import './orders.css'

/** My item: name, unit price, quantity, and who shares it with me. */
function AddItemForm({ order }: { order: GroupOrder }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [qty, setQty] = useState(1)
  const [withIds, setWithIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const priceH = parseSAR(price)
  const priceBad = price.trim() !== '' && priceH === null
  const canAdd = !!meId && name.trim().length > 0 && priceH !== null && priceH > 0 && !busy
  const others = members.filter(m => m.id !== meId)
  const toggle = (id: string) => setWithIds(w => (w.includes(id) ? w.filter(x => x !== id) : [...w, id]))

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!canAdd || priceH === null || !meId) return
    const memberIds = members.map(m => m.id).filter(id => id === meId || withIds.includes(id))
    setBusy(true)
    setError(null)
    try {
      await repo.addOrderItem(order.id, { name, qty, priceH, memberIds })
      await qc.invalidateQueries({ queryKey: qk.orders })
      setName('')
      setPrice('')
      setQty(1)
      setWithIds([])
    } catch (err) {
      if ((err as Error).message === 'closed') setError('الطلب انسكّر قبل لا تضيف. كلّم اللي فتحه 😅')
      else {
        setError('ما انضاف، تأكد من النت. اللي كتبته باقي.')
        toast('ما انضاف 📡', 'err')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="xform order-add" aria-label="ضيف طلبك" onSubmit={add} noValidate>
      <h2>ضيف طلبك</h2>
      <div className="field">
        <label htmlFor="item-name" className="field-label">وش طلبت؟</label>
        <input id="item-name" maxLength={ITEM_NAME_MAX} placeholder="مسحب حار، بيبسي…" value={name} onChange={e => setName(e.target.value)} />
      </div>
      <div className="order-add-row">
        <div className="amount-field">
          <label htmlFor="item-price" className="field-label">السعر</label>
          <div className={`amount-box small-box${priceBad ? ' bad' : ''}`}>
            <input id="item-price" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" value={price}
              onChange={e => setPrice(e.target.value)} aria-invalid={priceBad} />
            <span className="amount-cur" aria-hidden="true">ر.س</span>
          </div>
        </div>
        <div className="field">
          <span className="field-label" id="item-qty">الكمية</span>
          <div className="qty" role="group" aria-labelledby="item-qty">
            <button type="button" className="qty-btn" aria-label="أقل" disabled={qty <= 1} onClick={() => setQty(q => q - 1)}>−</button>
            <output aria-live="polite">{qty}</output>
            <button type="button" className="qty-btn" aria-label="أكثر" disabled={qty >= QTY_MAX} onClick={() => setQty(q => q + 1)}>+</button>
          </div>
        </div>
      </div>
      {priceBad && <p className="field-error" role="alert">السعر مو مفهوم</p>}
      <div className="field">
        <span className="field-label" id="item-with">مشترك مع… <span className="muted">(اختياري)</span></span>
        <div className="chips" role="group" aria-labelledby="item-with">
          {others.map(m => (
            <button key={m.id} type="button" className="chip" aria-pressed={withIds.includes(m.id)} onClick={() => toggle(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={!canAdd}>{busy ? 'لحظة…' : 'أضف'}</button>
    </form>
  )
}

export default function OrderScreen() {
  const { id } = useParams()
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: orders, isLoading } = useOrders()
  const [closing, setClosing] = useState(false)
  const order = orders?.find(o => o.id === id)
  const nameOf = (mid: string) => (mid === meId ? 'أنت' : members.find(m => m.id === mid)?.name ?? 'واحد')
  const emojiOf = (mid: string) => members.find(m => m.id === mid)?.emoji ?? '🙂'

  if (isLoading) return <main className="screen"><p className="muted">لحظة…</p></main>
  if (!order) {
    return (
      <main className="screen">
        <Link to="/orders" className="back">→ الطلبات</Link>
        <div className="empty"><p className="empty-title">الطلب مو موجود 🤷</p></div>
      </main>
    )
  }

  const open = order.status === 'open'
  const isStarter = order.startedBy === meId
  const subs = subtotals(order, members.map(m => m.id))
  const people = members.filter(m => subs[m.id])
  const itemsTotal = Object.values(subs).reduce((a, b) => a + b, 0)

  const remove = async (itemId: string) => {
    try {
      await repo.removeOrderItem(itemId)
      await qc.invalidateQueries({ queryKey: qk.orders })
    } catch {
      toast('ما انشال، تأكد من النت', 'err')
    }
  }

  return (
    <main className="screen order">
      <Link to="/orders" className="back">→ الطلبات</Link>
      <h1>{order.place}</h1>
      <p className="muted order-meta">
        {isStarter ? 'أنت فتحته' : `فتحه ${nameOf(order.startedBy)}`}
        {open ? '. ضيف طلبك قبل لا يسكّره' : '. انسكّر ✓'}
      </p>
      {!open && order.expenseId && <Link to={`/expenses/${order.expenseId}`} className="btn btn-ghost">شوف المصروف</Link>}

      {people.length === 0 ? (
        <div className="empty"><p className="empty-title">محد طلب شي للحين. ابدأ أنت، الجوع ما ينتظر 🍟</p></div>
      ) : (
        <>
          {people.map(m => (
            <section key={m.id} className="order-person" aria-label={nameOf(m.id)}>
              <header>
                <span className="order-who">{m.emoji} {nameOf(m.id)}</span>
                <Money h={subs[m.id]} />
              </header>
              <ul>
                {order.items.filter(i => i.memberIds.includes(m.id)).map(i => (
                  <li key={i.id}>
                    <span className="order-item-name">{i.name}</span>
                    {i.qty > 1 && <span className="muted"> ×{i.qty}</span>}
                    {i.memberIds.length > 1 && (
                      <span className="order-shared"> مع {i.memberIds.filter(x => x !== m.id).map(x => `${emojiOf(x)}`).join(' ')}</span>
                    )}
                    <Money h={i.priceH * i.qty} className="muted order-item-price" />
                    {open && m.id === i.memberIds[0] && (i.addedBy === meId || isStarter) && (
                      <button type="button" className="order-remove" aria-label={`شيل ${i.name}`} onClick={() => void remove(i.id)}>✕</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="order-total"><span>الأكل بدون توصيل</span><Money h={itemsTotal} /></p>
        </>
      )}

      {open && <AddItemForm order={order} />}

      {open && isStarter && (
        <div className="order-close">
          <button type="button" className="btn btn-primary" disabled={order.items.length === 0} onClick={() => setClosing(true)}>سكّر الطلب</button>
          {order.items.length === 0 && <p className="muted small">تسكّره لما يكون فيه طلبات.</p>}
        </div>
      )}
      {closing && <CloseOrderSheet order={order} onClose={() => setClosing(false)} />}
    </main>
  )
}
