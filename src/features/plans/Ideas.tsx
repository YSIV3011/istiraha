import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import Money from '../../components/Money'
import Sheet from '../../components/Sheet'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useRepo } from '../../data/RepoContext'
import { parseOptionalSAR } from '../../lib/money'
import { cleanUrl, fromLocalInput, rankIdeas, TITLE_MAX, toLocalInput, URL_MAX, type Idea } from '../../lib/plans'
import { defaultStart } from './NightForm'
import { useIdeas } from './usePlans'
import { useJokeLine } from '../jokes/useJokes'

function PromoteSheet({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [when, setWhen] = useState(() => toLocalInput(defaultStart(new Date(), 20)))
  const [busy, setBusy] = useState(false)
  const startsAt = fromLocalInput(when)

  const go = async (e: FormEvent) => {
    e.preventDefault()
    if (!startsAt || busy) return
    setBusy(true)
    try {
      await repo.promoteIdea(idea.id, startsAt)
      await Promise.all([qc.invalidateQueries({ queryKey: qk.ideas }), qc.invalidateQueries({ queryKey: qk.outings })])
      toast(`«${idea.title}» صارت طلعة رسمية 🎉`)
      onClose()
    } catch (err) {
      toast((err as Error).message === 'promoted' ? 'أحد سبقك وحددها 😅' : 'ما انحفظت، تأكد من النت 📡', 'err')
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="حدد الطلعة">
      <form className="xform" onSubmit={go} noValidate>
        <p className="promote-what">{idea.title}</p>
        <label className="field">
          <span className="field-label">متى؟</span>
          <input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} aria-invalid={!startsAt} />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={!startsAt || busy}>{busy ? 'لحظة…' : 'اعتمدها'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Sheet>
  )
}

function NewIdea() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [cost, setCost] = useState('')
  const [busy, setBusy] = useState(false)
  const urlBad = url.trim() !== '' && !cleanUrl(url)
  const costH = parseOptionalSAR(cost)
  const ok = title.trim().length > 0 && !urlBad && costH !== null && !busy

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      await repo.addIdea({ title, placeUrl: cleanUrl(url), roughCostH: costH || null })
      await qc.invalidateQueries({ queryKey: qk.ideas })
      setTitle(''); setUrl(''); setCost('')
      toast('انضافت الفكرة ✓ خل الشباب يصوتون')
    } catch {
      toast('ما انضافت، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="plan-add" aria-label="فكرة جديدة" onSubmit={add} noValidate>
      <label className="field">
        <span className="field-label">وش الفكرة؟</span>
        <input maxLength={TITLE_MAX} placeholder="كارتينج، مخيم، سينما…" value={title} onChange={e => setTitle(e.target.value)} />
      </label>
      <div className="plan-add-row">
        <label className="field">
          <span className="field-label">رابط المكان</span>
          <input type="url" dir="ltr" inputMode="url" maxLength={URL_MAX} placeholder="اختياري" value={url} onChange={e => setUrl(e.target.value)} aria-invalid={urlBad} />
        </label>
        <label className="field">
          <span className="field-label">كم تقريباً على الواحد؟</span>
          <input inputMode="decimal" dir="ltr" placeholder="اختياري" value={cost} onChange={e => setCost(e.target.value)} aria-invalid={costH === null} />
        </label>
      </div>
      {urlBad && <p className="field-error">الرابط لازم يبدأ بـ https://</p>}
      <button type="submit" className="btn btn-primary btn-small" disabled={!ok}>{busy ? 'لحظة…' : 'أضف الفكرة'}</button>
    </form>
  )
}

/** أفكار طلعات: anyone adds one, everyone upvotes, the top one becomes an outing. */
export default function Ideas() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: ideas = [], isLoading } = useIdeas()
  const [promoting, setPromoting] = useState<Idea | null>(null)
  const emptyLine = useJokeLine('empty_plans')
  const open = rankIdeas(ideas.filter(i => !i.outingId))
  const done = ideas.filter(i => i.outingId)

  const vote = async (id: string) => {
    try {
      await repo.toggleIdeaVote(id)
      await qc.invalidateQueries({ queryKey: qk.ideas })
    } catch {
      toast('ما وصل صوتك، تأكد من النت 📡', 'err')
    }
  }

  return (
    <div className="plans-pane">
      <NewIdea />
      {isLoading && <p className="muted">لحظة…</p>}
      {!isLoading && open.length === 0 && (
        <div className="empty">
          <p className="empty-title">ولا فكرة 🦗</p>
          <p className="muted">{emptyLine}</p>
        </div>
      )}
      {open.length > 0 && (
        <ol className="idea-list" aria-label="الأفكار">
          {open.map(i => {
            const mine = !!meId && i.votes.includes(meId)
            return (
              <li key={i.id} className="idea">
                <button type="button" className="idea-vote" aria-pressed={mine} aria-label={`أبيها: ${i.title}`} onClick={() => void vote(i.id)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l7 8h-4.5v6h-5v-6H5z" /></svg>
                  <span>{i.votes.length}</span>
                </button>
                <div className="idea-body">
                  <p className="idea-title">{i.title}</p>
                  <p className="muted small idea-meta">
                    {i.roughCostH ? <>تقريباً <Money h={i.roughCostH} /> على الواحد</> : 'التكلفة مو معروفة'}
                    {i.placeUrl && <a href={i.placeUrl} target="_blank" rel="noopener noreferrer" className="idea-link">المكان</a>}
                  </p>
                </div>
                <button type="button" className="btn btn-ghost btn-small" onClick={() => setPromoting(i)}>حددها طلعة</button>
              </li>
            )
          })}
        </ol>
      )}
      {done.length > 0 && (
        <section className="idea-done" aria-label="صارت طلعات">
          <h2>صارت طلعات</h2>
          <ul>{done.map(i => <li key={i.id}>{i.title} <span aria-hidden="true">✓</span></li>)}</ul>
        </section>
      )}
      {promoting && <PromoteSheet idea={promoting} onClose={() => setPromoting(null)} />}
    </div>
  )
}
