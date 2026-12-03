import { useEffect, useState, type ReactNode } from 'react'
import { matchPath, Navigate, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import InstallGuide from './InstallGuide'
import JoinScreen from './JoinScreen'
import SetupScreen from './SetupScreen'
import Splash from './Splash'
import { isStandalone } from './standalone'
import './auth.css'

export const CODE_KEY = 'istiraha.code'
const BROWSER_KEY = 'istiraha.browser'

/** Shows the app only to a joined member; otherwise setup, install guide or join. */
export default function Gate({ children }: { children: ReactNode }) {
  const repo = useRepo()
  const qc = useQueryClient()
  const { pathname } = useLocation()
  const joinMatch = matchPath('/join/:code', pathname)
  const urlCode = joinMatch?.params.code?.trim().toUpperCase()
  const [browserOk, setBrowserOk] = useState(() => sessionStorage.getItem(BROWSER_KEY) === '1')

  useEffect(() => { if (urlCode) localStorage.setItem(CODE_KEY, urlCode) }, [urlCode])

  const status = useQuery({ queryKey: qk.groupStatus, queryFn: () => repo.groupStatus() })
  const me = useQuery({ queryKey: qk.me, queryFn: () => repo.currentMemberId() })

  if (status.isLoading || me.isLoading) return <Splash />
  // A failed refetch with cached data (offline) keeps the app open; only a first load that failed blocks it.
  if ((status.isError && status.data === undefined) || (me.isError && me.data === undefined)) {
    return <Splash failed onRetry={() => { void status.refetch(); void me.refetch() }} />
  }

  if (me.data) return joinMatch ? <Navigate to="/" replace /> : <>{children}</>

  const code = urlCode ?? localStorage.getItem(CODE_KEY) ?? ''

  if (status.data === 'empty') {
    return (
      <SetupScreen
        onContinue={newCode => {
          localStorage.setItem(CODE_KEY, newCode)
          void qc.invalidateQueries({ queryKey: qk.groupStatus })
        }}
      />
    )
  }

  if (!isStandalone() && !browserOk) {
    return <InstallGuide code={code} onContinue={() => { sessionStorage.setItem(BROWSER_KEY, '1'); setBrowserOk(true) }} />
  }

  return (
    <JoinScreen
      initialCode={code}
      onCodeAccepted={c => localStorage.setItem(CODE_KEY, c)}
      onJoined={() => void qc.invalidateQueries({ queryKey: qk.me })}
    />
  )
}
