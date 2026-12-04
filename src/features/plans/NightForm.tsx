import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import { FOOD_MAX, fromLocalInput, NOTES_MAX, toLocalInput, type Night } from '../../lib/plans'
import { useOrders } from '../orders/useOrders'
import { rankWatch } from '../../lib/watch'
import { useWatch } from '../watch/useWatch'
import '../expenses/expenses.css'

/** Tonight at 9 in Riyadh, or tomorrow at 9 when that has passed. */
export function defaultStart(now: Date, hour = 21): string {
  const day = toLocalInput(now.toISOString()).slice(0, 10)
  const today = fromLocalInput(`${day}T${String(hour).padStart(2, '0')}:00`)!
  return Date.parse(today) > now.getTime() ? today : new Date(Date.parse(today) + 86_400_000).toISOString()
}

export default function NightForm({ night, onClose }: { night?: Night; onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: orders = [] } = useOrders()
  const open = orders.filter(o => o.status === 'open' || o.id === night?.orderId)
  const [when, setWhen] = useState(() => toLocalInput(night?.startsAt ?? defaultStart(new Date())))
  const [food, setFood] = useState(night?.food ?? '')
  const [orderId, setOrderId] = useState<string | null>(night?.orderId ?? null)
  const [notes, setNotes] = useState(night?.notes ?? '')
  const [watchId, setWatchId] = useState<string | null>(night?.watchItemId ?? null)
  const { data: watchItems = [] } = useWatch()
  const picks = [...rankWatch(watchItems).slice(0, 6), ...watchItems.filter(w => w.id === watchId && w.watchedAt)]
  const [busy, setBusy] = useState(false)
  const startsAt = fromLocalInput(when)
  const ok = !!startsAt && !busy

  const pickOrder = (id: string, place: string) => {
    if (orderId === id) return setOrderId(null)
    setOrderId(id)
    if (!food.trim()) setFood(place)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok || !startsAt) return
    setBusy(true)
    try {
      await repo.saveNight({ id: night?.id, startsAt, food, orderId, watchItemId: watchId, notes })
      await qc.invalidateQueries({ queryKey: qk.nights })
      toast(night ? 'انعدلت الجلسة ✓' : 'انحطت الجلسة ✓ الحين الكل يرد')
      onClose()
    } catch {
      toast('ما انحفظت، تأكد من النت 📡', 'err')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={night ? 'عدّل الجلسة' : 'جلسة جديدة'}>
      <form className="xform" onSubmit={save} noValidate>
        <label className="field">
          <span className="field-label">متى؟</span>
          <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} aria-invalid={!startsAt} />
        </label>
        <label className="field">
          <span className="field-label">وش ناكل؟</span>
          <input maxLength={FOOD_MAX} placeholder="كبسة، شواء، كل واحد على حسابه…" value={food} onChange={e => setFood(e.target.value)} />
        </label>
        {open.length > 0 && (
          <div className="field">
            <span className="field-label" id="night-order">أو اربطها بطلب مفتوح</span>
            <div className="chips" role="group" aria-labelledby="night-order">
              {open.map(o => (
                <button key={o.id} type="button" className="chip" aria-pressed={orderId === o.id} onClick={() => pickOrder(o.id, o.place)}>{o.place}</button>
              ))}
            </div>
          </div>
        )}
        {picks.length > 0 && (
          <div className="field">
            <span className="field-label" id="night-watch">وش نشوف؟</span>
            <div className="chips" role="group" aria-labelledby="night-watch">
              {picks.map(w => (
                <button key={w.id} type="button" className="chip" aria-pressed={watchId === w.id} onClick={() => setWatchId(watchId === w.id ? null : w.id)}>{w.title}</button>
              ))}
            </div>
          </div>
        )}
        <label className="field">
          <span className="field-label">ملاحظات</span>
          <textarea rows={2} maxLength={NOTES_MAX} placeholder="مين يجيب الفحم؟" value={notes} onChange={e => setNotes(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!ok}>{busy ? 'لحظة…' : 'احفظ الجلسة'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
