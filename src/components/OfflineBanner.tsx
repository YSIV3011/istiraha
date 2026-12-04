import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useJokeLine } from '../features/jokes/useJokes'
import './OfflineBanner.css'

/** Offline = the phone says so, or the latest fetch of something failed (backend asleep, bad signal). */
export function useOffline(): boolean {
  const qc = useQueryClient()
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  const cache = qc.getQueryCache()
  const failed = useSyncExternalStore(
    cb => cache.subscribe(cb),
    () => cache.getAll().some(q => q.state.status === 'error' && q.state.fetchStatus === 'idle'),
  )
  return !online || failed
}

export default function OfflineBanner() {
  const line = useJokeLine('offline')
  if (!useOffline()) return null
  return (
    <div className="offline-banner" role="alert">
      <b>مافي نت — هذي آخر بيانات</b> <span className="offline-joke">{line}</span>
    </div>
  )
}
