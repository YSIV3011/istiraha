import { useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Money from '../../components/Money'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import VoteWarning from '../../components/VoteWarning'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { CATEGORY_EMOJI, CATEGORY_LABELS, type AiReceipt, type Category, type ExpenseDraft, type Shares } from '../../data/types'
import { defaultParticipants } from '../../lib/attendance'
import { formatSAR, parseSAR } from '../../lib/money'
import { needsVoteBadge, VOTE_THRESHOLD_H } from '../../lib/rules'
import { useJokes } from '../jokes/useJokes'
import { computeShares } from '../../lib/split'
import { statusOf } from '../../lib/votes'
import { useVotes } from '../votes/useVotes'
import { useTonight } from '../attendance/useTonight'
import { useOutings } from '../plans/usePlans'
import { outingParticipants } from '../../lib/plans'
import ReceiptButton, { type ReceiptScan } from '../receipt/ReceiptButton'
import AiItemsEditor, { NO_RECEIPT } from '../receipt/AiItemsEditor'
import { zatcaDate, type ZatcaInvoice } from '../../lib/zatca'
import './expenses.css'

const CATEGORIES = Object.keys(CATEGORY_LABELS) as Category[]

/** 4500 → "45", 4550 → "45.50": what a person would type. */
export const hToInput = (h: number | undefined) => (!h ? '' : h % 100 === 0 ? String(h / 100) : (h / 100).toFixed(2))

const sameShares = (a: Shares, b: Shares | undefined) =>
  !!b && Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v)

type Props = { prefill: Partial<ExpenseDraft>; onClose: () => void }

const QR_OK = 'قريت الفاتورة من الباركود ✅'

