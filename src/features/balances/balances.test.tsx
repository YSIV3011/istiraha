import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

/** The doctor (b) paid; me (a) and b split it equally. */
const doctorPaid = (repo: MemoryRepo, totalH: number, id?: string): ExpenseDraft => {
  const [a, b] = ids(repo)
  return {
    id, title: 'عشا', totalH, category: 'food', payerId: b, spentAt: NOW.toISOString(), splitMethod: 'equal',
    forApartment: false, voteId: null, receiptPath: null, note: '', source: 'manual',
    shares: { [a]: totalH / 2, [b]: totalH / 2 }, items: [],
  }
}

const nets = () => screen.getAllByTestId(/^net-/).map(el => Number(el.getAttribute('data-net-h')))

it('after I send the full suggested transfer, my row leaves "تسوية" and everyone is told', async () => {
  const repo = demo()
  await repo.saveExpense(doctorPaid(repo, 6000))
  renderWithRepo(<Shell />, repo, '/balances')
  const row = (await screen.findByText('أنت تحوّل لـ الدكتور')).closest('li')!
  expect(within(row).getByText(/30\.00/)).toBeInTheDocument()
  fireEvent.click(within(row).getByRole('button', { name: 'حوّلت' }))
  const sheet = await screen.findByRole('dialog', { name: 'تحويل لـ الدكتور' })
  expect(within(sheet).getByLabelText('المبلغ')).toHaveValue('30')
  fireEvent.click(within(sheet).getByRole('button', { name: 'تم التحويل' }))
  await waitFor(() => expect(repo.state.transfers).toHaveLength(1))
  expect(repo.state.transfers[0]).toMatchObject({ fromId: ids(repo)[0], toId: ids(repo)[1], amountH: 3000 })
  await waitFor(() => expect(screen.queryByText('أنت تحوّل لـ الدكتور')).not.toBeInTheDocument())
  await waitFor(() => expect(repo.notified).toContainEqual({ kind: 'transfer', id: repo.state.transfers[0].id }))
})

it('expense, then a transfer, then the expense is edited: balances recompute and still add up to zero', async () => {
  const repo = demo()
  const [a, b] = ids(repo)
  renderWithRepo(<Shell />, repo, '/balances')
  let id = ''
  await act(async () => {
    id = await repo.saveExpense(doctorPaid(repo, 6000))
    await repo.addTransfer(a, b, 3000)
  })
  await waitFor(() => expect(screen.queryByText('أنت تحوّل لـ الدكتور')).not.toBeInTheDocument())
  await act(async () => { await repo.saveExpense(doctorPaid(repo, 10000, id)) })
  await waitFor(() => {
    const row = screen.getByText('أنت تحوّل لـ الدكتور').closest('li')!
    expect(within(row).getByText(/20\.00/)).toBeInTheDocument()
  })
  fireEvent.click(screen.getByRole('tab', { name: 'بالتفصيل' }))
  await waitFor(() => expect(nets()).toHaveLength(5))
  expect(nets().reduce((s, h) => s + h, 0)).toBe(0)
  expect(Number(screen.getByTestId(`net-${a}`).getAttribute('data-net-h'))).toBe(-2000)
  expect(Number(screen.getByTestId(`net-${b}`).getAttribute('data-net-h'))).toBe(2000)
})

it('offers "انسخ رقم STC Bank" only when the receiver saved a number', async () => {
  const repo = demo()
  await repo.saveExpense(doctorPaid(repo, 6000))
  renderWithRepo(<Shell />, repo, '/balances')
  const row = (await screen.findByText('أنت تحوّل لـ الدكتور')).closest('li')!
  fireEvent.click(within(row).getByRole('button', { name: 'حوّلت' }))
  const sheet = await screen.findByRole('dialog', { name: 'تحويل لـ الدكتور' })
  expect(within(sheet).queryByRole('button', { name: 'انسخ رقم STC Bank' })).not.toBeInTheDocument()
  expect(within(sheet).getByRole('button', { name: 'انسخ المبلغ' })).toBeInTheDocument()
})

it('shows the copy button when the receiver has a number', async () => {
  const repo = demo()
  repo.state.members[1].stcPhone = '0551234567'
  await repo.saveExpense(doctorPaid(repo, 6000))
  renderWithRepo(<Shell />, repo, '/balances')
  const row = (await screen.findByText('أنت تحوّل لـ الدكتور')).closest('li')!
  fireEvent.click(within(row).getByRole('button', { name: 'حوّلت' }))
  const sheet = await screen.findByRole('dialog', { name: 'تحويل لـ الدكتور' })
  expect(within(sheet).getByRole('button', { name: 'انسخ رقم STC Bank' })).toBeInTheDocument()
})

it('undo removes a transfer and the debt comes back', async () => {
  const repo = demo()
  const [a, b] = ids(repo)
  await repo.saveExpense(doctorPaid(repo, 6000))
  await repo.addTransfer(a, b, 3000)
  renderWithRepo(<Shell />, repo, '/balances')
  const history = await screen.findByRole('list', { name: 'التحويلات' })
  fireEvent.click(within(history).getByRole('button', { name: 'تراجع' }))
  await waitFor(() => expect(repo.state.transfers[0].deletedAt).not.toBeNull())
  expect(await screen.findByText('أنت تحوّل لـ الدكتور')).toBeInTheDocument()
})

it('memory repo rejects a zero or self transfer', async () => {
  const repo = demo()
  const [a, b] = ids(repo)
  await expect(repo.addTransfer(a, a, 100)).rejects.toThrow('bad_transfer')
  await expect(repo.addTransfer(a, b, 0)).rejects.toThrow('bad_transfer')
})
