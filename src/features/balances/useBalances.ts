import { useQuery } from '@tanstack/react-query'
import { useMembers, useRepo } from '../../data/RepoContext'
import { qk } from '../../data/queries'
import { netBalances, pairwiseDebts, simplifyDebts, type Debt } from '../../lib/balances'

/** Everyone's position from live expenses and transfers. `net` always sums to zero. */
export function useBalances() {
  const repo = useRepo()
  const members = useMembers()
  const expenses = useQuery({ queryKey: qk.expenses, queryFn: () => repo.expenses() })
  const transfers = useQuery({ queryKey: qk.transfers, queryFn: () => repo.transfers() })
  const order = (members.data ?? []).map(m => m.id)
  const exps = expenses.data ?? []
  const trs = transfers.data ?? []
  const net = netBalances(exps, trs, order)
  const simplified: Debt[] = simplifyDebts(net, order)
  const pairwise: Debt[] = pairwiseDebts(exps, trs, order)
  return {
    net, simplified, pairwise, transfers: trs,
    isLoading: members.isLoading || expenses.isLoading || transfers.isLoading,
    isError: members.isError || expenses.isError || transfers.isError,
  }
}
