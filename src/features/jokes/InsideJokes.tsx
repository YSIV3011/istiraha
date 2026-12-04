import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { INSIDE_JOKE_MAX, SITUATION_LABEL, SITUATIONS, type Situation } from '../../lib/jokes'
import { useInsideJokes } from './useJokes'
import '../expenses/expenses.css'
import '../plans/plans.css'
import './jokes.css'

/** نكتنا: the group's own lines, mixed into the built-in ones. Stored in the private database only. */
export default function InsideJokes() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: jokes = [], isLoading } = useInsideJokes()
  const [situation, setSituation] = useState<Situation>('dashboard')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const badPlaceholder = /\{(?!(name|amount|item)\})[^}]*\}/.test(text)
  const ok = text.trim().length > 0 && !badPlaceholder && !busy
  const name = (id: string) => (id === meId ? 'أنت' : members.find(m => m.id === id)?.name ?? 'واحد')

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    setBusy(true)
    try {
      await repo.addInsideJoke(situation, text)
      await qc.invalidateQueries({ queryKey: qk.insideJokes })
      setText('')
      toast('انضافت النكتة ✓ بتطلع لكم قريب')
    } catch {
      toast('ما انضافت، تأكد من النت 📡', 'err')
    } finally {
      setBusy(false)
    }
  }
  const remove = async (id: string) => {
    try {
      await repo.removeInsideJoke(id)
      await qc.invalidateQueries({ queryKey: qk.insideJokes })
    } catch {
      toast('ما انشالت، تأكد من النت 📡', 'err')
    }
  }

  const groups = SITUATIONS.map(s => [s, jokes.filter(j => j.situation === s)] as const).filter(([, list]) => list.length > 0)

  return (
    <main className="screen jokes">
      <Link to="/more" className="back">→ المزيد</Link>
      <h1>نكتنا</h1>
      <p className="muted small jokes-intro">نكتكم الخاصة تختلط مع نكت التطبيق. تنحفظ عندكم بس، ما تطلع لأحد برا الخمسة.</p>
      <form className="plan-add" aria-label="نكتة جديدة" onSubmit={add} noValidate>
        <label className="field">
          <span className="field-label">وين تطلع؟</span>
          <select value={situation} onChange={e => setSituation(e.target.value as Situation)}>
            {SITUATIONS.map(s => <option key={s} value={s}>{SITUATION_LABEL[s]}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">النكتة</span>
          <textarea rows={3} maxLength={INSIDE_JOKE_MAX} placeholder="مثال: {name} وعد يجيب الفحم من 2019" value={text} onChange={e => setText(e.target.value)} aria-invalid={badPlaceholder} />
        </label>
        <p className="muted small">تقدر تكتب {'{name}'} للاسم، {'{amount}'} للمبلغ، و{'{item}'} للغرض. التطبيق يعبّيها لحاله.</p>
        {badPlaceholder && <p className="field-error">فيه قوس {'{…}'} غريب. المسموح {'{name}'} و{'{amount}'} و{'{item}'} بس.</p>}
        <button type="submit" className="btn btn-primary btn-small" disabled={!ok}>{busy ? 'لحظة…' : 'أضف النكتة'}</button>
      </form>
      {isLoading && <p className="muted">لحظة…</p>}
      {!isLoading && jokes.length === 0 && (
        <div className="empty">
          <p className="empty-title">ولا نكتة خاصة للحين</p>
          <p className="muted">أكيد عندكم سالفة الكل يعرفها. اكتبوها.</p>
        </div>
      )}
      {groups.map(([s, list]) => (
        <section key={s} className="place-group" aria-label={SITUATION_LABEL[s]}>
          <h2>{SITUATION_LABEL[s]}</h2>
          <ul className="place-list">
            {list.map(j => (
              <li key={j.id} className="place">
                <div className="place-body">
                  <p className="joke-text">{j.text}</p>
                  <p className="muted small">من {name(j.addedBy)}</p>
                </div>
                <button type="button" className="btn btn-ghost btn-small" aria-label={`شيل النكتة: ${j.text}`} onClick={() => void remove(j.id)}>شيلها</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
