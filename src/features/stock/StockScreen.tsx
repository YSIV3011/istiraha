import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../components/Toast'
import { qk } from '../../data/queries'
import { useMe, useMembers, useRepo } from '../../data/RepoContext'
import { LEVEL_LABEL, shoppingList, type StockItem } from '../../lib/stock'
import { formatRiyadh, riyadhDate } from '../../lib/time'
import BuyFlow from './BuyFlow'
import { useJokeLine } from '../jokes/useJokes'
import { useCycleLevel, useStock } from './useStock'
import './stock.css'

/** "غرض واحد"، "غرضين"، "3 أغراض"، "11 غرض". */
export function countItems(n: number): string {
  if (n === 1) return 'غرض واحد'
  if (n === 2) return 'غرضين'
  return n <= 10 ? `${n} أغراض` : `${n} غرض`
}

const FILLED = { ok: 3, low: 1, out: 0 } as const

function Meter({ item }: { item: StockItem }) {
  return (
    <span className="stock-meter" aria-hidden="true">
      {[0, 1, 2].map(i => <i key={i} className={i < FILLED[item.level] ? 'on' : ''} />)}
    </span>
  )
}

export default function StockScreen() {
  const repo = useRepo()
  const qc = useQueryClient()
  const toast = useToast()
  const { meId } = useMe()
  const { data: members = [] } = useMembers()
  const { data: items = [], isLoading } = useStock()
  const cycle = useCycleLevel()
  const [buying, setBuying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState('')
  const short = shoppingList(items)
  const emptyLine = useJokeLine('empty_stock')
  const today = riyadhDate(new Date())

  const who = (i: StockItem) => {
    if (!i.updatedBy) return null
    const name = i.updatedBy === meId ? 'أنت' : members.find(m => m.id === i.updatedBy)?.name ?? 'واحد'
    const at = new Date(i.updatedAt)
    return `${name}، ${formatRiyadh(at, riyadhDate(at) === today ? 'time' : 'date')}`
  }

  const refresh = () => qc.invalidateQueries({ queryKey: qk.stock })

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    try {
      await repo.addStockItem(name, '📦')
      setNewName('')
      await refresh()
    } catch (err) {
      toast((err as Error).message === 'bad_name' ? 'الاسم طويل. خله أقل من 40 حرف' : 'ما انحفظ، تأكد من النت 📡', 'err')
    }
  }

  const remove = async (i: StockItem) => {
    try {
      await repo.removeStockItem(i.id)
      toast(`شلنا ${i.name} من القائمة`)
    } catch {
      toast('ما انحفظ، تأكد من النت 📡', 'err')
    }
    await refresh()
  }

  return (
    <main className="screen stock">
      <div className="stock-title">
        <h1>الأغراض</h1>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(v => !v)}>
          {editing ? 'خلصت تعديل' : 'عدّل القائمة'}
        </button>
      </div>

      <section className={`short-card${short.length ? ' has' : ''}`} aria-labelledby="short-h">
        <div className="short-head">
          <h2 id="short-h">الناقص</h2>
          {short.length > 0 && <span className="muted small">{countItems(short.length)}</span>}
        </div>
        {short.length > 0 ? (
          <ul className="short-chips" aria-label="الناقص">
            {short.map(i => (
              <li key={i.id} className={`short-chip lv-${i.level}`}>
                <span aria-hidden="true">{i.emoji}</span>
                <span>{i.name}</span>
                <span className="short-chip-level">{LEVEL_LABEL[i.level]}</span>
              </li>
            ))}
          </ul>
        ) : (
          !isLoading && <p className="muted short-empty">{items.length === 0 ? emptyLine : 'كل شي متوفر. صوّروا الشاشة، هاللحظة ما تتكرر 📸'}</p>
        )}
        <button type="button" className={`btn ${short.length ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setBuying(true)}>
          اشتريتها <span aria-hidden="true">🛒</span>
        </button>
      </section>

      <p className="muted small stock-hint">اضغط على الغرض يتغيّر وضعه: متوفر، قليل، خلص. لما يخلص يوصل تنبيه للكل.</p>

      {editing && (
        <form className="stock-add" onSubmit={add}>
          <label htmlFor="stock-new" className="sr-only">غرض جديد</label>
          <input id="stock-new" maxLength={40} placeholder="غرض جديد، مثلاً فحم" value={newName} onChange={e => setNewName(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-small" disabled={!newName.trim()}>أضف</button>
        </form>
      )}

      <ul className="stock-grid" aria-label="كل الأغراض">
        {items.map(i => (
          <li key={i.id} className="stock-cell">
            <button type="button" className={`stock-tile lv-${i.level}`} aria-label={`${i.name}: ${LEVEL_LABEL[i.level]}`}
              disabled={editing} onClick={() => void cycle(i.id)}>
              <span className="stock-emoji" aria-hidden="true">{i.emoji}</span>
              <span className="stock-name">{i.name}</span>
              <span className="stock-state"><Meter item={i} /><span className="stock-level">{LEVEL_LABEL[i.level]}</span></span>
              {who(i) && <span className="stock-who">{who(i)}</span>}
            </button>
            {editing && (
              <button type="button" className="stock-remove" aria-label={`شيل ${i.name}`} onClick={() => void remove(i)}>✕</button>
            )}
          </li>
        ))}
      </ul>

      {buying && <BuyFlow onClose={() => setBuying(false)} />}
    </main>
  )
}
