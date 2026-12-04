import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { renderWithRepo } from '../../test/render'
import jokes from '../../content/jokes.json'
import { formatSAR } from '../../lib/money'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

it('an inside joke added on نكتنا is saved and shows up in its group', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/more/jokes')
  const form = await screen.findByRole('form', { name: 'نكتة جديدة' })
  fireEvent.change(within(form).getByLabelText('وين تطلع؟'), { target: { value: 'stock_out' } })
  fireEvent.change(within(form).getByLabelText('النكتة'), { target: { value: '{item} خلص؟ أكيد {name} السبب' } })
  fireEvent.click(within(form).getByRole('button', { name: 'أضف النكتة' }))
  await waitFor(() => expect(repo.state.insideJokes).toEqual([expect.objectContaining({ situation: 'stock_out', text: '{item} خلص؟ أكيد {name} السبب' })]))
  const group = await screen.findByRole('region', { name: 'غرض خلص' })
  expect(within(group).getByText('{item} خلص؟ أكيد {name} السبب')).toBeInTheDocument()
  fireEvent.change(within(form).getByLabelText('النكتة'), { target: { value: '{boss} يدفع' } })
  expect(within(form).getByRole('button', { name: 'أضف النكتة' })).toBeDisabled()
})

it('the dashboard roasts me by name when I owe the most', async () => {
  const repo = demo()
  const [me, doctor] = ids(repo)
  const draft: ExpenseDraft = {
    title: 'عشا', totalH: 10000, category: 'food', payerId: doctor, spentAt: NOW.toISOString(), splitMethod: 'equal', forApartment: false,
    voteId: null, receiptPath: null, note: '', source: 'manual', items: [], shares: { [me]: 5000, [doctor]: 5000 },
  }
  repo.state.meId = doctor
  await repo.saveExpense(draft)
  repo.state.meId = me
  renderWithRepo(<Shell />, repo, '/')
  const expected = jokes.big_debt.map(l => l.replace('{name}', 'الكابتن').replace('{amount}', formatSAR(5000)))
  await waitFor(() => expect(expected).toContain(document.querySelector('.dash-line')?.textContent))
})

it('saving a 500+ apartment purchase without a vote roasts the buyer in the toast', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/')
  fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
  const sheet = await screen.findByRole('dialog', { name: 'مصروف جديد' })
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '600' } })
  fireEvent.click(within(sheet).getByText('للاستراحة كلها'))
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  const toast = screen.getByRole('status')
  const expected = jokes.no_vote_buy.map(l => l.replace('{name}', 'الكابتن').replace('{amount}', formatSAR(60000)))
  await waitFor(() => expect(expected).toContain(toast.textContent))
})
