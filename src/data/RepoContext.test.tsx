import { useQuery } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import { renderWithRepo } from '../test/render'
import { createMemoryRepo } from './memoryRepo'
import { qk } from './queries'
import { useRealtime, useRepo } from './RepoContext'

function TransferCount() {
  useRealtime()
  const repo = useRepo()
  const { data } = useQuery({ queryKey: qk.transfers, queryFn: () => repo.transfers() })
  return <p>{data === undefined ? 'loading' : `transfers: ${data.length}`}</p>
}

it('a change that lands during the first load is not lost', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  const [a, b] = repo.state.members.map(m => m.id)
  renderWithRepo(<TransferCount />, repo)
  // The first load has started (and read an empty list) but has not finished yet.
  await act(async () => { await repo.addTransfer(a, b, 500) })
  await waitFor(() => expect(screen.getByText('transfers: 1')).toBeInTheDocument())
})
