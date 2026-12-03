import { Link } from 'react-router-dom'
import './more.css'

/** The المزيد tab. Settings, activity and the rest join in Task 12. */
export default function More() {
  return (
    <main className="screen">
      <h1>المزيد</h1>
      <nav className="more-list" aria-label="المزيد">
        <Link to="/more/trash" className="more-item">
          <span className="more-icon" aria-hidden="true">🗑️</span>
          <span className="more-text">
            <span>المحذوفات</span>
            <span className="muted small">ترجّع أي مصروف انحذف خلال 30 يوم</span>
          </span>
        </Link>
      </nav>
    </main>
  )
}
