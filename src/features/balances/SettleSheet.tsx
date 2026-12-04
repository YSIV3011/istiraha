import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { useRepo } from '../../data/RepoContext'
import type { Member } from '../../data/types'
import { formatSAR, parseSAR } from '../../lib/money'
import { useJokes } from '../jokes/useJokes'
import { hToInput } from '../expenses/ExpenseForm'

type Props = { fromId: string; to: Member; suggestedH: number; onClose: () => void }

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** I sent money in STC Bank: record it here. It counts the moment I confirm. */
export default function SettleSheet({ fromId, to, suggestedH, onClose }: Props) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { joke } = useJokes()
  const [amount, setAmount] = useState(hToInput(suggestedH))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const amountH = parseSAR(amount)
  const bad = amount.trim() !== '' && amountH === null

  const confirm = async () => {
    if (amountH === null) return
    setBusy(true)
    setError(null)
    try {
      const id = await repo.addTransfer(fromId, to.id, amountH)
      repo.notify('transfer', id).catch(() => {})
      for (const key of [['transfers'], ['activity']]) void qc.invalidateQueries({ queryKey: key })
      toast(joke('settled', { name: to.name, amount: formatSAR(amountH) }))
      onClose()
    } catch {
      setError('ما انسجل. تأكد من النت وجرّب مرة ثانية.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={`تحويل لـ ${to.name}`}>
      <div className="settle">
        <div className="amount-field">
          <label htmlFor="settle-amount" className="field-label">المبلغ</label>
          <div className={`amount-box${bad ? ' bad' : amountH ? ' ok' : ''}`}>
            <input id="settle-amount" inputMode="decimal" dir="ltr" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)} aria-invalid={bad} />
            <span className="amount-cur" aria-hidden="true">ر.س</span>
          </div>
          {bad && <p className="field-error" role="alert">الرقم مو مفهوم</p>}
        </div>

        <ol className="settle-steps">
          <li>افتح STC Bank وحوّل المبلغ لـ {to.name}.</li>
          <li>ارجع هنا واضغط «تم التحويل».</li>
        </ol>

        <div className="settle-copy">
          {to.stcPhone && (
            <button type="button" className="btn btn-ghost" onClick={async () => toast((await copy(to.stcPhone!)) ? 'انتسخ الرقم ✓' : to.stcPhone!)}>
              انسخ رقم STC Bank
            </button>
          )}
          <button type="button" className="btn btn-ghost" disabled={amountH === null}
            onClick={async () => toast((await copy(((amountH ?? 0) / 100).toFixed(2))) ? 'انتسخ المبلغ ✓' : ((amountH ?? 0) / 100).toFixed(2))}>
            انسخ المبلغ
          </button>
        </div>
        {to.stcPhone && <p className="muted small settle-phone" dir="ltr">{to.stcPhone}</p>}

        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="button" className="btn btn-primary settle-confirm" disabled={amountH === null || busy} onClick={confirm}>
          {busy ? 'لحظة…' : 'تم التحويل'}
        </button>
      </div>
    </Sheet>
  )
}
