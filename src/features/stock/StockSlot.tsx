import { Link } from 'react-router-dom'
import { LEVEL_LABEL, shoppingList } from '../../lib/stock'
import { registerDashboardSlot } from '../home/slots'
import { useStock } from './useStock'
import './stock.css'

/** Dashboard: what is قليل or خلص right now. Hidden when nothing is. */
export function StockSlot() {
  const { data = [] } = useStock()
  const short = shoppingList(data)
  if (short.length === 0) return null
  return (
    <section className="short-card has dash-short" aria-labelledby="dash-short-h">
      <div className="short-head">
        <h2 id="dash-short-h">ناقص بالاستراحة</h2>
        <Link to="/stock" className="short-link">افتح القائمة</Link>
      </div>
      <ul className="short-chips">
        {short.map(i => (
          <li key={i.id} className={`short-chip lv-${i.level}`}>
            <span aria-hidden="true">{i.emoji}</span>
            <span>{i.name}</span>
            <span className="short-chip-level">{LEVEL_LABEL[i.level]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

registerDashboardSlot('stock', StockSlot)
