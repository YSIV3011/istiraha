import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import { parseSAR } from '../../lib/money'
import { VOTE_THRESHOLD_H } from '../../lib/rules'
import '../expenses/expenses.css'

/** "example.com/x" → "https://example.com/x"; empty → null. */
export function normalizeLink(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  return /^https?:\/\//i.test(s) ? s : `https://${s}`
}

export default function NewVoteSheet({ onClose }: { onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [link, setLink] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const estH = parseSAR(amount)
  const amountBad = amount.trim() !== '' && estH === null
  const canSend = title.trim().length > 0 && estH !== null && !busy

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!canSend || estH === null) return
    setBusy(true)
    setError(null)
    try {
      const id = await repo.createVote({ title: title.trim(), estH, reason: reason.trim(), link: normalizeLink(link) })
      repo.notify('vote', id).catch(() => {})
      void qc.invalidateQueries({ queryKey: qk.votes })
      void qc.invalidateQueries({ queryKey: qk.activity })
      toast('انرسل ✓ وحطينا صوتك موافق')
      onClose()
    } catch {
      setError('اللي كتبته باقي. جرّب مرة ثانية لما يرجع النت.')
      toast('ما انرسل، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="اطلب تصويت">
      <form className="xform" onSubmit={send} noValidate>
        <label className="field">
          <span className="field-label">وش تبي تشتري؟</span>
          <input maxLength={80} placeholder="مكيف، شاشة، كنب…" value={title} onChange={e => setTitle(e.target.value)} autoFocus />
        </label>

        <div className="amount-field">
          <label htmlFor="vote-amount" className="field-label">كم تقريباً؟</label>
          <div className={`amount-box${amountBad ? ' bad' : estH ? ' ok' : ''}`}>
            <input id="vote-amount" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0"
              value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={amountBad} />
            <span className="amount-cur" aria-hidden="true">ر.س</span>
          </div>
          {amountBad && <p className="field-error" role="alert">الرقم مو مفهوم</p>}
          {estH !== null && estH < VOTE_THRESHOLD_H && <p className="muted small">أقل من 500 ما يحتاج تصويت، بس براحتك.</p>}
        </div>

        <label className="field">
          <span className="field-label">ليش؟</span>
          <textarea rows={2} maxLength={300} placeholder="أقنعهم…" value={reason} onChange={e => setReason(e.target.value)} />
        </label>

        <label className="field">
          <span className="field-label">رابط (اختياري)</span>
          <input type="url" inputMode="url" dir="ltr" maxLength={500} placeholder="https://" value={link} onChange={e => setLink(e.target.value)} />
        </label>

        <p className="muted small">يبيله 3 موافقين من 5، ويقفل بعد 7 أيام. صوتك موافق تلقائي وتقدر تغيّره.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!canSend}>{busy ? 'لحظة…' : 'أرسل للشباب'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
