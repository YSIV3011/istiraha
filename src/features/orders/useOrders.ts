import { useQuery } from '@tanstack/react-query'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'

export function useOrders() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.orders, queryFn: () => repo.orders() })
}
