import './Fab.css'

export default function Fab({ onClick, label = 'مصروف جديد' }: { onClick?: () => void; label?: string }) {
  return (
    <button type="button" className="fab" onClick={onClick} aria-label={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
    </button>
  )
}
