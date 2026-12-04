import { useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Money from '../../components/Money'
import { useToast } from '../../components/Toast'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import type { AiReceipt, Category, ExpenseDraft, ExpenseItem } from '../../data/types'
import { parseOptionalSAR, parseSAR } from '../../lib/money'
import { computeShares, SplitError } from '../../lib/split'
import { zatcaDate } from '../../lib/zatca'
import { hToInput } from '../expenses/ExpenseForm'
import './receipt.css'

type Row = { key: number; name: string; qty: string; price: string; memberIds: string[] }
type Props = { receipt: AiReceipt; photo: Blob; participants: string[]; category: Category; onBack: () => void; onSaved: () => void }

let nextKey = 0
const rowLabel = (r: Row, i: number) => r.name.trim() || `الصنف ${i + 1}`

/** Review what the AI read: fix names, quantities and prices, pick who shares each item, then save one per-item expense. */
export default function AiItemsEditor({ receipt, photo, participants, category, onBack, onSaved }: Props) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const order = members.map(m => m.id)
  const [title, setTitle] = useState(receipt.store ?? '')
  const [rows, setRows] = useState<Row[]>(() => receipt.items.map(i => ({
    key: nextKey++, name: i.name, qty: String(i.qty), price: hToInput(i.priceH), memberIds: [],
  })))
  const [fees, setFees] = useState('')
  const [discount, setDiscount] = useState('')
  const [payerId, setPayerId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const payer = payerId ?? meId ?? order[0]

  const set = (key: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch } : r)))
  const toggle = (key: number, id: string) => setRows(rs => rs.map(r => r.key !== key ? r
    : { ...r, memberIds: r.memberIds.includes(id) ? r.memberIds.filter(x => x !== id) : order.filter(x => x === id || r.memberIds.includes(x)) }))

  // «الكل» = everyone here today. Tapping it again clears the item.
  const isAll = (r: Row) => r.memberIds.length === participants.length && participants.every(id => r.memberIds.includes(id))
  const toggleAll = (key: number) => setRows(rs => rs.map(r => r.key !== key ? r : { ...r, memberIds: isAll(r) ? [] : order.filter(id => participants.includes(id)) }))

  const items: (ExpenseItem | null)[] = rows.map(r => {
    const priceH = parseSAR(r.price)
    const qty = Number(r.qty)
    return r.name.trim() && priceH && Number.isInteger(qty) && qty >= 1 && qty <= 99 && r.memberIds.length > 0
      ? { name: r.name.trim().slice(0, 60), qty, priceH, memberIds: r.memberIds } : null
  })
  const feesH = parseOptionalSAR(fees)
  const discountH = parseOptionalSAR(discount)
  let split: { totalH: number; shares: Record<string, number> } | null = null
  let problem: string | null = null
  if (rows.length === 0) problem = 'ما فيه أصناف. أضف واحد على الأقل'
  else if (rows.some(r => r.memberIds.length === 0)) problem = 'باقي أصناف ما اخترت لمين: اضغط الاسم، أو «الكل» إذا بينكم'
  else if (items.some(i => !i)) problem = 'فيه صنف ناقص: اسم، سعر، كمية، أو أحد يشترك فيه'
  else if (feesH === null || discountH === null) problem = 'التوصيل أو الخصم مو مفهوم'
  else {
    try {
      split = computeShares({ method: 'items', items: items as ExpenseItem[], feesH, discountH, payerId: payer }, order)
    } catch (e) {
      problem = e instanceof SplitError && e.code === 'discount_exceeds' ? 'الخصم أكبر من الفاتورة' : 'فيه صنف ما أحد يشترك فيه'
    }
  }
  const canSave = !!split && split.totalH > 0 && !busy

  const uploaded = useRef<string | null>(null)
  const save = async () => {
    if (!split || !canSave) return
    setBusy(true)
    setError(null)
    let receiptPath: string
    try {
      // A retry after a failed save reuses the photo already uploaded instead of storing a second copy.
      uploaded.current ??= await repo.uploadReceipt(photo)
      receiptPath = uploaded.current
    } catch {
      setError('ما قدرنا نرفع صورة الفاتورة. تأكد من النت وجرّب مرة ثانية.')
      setBusy(false)
      return
    }
    const draft: ExpenseDraft = {
      title: title.trim().slice(0, 80) || 'فاتورة', totalH: split.totalH, category, payerId: payer,
      spentAt: (receipt.date && zatcaDate(receipt.date)) || new Date().toISOString(),
      splitMethod: 'items', forApartment: false, voteId: null, receiptPath, note: '', source: 'ai',
      items: items as ExpenseItem[], shares: split.shares,
    }
    try {
      const id = await repo.saveExpense(draft)
      repo.notify('expense', id).catch(() => {})
      for (const key of [['expenses'], ['history'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
      toast('انحفظ ✓ صنف صنف')
      onSaved()
    } catch {
      setError('اللي عدّلته باقي. جرّب مرة ثانية لما يرجع النت.')
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  const itemsH = (items.filter(Boolean) as ExpenseItem[]).reduce((s, i) => s + i.priceH * i.qty, 0)

  return (
    <section className="xform ai-editor" aria-label="راجع الأصناف">
      <p className="ai-intro">قريت الفاتورة 🤖 شيّك على الأسعار، وكل صنف اضغط صاحبه — أو «الكل» إذا بينكم.</p>
      <label className="field">
        <span className="field-label">وش اشتريت؟</span>
        <input maxLength={80} value={title} placeholder="اسم المحل" onChange={e => setTitle(e.target.value)} />
      </label>
      {receipt.totalH !== null && (
        <p className={`ai-total${receipt.mismatch || Math.abs(itemsH - receipt.totalH) > 100 ? ' warn' : ''}`}>
          مجموع الفاتورة <Money h={receipt.totalH} />، والأصناف <Money h={itemsH} />
          {(receipt.mismatch || Math.abs(itemsH - receipt.totalH) > 100) && ' — ما يتطابقون، شيّك على الأسعار أو أضف التوصيل'}
        </p>
      )}

      <ol className="ai-rows">
        {rows.map((r, i) => {
          const label = rowLabel(r, i)
          const priceBad = r.price.trim() !== '' && !parseSAR(r.price)
          return (
            <li key={r.key} className="ai-row">
              <div className="ai-row-top">
                <input className="ai-name" aria-label={`اسم الصنف ${i + 1}`} maxLength={60} value={r.name} onChange={e => set(r.key, { name: e.target.value })} />
                <button type="button" className="ai-remove" aria-label={`شيل ${label}`} onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))}>✕</button>
              </div>
              <div className="ai-row-nums">
                <label className="ai-num">
                  <span>الكمية</span>
                  <input aria-label={`كمية ${label}`} inputMode="numeric" dir="ltr" value={r.qty} onChange={e => set(r.key, { qty: e.target.value.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))) })} />
                </label>
                <label className="ai-num">
                  <span>سعر الحبة</span>
                  <input aria-label={`سعر ${label}`} inputMode="decimal" dir="ltr" value={r.price} aria-invalid={priceBad} onChange={e => set(r.key, { price: e.target.value })} />
                </label>
              </div>
              <div className="chips ai-who" role="group" aria-label={`مين يشترك في ${label}`}>
                <button type="button" className="chip chip-all" aria-pressed={isAll(r)} onClick={() => toggleAll(r.key)}>الكل</button>
                {members.map(m => (
                  <button key={m.id} type="button" className="chip" aria-pressed={r.memberIds.includes(m.id)} onClick={() => toggle(r.key, m.id)}>
                    {m.name}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ol>
      <button type="button" className="btn btn-ghost btn-small" onClick={() => setRows(rs => [...rs, { key: nextKey++, name: '', qty: '1', price: '', memberIds: [] }])}>
        أضف صنف
      </button>

      <div className="ai-extras">
        <label className="field">
          <span className="field-label">التوصيل والخدمة</span>
          <input inputMode="decimal" dir="ltr" placeholder="0" value={fees} onChange={e => setFees(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">الخصم</span>
          <input inputMode="decimal" dir="ltr" placeholder="0" value={discount} onChange={e => setDiscount(e.target.value)} />
        </label>
      </div>

      <div className="field">
        <span className="field-label" id="ai-payer">مين دفع؟</span>
        <div className="chips" role="group" aria-labelledby="ai-payer">
          {members.map(m => (
            <button key={m.id} type="button" className="chip" aria-pressed={payer === m.id} onClick={() => setPayerId(m.id)}>{m.emoji} {m.name}</button>
          ))}
        </div>
      </div>

      {problem && <p className="field-error" role="alert">{problem}</p>}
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
        <button type="button" className="btn btn-primary" disabled={!canSave} onClick={() => void save()}>{busy ? 'لحظة…' : 'سجّلها'}</button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>رجوع</button>
      </div>
    </section>
  )
}
