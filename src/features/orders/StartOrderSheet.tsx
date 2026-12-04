import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import { PLACE_MAX } from '../../lib/orders'
import '../expenses/expenses.css'

/** "طلب جماعي جديد": name the place, then everyone adds their own items. */
export default function StartOrderSheet({ onClose }: { onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const nav = useNavigate()
  const toast = useToast()
  const [place, setPlace] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = place.trim().length > 0 && !busy

  const start = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      const id = await repo.startOrder(place)
      await qc.invalidateQueries({ queryKey: qk.orders })
      onClose()
      nav(`/orders/${id}`)
    } catch {
      toast('ما انفتح الطلب، تأكد من النت 📡', 'err')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="طلب جماعي جديد">
      <form className="xform" onSubmit={start} noValidate>
        <div className="field">
          <label htmlFor="order-place" className="field-label">من وين؟</label>
          <input id="order-place" autoFocus maxLength={PLACE_MAX} placeholder="البيك، هنقرستيشن، مطعم الحارة…"
            value={place} onChange={e => setPlace(e.target.value)} />
          <p className="muted small">كل واحد يضيف طلبه من جواله، وأنت تسكّر الطلب وتحط التوصيل والخصم.</p>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!ok}>{busy ? 'لحظة…' : 'ابدأ الطلب'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
