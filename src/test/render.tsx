import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient } from '@tanstack/react-query'
import { RepoProvider } from '../data/RepoContext'
import type { Repo } from '../data/repo'

/** Test-only: render inside a fresh query cache, the given repo and a memory router. */
export function renderWithRepo(ui: ReactElement, repo: Repo, route = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } } })
  return render(
    <RepoProvider repo={repo} client={client}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </RepoProvider>,
  )
}
