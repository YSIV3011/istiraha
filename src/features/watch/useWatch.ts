import { useQuery } from '@tanstack/react-query'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'

export function useWatch() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.watch, queryFn: () => repo.watchItems() })
}
