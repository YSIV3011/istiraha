import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useRepo } from '../../data/RepoContext'
import { cleanUrl, URL_MAX } from '../../lib/plans'
import { rankWatch, WATCH_KIND_LABEL, WATCH_KINDS, WATCH_TITLE_MAX, watchAvg, youtubeThumb, type WatchItem, type WatchKind } from '../../lib/watch'
import { useWatch } from './useWatch'
import { useJokeLine } from '../jokes/useJokes'
import '../expenses/expenses.css'
import '../plans/plans.css'
import './watch.css'

function AddWatch() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<WatchKind>('movie')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const urlBad = url.trim() !== '' && !cleanUrl(url)
  const ok = title.trim().length > 0 && !urlBad && !busy

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      await repo.addWatchItem({ title, kind, url: cleanUrl(url) })
      await qc.invalidateQueries({ queryKey: qk.watch })
      setTitle(''); setUrl('')
      toast('انضاف للقائمة ✓')
    } catch {
      toast('ما انضاف، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="plan-add" aria-label="أضف للقائمة" onSubmit={add} noValidate>
      <label className="field">
        <span className="field-label">وش اسمه؟</span>
        <input maxLength={WATCH_TITLE_MAX} placeholder="فيلم، مسلسل، مقطع يوتيوب…" value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <div className="chips" role="group" aria-label="نوعه">
        {WATCH_KINDS.map(k => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{WATCH_KIND_LABEL[k]}</button>
        ))}
      </div>
      <label className="field">
        <span className="field-label">الرابط</span>
        <input type="url" dir="ltr" inputMode="url" maxLength={URL_MAX} placeholder="اختياري. رابط يوتيوب يجيب الصورة لحاله" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={urlBad} />
      </label>
      {urlBad && <p className="field-error">الرابط لازم يبدأ بـ https://</p>}
      <button type="submit" className="btn btn-primary btn-small" disabled={!ok}>{busy ? 'لحظة…' : 'أضف'}</button>
    </form>
  )
}

function RateSheet({ item, onClose }: { item: WatchItem; onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const [stars, setStars] = useState(item.ratings.find(r => r.memberId === meId)?.stars ?? 0)
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!stars || busy) return
    setBusy(true)
    try {
      await repo.rateWatch(item.id, stars)
      await qc.invalidateQueries({ queryKey: qk.watch })
      toast(stars <= 2 ? 'انحفظ ✓ واضح إنه ما عجبك 😬' : 'انحفظ تقييمك ✓')
      onClose()
    } catch {
      toast('ما انحفظ، تأكد من النت 📡', 'err')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={`كيف كان ${item.title}؟`}>
      <form className="xform" onSubmit={save} noValidate>
        <div className="stars big" role="group" aria-label="تقييمك">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" className={`star${n <= stars ? ' on' : ''}`} aria-pressed={stars === n} aria-label={`${n} من 5`} onClick={() => setStars(n)}>★</button>
          ))}
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!stars || busy}>{busy ? 'لحظة…' : 'قيّم'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>بعدين</button>
        </div>
      </form>
    </Sheet>
  )
}

/** وش نشوف: add, upvote, watch, rate. */
export default function WatchList() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: items = [], isLoading } = useWatch()
  const [rating, setRating] = useState<string | null>(null)
  const emptyLine = useJokeLine('empty_watch')
  const toWatch = rankWatch(items)
  const watched = items.filter(i => i.watchedAt).sort((a, b) => Date.parse(b.watchedAt!) - Date.parse(a.watchedAt!))
  const rateItem = items.find(i => i.id === rating)

  const vote = async (id: string) => {
    try {
      await repo.toggleWatchVote(id)
      await qc.invalidateQueries({ queryKey: qk.watch })
    } catch {
      toast('ما وصل صوتك، تأكد من النت 📡', 'err')
    }
  }
  const seen = async (id: string) => {
    setRating(id)
    try {
      await repo.markWatched(id)
      await qc.invalidateQueries({ queryKey: qk.watch })
    } catch {
      setRating(null)
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    }
  }

  return (
    <main className="screen watch">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>وش نشوف</h1>
      <AddWatch />
      {isLoading && <p className="muted">لحظة…</p>}
      {!isLoading && toWatch.length === 0 && (
        <div className="empty">
          <p className="empty-title">القائمة فاضية 📺</p>
          <p className="muted">{emptyLine}</p>
        </div>
      )}
      {toWatch.length > 0 && (
        <ol className="watch-list" aria-label="وش نشوف">
          {toWatch.map(w => {
            const thumb = w.url ? youtubeThumb(w.url) : null
            const mine = !!meId && w.votes.includes(meId)
            return (
              <li key={w.id} className="watch-item">
                {thumb ? <img className="watch-thumb" src={thumb} alt="" loading="lazy" /> : <span className="watch-thumb none" aria-hidden="true">{w.kind === 'movie' ? '🎬' : w.kind === 'show' ? '📺' : '▶️'}</span>}
                <div className="watch-body">
                  <p className="watch-title">{w.title}</p>
                  <p className="muted small watch-meta">
                    {WATCH_KIND_LABEL[w.kind]}
                    {w.url && <a href={w.url} target="_blank" rel="noopener noreferrer" className="idea-link">افتح</a>}
                  </p>
                </div>
                <div className="watch-actions">
                  <button type="button" className="idea-vote" aria-pressed={mine} aria-label={`أبي أشوف: ${w.title}`} onClick={() => void vote(w.id)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l7 8h-4.5v6h-5v-6H5z" /></svg>
                    <span>{w.votes.length}</span>
                  </button>
                  <button type="button" className="btn btn-ghost btn-small" aria-label={`شفناه: ${w.title}`} onClick={() => void seen(w.id)}>شفناه</button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {watched.length > 0 && (
        <section className="place-group" aria-label="شفناها">
          <h2>شفناها</h2>
          <ul className="place-list">
            {watched.map(w => {
              const avg = watchAvg(w.ratings)
              const mine = w.ratings.find(r => r.memberId === meId)?.stars
              return (
                <li key={w.id} className="place">
                  <div className="place-body">
                    <p className="place-name">{w.title} <span className="place-kind">{WATCH_KIND_LABEL[w.kind]}</span></p>
                    <p className="muted small">{mine ? `تقييمك ${mine} من 5` : 'ما قيّمته'}</p>
                  </div>
                  {avg !== null && <p className="place-avg" aria-label={`المعدل ${avg} من 5`}><span aria-hidden="true">★ </span><span>{avg}</span></p>}
                  <button type="button" className="btn btn-ghost btn-small" aria-label={`قيّم ${w.title}`} onClick={() => setRating(w.id)}>قيّم</button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {rateItem && <RateSheet item={rateItem} onClose={() => setRating(null)} />}
    </main>
  )
}
