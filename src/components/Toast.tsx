import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import './Toast.css'

type Tone = 'ok' | 'err'
type Show = (message: string, tone?: Tone) => void

const ToastCtx = createContext<Show>(() => {})

/** One short message at a time, above the tab bar and any open sheet. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ key: number; message: string; tone: Tone } | null>(null)
  const seq = useRef(0)
  const show = useCallback<Show>((message, tone = 'ok') => setToast({ key: ++seq.current, message, tone }), [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.tone === 'err' ? 4500 : 3000)
    return () => clearTimeout(t)
  }, [toast])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast-slot" role="status" aria-live="polite">
        {toast && <div key={toast.key} className={`toast toast-${toast.tone}`}>{toast.message}</div>}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
