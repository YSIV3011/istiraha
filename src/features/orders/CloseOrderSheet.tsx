import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Money from '../../components/Money'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { ExpenseDraft, GroupOrder } from '../../data/types'
import { parseSAR } from '../../lib/money'
import { expenseItems, orderTitle } from '../../lib/orders'
import { computeShares, SplitError } from '../../lib/split'
import '../expenses/expenses.css'

/** Optional amount: empty means zero; anything unreadable is null. */
const optionalH = (s: string) => (s.trim() === '' ? 0 : parseSAR(s))

/** Starter only: fees, discount and who paid, a preview of what each person owes, then one expense split per item. */
export default function CloseOrderSheet({ order, onClose }: { order: GroupOrder; onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const nav = useNavigate()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const [fees, setFees] = useState('')
  const [discount, setDiscount] = useState('')
  const [payerId, setPayerId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const payer = payerId ?? meId ?? order.startedBy
  const order_ = members.map(m => m.id)
  const feesH = optionalH(fees)
  const discountH = optionalH(discount)
  const items = expenseItems(order)

  let split: { totalH: number; shares: Record<string, number> } | null = null
  let splitError: string | null = null
  if (feesH !== null && discountH !== null && order_.length > 0) {
    try {
      split = computeShares({ method: 'items', items, feesH, discountH, payerId: payer }, order_)
    } catch (e) {
      splitError = e instanceof SplitError && e.code === 'discount_exceeds' ? 'الخصم أكبر من الطلب نفسه. وش ذا المطعم الكريم؟' : 'فيه صنف بدون أحد'
    }
  }
  const canSave = !!split && split.totalH > 0 && !busy

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!split || !canSave) return
    const draft: ExpenseDraft = {
      title: orderTitle(order.place), totalH: split.totalH, category: 'food', payerId: payer, spentAt: new Date().toISOString(),
      splitMethod: 'items', forApartment: false, voteId: null, receiptPath: null, note: '', source: 'order', items, shares: split.shares,
    }
    setBusy(true)
    setError(null)
    try {
      const id = await repo.closeOrder(order.id, draft)
      repo.notify('expense', id).catch(() => {})
      for (const key of [qk.orders, ['expenses'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
      toast('انسجل ✓ وانقسمت الفاتورة')
      onClose()
      nav(`/expenses/${id}`)
    } catch (err) {
      const code = (err as Error).message
      if (code === 'items_changed') setError('أحد غيّر الطلب قبل شوي. شيّك على المبالغ تحت وأكّد مرة ثانية.')
      else if (code === 'closed') setError('الطلب انسكّر من قبل.')
      else {
        setError('اللي كتبته باقي. جرّب مرة ثانية لما يرجع النت.')
        toast('ما انحفظ، تأكد من النت 📡', 'err')
      }
      void qc.invalidateQueries({ queryKey: qk.orders })
    } finally {
      setBusy(false)
    }
  }

  const amountField = (id: string, label: string, value: string, set: (v: string) => void) => {
    const bad = value.trim() !== '' && optionalH(value) === null
    return (
      <div className="amount-field">
        <label htmlFor={id} className="field-label">{label}</label>
        <div className={`amount-box small-box${bad ? ' bad' : ''}`}>
          <input id={id} inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" value={value}
            onChange={e => set(e.target.value)} aria-invalid={bad} />
          <span className="amount-cur" aria-hidden="true">ر.س</span>
        </div>
        {bad && <p className="field-error" role="alert">الرقم مو مفهوم</p>}
      </div>
    )
  }

  return (
    <Sheet open onClose={onClose} title="سكّر الطلب">
      <form className="xform" onSubmit={save} noValidate>
        <div className="close-amounts">
          {amountField('close-fees', 'التوصيل والخدمة', fees, setFees)}
          {amountField('close-discount', 'الخصم', discount, setDiscount)}
        </div>
        <p className="muted small">التوصيل بالتساوي على اللي طلبوا، والخصم كل واحد على قد طلبه.</p>

        <div className="field">
          <span className="field-label" id="close-payer">مين دفع؟</span>
          <div className="chips" role="group" aria-labelledby="close-payer">
            {members.map(m => (
              <button key={m.id} type="button" className="chip" aria-pressed={payer === m.id} onClick={() => setPayerId(m.id)}>
                {m.emoji} {m.name}
              </button>
            ))}
          </div>
        </div>

        {splitError && <p className="field-error" role="alert">{splitError}</p>}
        {split && (
          <div className="close-preview">
            <ul aria-label="على كل واحد">
              {members.filter(m => split!.shares[m.id]).map(m => (
                <li key={m.id}><span>{m.emoji} {m.id === meId ? 'أنت' : m.name}</span><Money h={split!.shares[m.id]} /></li>
              ))}
            </ul>
            <p className="close-total"><span>المجموع</span><Money h={split.totalH} /></p>
          </div>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!canSave}>{busy ? 'لحظة…' : 'سجّلها'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
