import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Repo } from './repo'
import { qk, TABLE_KEYS } from './queries'

const RepoCtx = createContext<Repo | null>(null)

export function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: 1000 * 60 * 60 * 24 * 7 } } })
}

export function RepoProvider({ repo, client, children }: { repo: Repo; client?: QueryClient; children: ReactNode }) {
  const [qc] = useState(() => client ?? makeQueryClient())
  return (
    <QueryClientProvider client={qc}>
      <RepoCtx.Provider value={repo}>{children}</RepoCtx.Provider>
    </QueryClientProvider>
  )
}

export function useRepo(): Repo {
  const r = useContext(RepoCtx)
  if (!r) throw new Error('RepoProvider missing')
  return r
}

export function useMembers() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.members, queryFn: () => repo.members() })
}

export function useMe() {
  const repo = useRepo()
  const meId = useQuery({ queryKey: qk.me, queryFn: () => repo.currentMemberId() })
  const members = useMembers()
  const me = members.data?.find(m => m.id === meId.data) ?? null
  return { meId: meId.data ?? null, me, isLoading: meId.isLoading || members.isLoading }
}

/** Keep every screen live: any table change invalidates the queries that read it. */
export function useRealtime() {
  const repo = useRepo()
  const qc = useQueryClient()
  useEffect(() => repo.subscribe(table => {
    for (const key of TABLE_KEYS[table] ?? [[table]]) qc.invalidateQueries({ queryKey: key })
  }), [repo, qc])
}
