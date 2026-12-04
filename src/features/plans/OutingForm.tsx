import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'
import { cleanUrl, fromLocalInput, NOTES_MAX, TITLE_MAX, toLocalInput, URL_MAX, type Outing } from '../../lib/plans'
import { defaultStart } from './NightForm'
import '../expenses/expenses.css'

export default function OutingForm({ outing, onClose }: { outing?: Outing; onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState(outing?.title ?? '')
  const [when, setWhen] = useState(() => toLocalInput(outing?.startsAt ?? defaultStart(new Date(), 20)))
  const [url, setUrl] = useState(outing?.placeUrl ?? '')
  const [notes, setNotes] = useState(outing?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const startsAt = fromLocalInput(when)
  const urlBad = url.trim() !== '' && !cleanUrl(url)
  const ok = title.trim().length > 0 && !!startsAt && !urlBad && !busy

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok || !startsAt) return
    setBusy(true)
    try {
      await repo.saveOuting({ id: outing?.id, title, placeUrl: cleanUrl(url), startsAt, notes })
      await qc.invalidateQueries({ queryKey: qk.outings })
      toast(outing ? 'انعدلت الطلعة ✓' : 'انحطت الطلعة ✓ ننتظر الردود')
      onClose()
    } catch {
      toast('ما انحفظت، تأكد من النت 📡', 'err')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={outing ? 'عدّل الطلعة' : 'طلعة جديدة'}>
      <form className="xform" onSubmit={save} noValidate>
        <label className="field">
          <span className="field-label">وين؟</span>
          <input maxLength={TITLE_MAX} placeholder="بولينج، بر، مطعم جديد…" value={title} onChange={e => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">متى؟</span>
          <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} aria-invalid={!startsAt} />
        </label>
        <label className="field">
          <span className="field-label">رابط المكان</span>
          <input type="url" dir="ltr" inputMode="url" maxLength={URL_MAX} placeholder="https://maps.app.goo.gl/…" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={urlBad} />
          {urlBad && <span className="field-error">الرابط لازم يبدأ بـ https://</span>}
        </label>
        <label className="field">
          <span className="field-label">ملاحظات</span>
          <textarea rows={2} maxLength={NOTES_MAX} placeholder="نتجمع عند الاستراحة؟" value={notes} onChange={e => setNotes(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!ok}>{busy ? 'لحظة…' : 'احفظ الطلعة'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}
