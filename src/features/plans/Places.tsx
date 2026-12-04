import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { avgStars, cleanUrl, PLACE_KIND_LABEL, PLACE_KINDS, PLACE_NAME_MAX, REVIEW_MAX, URL_MAX, type Place, type PlaceKind } from '../../lib/plans'
import { usePlaces } from './usePlans'

function NewPlace() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<PlaceKind>('restaurant')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const urlBad = url.trim() !== '' && !cleanUrl(url)
  const ok = name.trim().length > 0 && !urlBad && !busy

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      await repo.savePlace({ name, kind, mapsUrl: cleanUrl(url), note })
      await qc.invalidateQueries({ queryKey: qk.places })
      setName(''); setUrl(''); setNote('')
      toast('انضاف للقائمة ✓')
    } catch {
      toast('ما انضاف، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="plan-add" aria-label="مكان جديد" onSubmit={add} noValidate>
      <label className="field">
        <span className="field-label">اسم المكان</span>
        <input maxLength={PLACE_NAME_MAX} placeholder="المطعم اللي الكل يمدحه" value={name} onChange={e => setName(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="نوعه">
        {PLACE_KINDS.map(k => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{PLACE_KIND_LABEL[k]}</button>
        ))}
      </div>
      <div className="plan-add-row">
        <label className="field">
          <span className="field-label">رابط قوقل ماب</span>
          <input type="url" dir="ltr" inputMode="url" maxLength={URL_MAX} placeholder="اختياري" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={urlBad} />
        </label>
        <label className="field">
          <span className="field-label">ملاحظة</span>
          <input maxLength={300} placeholder="اختياري" value={note} onChange={e => setNote(e.target.value)} />
        </label>
      </div>
      {urlBad && <p className="field-error">الرابط لازم يبدأ بـ https://</p>}
      <button type="submit" className="btn btn-primary btn-small" disabled={!ok}>{busy ? 'لحظة…' : 'أضفه'}</button>
    </form>
  )
}

function Rate({ place }: { place: Place }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const mine = place.ratings.find(r => r.memberId === meId)
  const [stars, setStars] = useState(mine?.stars ?? 0)
  const [review, setReview] = useState(mine?.review ?? '')
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!stars || busy) return
    setBusy(true)
    try {
      await repo.ratePlace(place.id, stars, review)
      await qc.invalidateQueries({ queryKey: qk.places })
      toast('انحفظ تقييمك ✓')
    } catch {
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="rate" onSubmit={save} noValidate>
      <div className="stars" role="group" aria-label={`تقييمك لـ ${place.name}`}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" className={`star${n <= stars ? ' on' : ''}`} aria-pressed={stars === n} aria-label={`${n} من 5`} onClick={() => setStars(n)}>★</button>
        ))}
      </div>
      <div className="rate-row">
        <input aria-label={`كلمة عن ${place.name}`} maxLength={REVIEW_MAX} placeholder="كلمة وحدة تكفي" value={review} onChange={e => setReview(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-small" disabled={!stars || busy}>قيّم</button>
      </div>
    </form>
  )
}

/** أماكن نبي نجربها → جربناها, with everyone's stars. */
export default function Places() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: places = [], isLoading } = usePlaces()
  const wish = places.filter(p => !p.visitedAt)
  const tried = places.filter(p => p.visitedAt).sort((a, b) => (avgStars(b.ratings) ?? 0) - (avgStars(a.ratings) ?? 0))
  const name = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? '')

  const visited = async (id: string) => {
    try {
      await repo.markVisited(id)
      await qc.invalidateQueries({ queryKey: qk.places })
    } catch {
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    }
  }

  const link = (p: Place) => p.mapsUrl && <a href={p.mapsUrl} target="_blank" rel="noopener noreferrer" className="idea-link">الخريطة</a>

  return (
    <div className="plans-pane">
      <NewPlace />
      {isLoading && <p className="muted">لحظة…</p>}
      {!isLoading && <>
      <section className="place-group" aria-label="نبي نجربها">
        <h2>نبي نجربها</h2>
        {wish.length === 0 && <p className="muted small">القائمة فاضية. يعني جربتوا كل شي؟ ما أظن.</p>}
        <ul className="place-list">
          {wish.map(p => (
            <li key={p.id} className="place">
              <div className="place-body">
                <p className="place-name">{p.name} <span className="place-kind">{PLACE_KIND_LABEL[p.kind]}</span></p>
                {(p.note || p.mapsUrl) && <p className="muted small">{p.note} {link(p)}</p>}
              </div>
              <button type="button" className="btn btn-ghost btn-small" aria-label={`جربناها: ${p.name}`} onClick={() => void visited(p.id)}>جربناها</button>
            </li>
          ))}
        </ul>
      </section>
      <section className="place-group" aria-label="جربناها">
        <h2>جربناها</h2>
        {tried.length === 0 && <p className="muted small">لسا ما جربتوا شي من القائمة.</p>}
        <ul className="place-list">
          {tried.map(p => {
            const avg = avgStars(p.ratings)
            return (
              <li key={p.id} className="place tried">
                <div className="place-top">
                  <p className="place-name">{p.name} <span className="place-kind">{PLACE_KIND_LABEL[p.kind]}</span></p>
                  {avg !== null && (
                    <p className="place-avg" aria-label={`المعدل ${avg} من 5`}>
                      <span aria-hidden="true">★ </span><span>{avg}</span>
                    </p>
                  )}
                </div>
                {link(p)}
                {p.ratings.some(r => r.review) && (
                  <ul className="reviews">
                    {members.filter(m => p.ratings.some(r => r.memberId === m.id && r.review)).map(m => {
                      const r = p.ratings.find(x => x.memberId === m.id)!
                      return <li key={m.id}><b>{name(m.id)}</b> ({r.stars}★): {r.review}</li>
                    })}
                  </ul>
                )}
                <Rate place={p} />
              </li>
            )
          })}
        </ul>
      </section>
      </>}
    </div>
  )
}
