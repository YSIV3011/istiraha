import { useEffect, useId, type ReactNode } from 'react'
import './Sheet.css'

type Props = { open: boolean; onClose: () => void; title: string; children: ReactNode }

/** Bottom sheet: slides over the tab bar; closes on backdrop tap or Escape. */
export default function Sheet({ open, onClose, title, children }: Props) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={e => e.stopPropagation()}>
        <div className="sheet-grip" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">{title}</h2>
        {children}
      </div>
    </div>
  )
}
