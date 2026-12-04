import { screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import jokes from '../../content/jokes.json'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { formatSAR } from '../../lib/money'
import { renderWithRepo } from '../../test/render'

const demo = (now: Date) => createMemoryRepo({ seed: 'demo', now: () => now })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

function setNow(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(iso))
  return new Date(iso)
}
afterEach(() => vi.useRealTimers())

async function november(repo: MemoryRepo) {
  const [me, doctor] = ids(repo)
  const d: ExpenseDraft = {
    title: 'عشا', totalH: 30000, category: 'food', payerId: doctor, spentAt: '2026-11-10T18:00:00Z', splitMethod: 'equal', forApartment: false,
    voteId: null, receiptPath: null, note: '', source: 'manual', items: [], shares: { [me]: 15000, [doctor]: 15000 },
  }
  repo.state.meId = doctor
  await repo.saveExpense(d)
  repo.state.meId = me
}

it('the report names the winners with a line from the joke library', async () => {
  const repo = demo(setNow('2026-12-03T19:00:00Z'))
  await november(repo)
  renderWithRepo(<Shell />, repo, '/more/report/2026-11')
  await screen.findByRole('heading', { name: /تقرير الفضايح/ })
  const karim = await screen.findByRole('region', { name: 'الكريم' })
  await within(karim).findByText(/الدكتور/, { selector: '.award-winner' })
  const lines = jokes.award_karim.map(l => l.replace('{name}', 'الدكتور').replace('{amount}', formatSAR(30000)))
  expect(lines).toContain(karim.querySelector('.award-joke')?.textContent)
  const madyoon = screen.getByRole('region', { name: 'المديون / بخيل الشهر' })
  expect(within(madyoon).getByText(/الكابتن/, { selector: '.award-winner' })).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'الغايب' })).getByText('محد أخذها هالشهر')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'المصاريف' })).toHaveTextContent('300.00')
  expect(document.body.textContent).not.toMatch(/\{(name|amount|item)\}/)
})

it('opening the report without a month shows last month', async () => {
  const repo = demo(setNow('2026-12-03T19:00:00Z'))
  await november(repo)
  renderWithRepo(<Shell />, repo, '/more/report')
  expect(await screen.findByRole('heading', { name: /نوفمبر 2026/ })).toBeInTheDocument()
})

it('the dashboard shows the new report during the first week of the month only', async () => {
  const repo = demo(setNow('2026-12-03T19:00:00Z'))
  const { unmount } = renderWithRepo(<Shell />, repo, '/')
  const link = await screen.findByRole('link', { name: /تقرير الفضايح نزل/ })
  expect(link.getAttribute('href')).toMatch(/report\/2026-11$/)
  unmount()
  vi.setSystemTime(new Date('2026-12-10T19:00:00Z'))
  renderWithRepo(<Shell />, repo, '/')
  await screen.findByText('استراحة')
  await waitFor(() => expect(screen.queryByRole('link', { name: /تقرير الفضايح نزل/ })).not.toBeInTheDocument())
})