export default function ExpenseForm({ prefill, onClose }: Props) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { joke } = useJokes()
  const { data: members = [] } = useMembers()
  const { meId } = useMe()
  const { attendance } = useTonight()
  const { data: outings = [] } = useOutings()
  const { data: votes = [] } = useVotes()
  const order = members.map(m => m.id)
  const editing = !!prefill.id

  const startCustom = !!prefill.shares && prefill.splitMethod !== 'equal'
  const [amount, setAmount] = useState(hToInput(prefill.totalH))
  const [title, setTitle] = useState(prefill.title ?? '')
  const [category, setCategory] = useState<Category>(prefill.category ?? 'food')
  const [payerId, setPayerId] = useState<string | null>(prefill.payerId ?? null)
  const [picked, setPicked] = useState<string[] | null>(prefill.shares ? Object.keys(prefill.shares) : null)
  const [forApartment, setForApartment] = useState(!!prefill.forApartment)
  const [method, setMethod] = useState<'equal' | 'custom'>(startCustom ? 'custom' : 'equal')
  const [custom, setCustom] = useState<Record<string, string>>(() =>
    startCustom ? Object.fromEntries(Object.entries(prefill.shares!).map(([k, v]) => [k, hToInput(v)])) : {})
  const [note, setNote] = useState(prefill.note ?? '')
  const [voteId, setVoteId] = useState<string | null>(prefill.voteId ?? null)
  const [receipt, setReceipt] = useState<Blob | null>(null)
  const [scanned, setScanned] = useState<{ spentAt: string | null } | null>(null)
  const [ai, setAi] = useState<AiReceipt | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [byHand, setByHand] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const totalH = parseSAR(amount)
  const amountBad = amount.trim() !== '' && totalH === null
  const payer = payerId ?? meId ?? order[0]
  const outingIn = category === 'outing' ? outingParticipants(outings, new Date(), order) : null
  const chosen = picked ?? outingIn ?? defaultParticipants(attendance, order)
  const participants = forApartment ? order : order.filter(id => chosen.includes(id))
  const customH = (id: string) => (custom[id]?.trim() ? parseSAR(custom[id]) : 0)
  const customBad = method === 'custom' && participants.some(id => customH(id) === null)
  const remainingH = (totalH ?? 0) - participants.reduce((s, id) => s + (customH(id) ?? 0), 0)
  const needsVote = forApartment && totalH !== null && totalH >= VOTE_THRESHOLD_H && !voteId
  // Approved votes nobody has logged yet, plus the one this expense already uses.
  const voteChoices = votes.filter(v => v.id === voteId || (!v.expenseId && statusOf(v, new Date()) === 'approved'))
  const pickVote = (id: string) => {
    const v = votes.find(x => x.id === id)
    setVoteId(v ? v.id : null)
    if (v && !amount.trim()) setAmount(hToInput(v.estH))
    if (v && !title.trim()) setTitle(v.title)
  }
  const onScan = ({ photo, invoice }: ReceiptScan) => {
    setReceipt(photo)
    latestPhoto.current = photo
    if (invoice) {
      setAmount(hToInput(invoice.totalH))
      setTitle(invoice.seller.slice(0, 80))
      setScanned({ spentAt: zatcaDate(invoice.timestamp) })
      if (editing) toast(QR_OK)
    }
    // A new expense gets its items read straight away; the tax barcode (if any) supplies the exact total.
    if (!editing) void readWithAi(photo, invoice)
  }
  const latestPhoto = useRef<Blob | null>(null)
  const readWithAi = async (photo: Blob | null = receipt, invoice: ZatcaInvoice | null = null) => {
    if (!photo || aiBusy) return
    setAiBusy(true)
    try {
      const r = await repo.scanReceiptAI(photo)
      if (latestPhoto.current !== photo) return // the photo was removed or replaced meanwhile
      // The barcode already filled the amount: if the items can't be read, that's still a success.
      if (invoice && (typeof r === 'string' || r.items.length === 0)) toast(QR_OK)
      else if (r === 'quota') toast('الذكاء الاصطناعي تعب اليوم 😴 دخّلها يدوي', 'err')
      else if (r === 'failed') toast('ما قدر يقرأ الأصناف 🤷 دخّلها يدوي', 'err')
      else if (r.items.length === 0) toast('ما لقى أصناف في الصورة 🤷 دخّلها يدوي', 'err')
      else setAi(invoice
        ? { ...r, store: r.store ?? invoice.seller.slice(0, 80), totalH: invoice.totalH, date: r.date ?? invoice.timestamp, mismatch: false }
        : r)
    } catch {
      toast(invoice ? QR_OK : 'ما قدر يقرأ الأصناف 🤷 دخّلها يدوي', invoice ? undefined : 'err')
    } finally {
      setAiBusy(false)
    }
  }
  const canSave = totalH !== null && participants.length > 0 && !busy && (method === 'equal' || (!customBad && remainingH === 0))

  const nameOf = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? '')
  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]
    setPicked(order.filter(x => next.includes(x)))
  }

  const uploaded = useRef<{ file: Blob; path: string } | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSave || totalH === null) return
    let shares: Shares
    try {
      shares = method === 'equal'
        ? computeShares({ method: 'equal', totalH, participants, payerId: payer }, order).shares
        : computeShares({ method: 'custom', totalH, amounts: Object.fromEntries(participants.map(id => [id, customH(id) ?? 0])) }, order).shares
    } catch {
      setError('المجموع ما يطابق المبلغ')
      return
    }
    const keepItems = method === 'custom' && prefill.splitMethod === 'items' && sameShares(shares, prefill.shares)
    const draft: ExpenseDraft = {
      id: prefill.id,
      title: title.trim() || CATEGORY_LABELS[category],
      totalH, category, payerId: payer,
      spentAt: scanned?.spentAt ?? prefill.spentAt ?? new Date().toISOString(),
      splitMethod: keepItems ? 'items' : method,
      forApartment, voteId: forApartment ? voteId : null, receiptPath: prefill.receiptPath ?? null,
      note: note.trim(), source: scanned ? 'qr' : prefill.source ?? 'manual', shares, items: keepItems ? prefill.items ?? [] : [],
    }
    setBusy(true)
    setError(null)
    if (receipt) {
      try {
        // A retry after a failed save reuses the photo already uploaded instead of storing a second copy.
        if (uploaded.current?.file !== receipt) uploaded.current = { file: receipt, path: await repo.uploadReceipt(receipt) }
        draft.receiptPath = uploaded.current.path
      } catch {
        setError('ما قدرنا نرفع صورة الفاتورة. تأكد من النت، أو شيل الصورة واحفظ بدونها.')
        setBusy(false)
        return
      }
    }
    try {
      const id = await repo.saveExpense(draft)
      repo.notify('expense', id).catch(() => {})
      for (const key of [['expenses'], ['history'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
      const payerName = members.find(m => m.id === draft.payerId)?.name
      const vars = { name: payerName, amount: formatSAR(draft.totalH) }
      toast(editing ? 'انحفظ التعديل ✓'
        : needsVoteBadge(draft) ? joke('no_vote_buy', vars)
        : draft.totalH >= VOTE_THRESHOLD_H ? joke('big_expense', vars)
        : joke('expense_added', vars))
      onClose()
    } catch (err) {
      const code = (err as Error).message
      if (code === 'not_found') toast('أحد حذفها قبلك 🤷', 'err')
      else if (code === 'forbidden') toast('بس اللي أضافها يقدر يعدّلها', 'err')
      else if (code === 'vote_used' || code === 'bad_vote') setError('هالتصويت انربط بمصروف ثاني أو ما انقبل. اختر غيره أو شيله.')
      else if (code === 'shares_mismatch') setError('المجموع ما يطابق المبلغ')
      else {
        setError('اللي كتبته باقي. جرّب مرة ثانية لما يرجع النت.')
        toast('ما انحفظ، تأكد من النت 📡', 'err')
      }
    } finally {
      setBusy(false)
    }
  }

  if ((ai && receipt) || byHand) {
    const base: Partial<ExpenseDraft> | undefined = editing ? prefill : title.trim() ? { title: title.trim() } : undefined
    return (
      <Sheet open onClose={onClose} title="فاتورة صنف صنف">
        <AiItemsEditor receipt={ai && receipt ? ai : NO_RECEIPT} photo={receipt} mode={ai && receipt ? 'ai' : 'manual'} base={base}
          participants={participants.length ? participants : order} category={category}
          onBack={() => { setAi(null); setByHand(false) }} onSaved={onClose} />
      </Sheet>
    )
  }

  return (
    <Sheet open onClose={onClose} title={editing ? 'تعديل المصروف' : 'مصروف جديد'}>
      <form className="xform" onSubmit={save} noValidate>
        <div className="amount-field">
          <div className="amount-head">
            <label htmlFor="xform-amount" className="field-label">المبلغ</label>
            <ReceiptButton onScan={onScan} />
          </div>
          <div className={`amount-box${amountBad ? ' bad' : totalH ? ' ok' : ''}`}>
            <input id="xform-amount" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" autoFocus={!editing}
              value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={amountBad} />
            <span className="amount-cur" aria-hidden="true">ر.س</span>
          </div>
          {amountBad && <p className="field-error" role="alert">الرقم مو مفهوم</p>}
          {receipt && (
            <p className="receipt-attached">
              <span><span aria-hidden="true">📎 </span>الفاتورة مرفقة</span>
              <button type="button" onClick={() => { setReceipt(null); setScanned(null); latestPhoto.current = null }}>شيلها</button>
            </p>
          )}
          {!editing && !receipt && (
            <button type="button" className="btn btn-ghost btn-small ai-btn" onClick={() => setByHand(true)}>
              عندك كذا صنف؟ دخّلها صنف صنف <span aria-hidden="true">🧾</span>
            </button>
          )}
          {editing && prefill.splitMethod === 'items' && !!prefill.items?.length && (
            <button type="button" className="btn btn-ghost btn-small ai-btn" onClick={() => setByHand(true)}>عدّل الأصناف</button>
          )}
          {receipt && !editing && (
            <button type="button" className="btn btn-ghost btn-small ai-btn" disabled={aiBusy} onClick={() => void readWithAi()}>
              {aiBusy ? 'يقرأ الأصناف… 🤖' : <>اقرأ الأصناف بالذكاء الاصطناعي <span aria-hidden="true">🤖</span></>}
            </button>
          )}
        </div>

        <label className="field">
          <span className="field-label">وش اشتريت؟</span>
          <input maxLength={80} placeholder="شاورما، فحم، ببسي…" value={title} onChange={e => setTitle(e.target.value)} />
        </label>

        <fieldset className="field">
          <legend className="field-label">التصنيف</legend>
          <div className="chips">
            {CATEGORIES.map(c => (
              <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                <span aria-hidden="true">{CATEGORY_EMOJI[c]}</span> {CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend className="field-label">مين دفع؟</legend>
          <div className="chips">
            {members.map(m => (
              <button key={m.id} type="button" className="chip" aria-pressed={payer === m.id} onClick={() => setPayerId(m.id)}>
                <span aria-hidden="true">{m.emoji}</span> {nameOf(m.id)}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="switch-field">
          <label className="switch-row">
            <span>للاستراحة كلها</span>
            <input type="checkbox" role="switch" className="switch" checked={forApartment} onChange={e => setForApartment(e.target.checked)} />
          </label>
          <p className="muted small">أغراض للشقة نفسها. تنقسم على الخمسة كلهم.</p>
          {forApartment && voteChoices.length > 0 && (
            <div className="vote-pick">
              <label htmlFor="xform-vote" className="field-label">مربوط بتصويت</label>
              <select id="xform-vote" value={voteId ?? ''} onChange={e => pickVote(e.target.value)}>
                <option value="">بدون تصويت</option>
                {voteChoices.map(v => <option key={v.id} value={v.id}>{v.title} ({formatSAR(v.estH)})</option>)}
              </select>
            </div>
          )}
          {needsVote && <VoteWarning />}
        </div>

        <fieldset className="field">
          <legend className="field-label">مين يتقسم عليهم؟</legend>
          <span className="field-count muted">{participants.length} من {members.length || 5}</span>
          <div className="chips">
            {members.map(m => (
              <button key={m.id} type="button" className="chip" disabled={forApartment} aria-pressed={participants.includes(m.id)} onClick={() => toggle(m.id)}>
                <span aria-hidden="true">{m.emoji}</span> {nameOf(m.id)}
              </button>
            ))}
          </div>
          {participants.length === 0 && <p className="field-error">اختر واحد على الأقل</p>}
        </fieldset>

        <div className="field">
          <div className="segmented" role="radiogroup" aria-label="طريقة التقسيم">
            <label><input type="radio" name="xform-method" checked={method === 'equal'} onChange={() => setMethod('equal')} />بالتساوي</label>
            <label><input type="radio" name="xform-method" checked={method === 'custom'} onChange={() => setMethod('custom')} />مبالغ مختلفة</label>
          </div>
          {method === 'equal' && totalH !== null && participants.length > 0 && (
            <p className="muted small split-preview">
              كل واحد {totalH % participants.length === 0 ? '' : 'تقريباً '}<Money h={Math.floor(totalH / participants.length)} />
            </p>
          )}
          {method === 'custom' && (
            <div className="custom-split">
              {participants.map(id => (
                <label key={id} className="custom-row">
                  <span>{nameOf(id)}</span>
                  <input inputMode="decimal" dir="ltr" placeholder="0" aria-label={`نصيب ${members.find(m => m.id === id)?.name ?? ''}`}
                    value={custom[id] ?? ''} onChange={e => setCustom(c => ({ ...c, [id]: e.target.value }))} />
                </label>
              ))}
              <p className={`remaining ${remainingH === 0 ? 'ok' : 'off'}`} aria-live="polite">
                {remainingH === 0 ? 'مضبوط ✓' : remainingH > 0 ? <>باقي <Money h={remainingH} /></> : <>زايد <Money h={-remainingH} /></>}
              </p>
            </div>
          )}
        </div>

        <label className="field">
          <span className="field-label">ملاحظة</span>
          <textarea rows={2} maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!canSave}>{busy ? 'لحظة…' : 'احفظ'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
