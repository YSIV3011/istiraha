import { NavLink } from 'react-router-dom'
import './BottomTabs.css'

const TABS = [
  { to: '/', label: 'الرئيسية', icon: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { to: '/expenses', label: 'المصاريف', icon: 'M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM8 9h8M8 13h6' },
  { to: '/stock', label: 'الأغراض', icon: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2' },
  { to: '/plans', label: 'الطلعات', icon: 'M5 20V5h11l-2 4 2 4H5' },
  { to: '/more', label: 'المزيد', icon: 'M6 12h.01M12 12h.01M18 12h.01' },
]

export default function BottomTabs() {
  return (
    <nav className="tabs" aria-label="التنقل">
      {TABS.map(t => (
        <NavLink key={t.to} to={t.to} end={t.to === '/'} className="tab">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>
          <span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
