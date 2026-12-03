import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Money from '../../components/Money'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import VoteWarning from '../../components/VoteWarning'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { CATEGORY_LABELS, type ExpenseDraft } from '../../data/types'
import { parseSAR } from '../../lib/money'
import { VOTE_THRESHOLD_H } from '../../lib/rules'
import { computeShares } from '../../lib/split'
import { LEVEL_LABEL, shoppingList } from '../../lib/stock'
import { useStock } from './useStock'
import '../expenses/expenses.css'
import './stock.css'

/** "اشتريتها": tick what you bought, type the amount. One apartment expense on all five, and the items go back to متوفر. */
export default function BuyFlow({ onClose }: { onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: items = [] } = useStock()
  const short = shoppingList(items)
  const ordered = [...short, ...items.filter(i => i.level === 'ok')]
  const [picked, setPicked] = useState<string[]>(() => short.map(i => i.id))
  const [amount, setAmount] = useState('')
  const [showAll, setShowAll] = useState(short.length === 0)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const shown = showAll ? ordered : ordered.filter(i => i.level !== 'ok' || picked.includes(i.id))
  const hidden = ordered.length - shown.length
  const totalH = parseSAR(amount)
  const amountBad = amount.trim() !== '' && totalH === null
  const order = members.map(m => m.id)
  const canSave = !!meId && totalH !== null && picked.length > 0 && order.length > 0 && !busy
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSave || totalH === null || !meId) return
    const names = ordered.filter(i => picked.includes(i.id)).map(i => i.name)
    const joined = names.join('، ')
    const draft: ExpenseDraft = {
      title: joined.length <= 80 ? joined : `${CATEGORY_LABELS.supplies} (${names.length})`,
      totalH, category: 'supplies', payerId: meId, spentAt: new Date().toISOString(), splitMethod: 'equal',
      forApartment: true, voteId: null, receiptPath: null, note: '', source: 'stock', items: [],
      shares: computeShares({ method: 'equal', totalH, participants: order, payerId: meId }, order).shares,
    }
    setBusy(true)
    setError(null)
    try {
      const id = await repo.buyStock(picked, draft)
      repo.notify('expense', id).catch(() => {})
      for (const key of [qk.stock, ['expenses'], ['history'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
      toast('انحفظ ✓ ورجعت متوفرة')
      onClose()
    } catch (err) {
      if ((err as Error).message === 'not_found') {
        setError('أحد شال غرض من القائمة قبلك. شيّك على اللي محدد وجرّب مرة ثانية.')
        void qc.invalidateQueries({ queryKey: qk.stock })
      } else {
        setError('اللي كتبته باقي. جرّب مرة ثانية لما يرجع النت.')
        toast('ما انحفظ، تأكد من النت 📡', 'err')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="وش اشتريت؟">
      <form className="xform" onSubmit={save} noValidate>
        <div className="amount-field">
          <label htmlFor="buy-amount" className="field-label">المبلغ</label>
          <div className={`amount-box${amountBad ? ' bad' : totalH ? ' ok' : ''}`}>
            <input id="buy-amount" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" autoFocus
              value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={amountBad} />
            <span className="amount-cur" aria-hidden="true">ر.س</span>
          </div>
          {amountBad && <p className="field-error" role="alert">الرقم مو مفهوم</p>}
          {totalH !== null && order.length > 0 && (
            <p className="muted small split-preview">
              للاستراحة، على الخمسة: كل واحد {totalH % order.length === 0 ? '' : 'تقريباً '}<Money h={Math.floor(totalH / order.length)} />
            </p>
          )}
          {totalH !== null && totalH >= VOTE_THRESHOLD_H && <VoteWarning />}
        </div>

        <fieldset className="field">
          <legend className="field-label">علّم اللي اشتريته</legend>
          <ul className="buy-list">
            {shown.map(i => (
              <li key={i.id}>
                <label className={`buy-item lv-${i.level}`}>
                  <input type="checkbox" checked={picked.includes(i.id)} onChange={() => toggle(i.id)} />
                  <span className="buy-emoji" aria-hidden="true">{i.emoji}</span>
                  <span className="buy-name">{i.name}</span>
                  {i.level !== 'ok' && <span className="buy-level">{LEVEL_LABEL[i.level]}</span>}
                </label>
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <button type="button" className="btn btn-ghost btn-small buy-more" onClick={() => setShowAll(true)}>أغراض ثانية ({hidden})</button>
          )}
        </fieldset>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!canSave}>{busy ? 'لحظة…' : 'سجّلها'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
