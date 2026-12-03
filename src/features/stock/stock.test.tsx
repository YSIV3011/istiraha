import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { needsVoteBadge } from '../../lib/rules'
import { nextLevel } from '../../lib/stock'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const item = (repo: MemoryRepo, name: string) => repo.state.stock.find(s => s.name === name)!

async function openBuyFlow() {
  fireEvent.click(await screen.findByRole('button', { name: 'اشتريتها' }))
  return screen.findByRole('dialog', { name: 'وش اشتريت؟' })
}

it('nextLevel cycles ok → low → out → ok', () => {
  expect(nextLevel('ok')).toBe('low')
  expect(nextLevel('low')).toBe('out')
  expect(nextLevel('out')).toBe('ok')
})

it('starts with the twelve items, all available', async () => {
  const items = await demo().stock()
  expect(items.map(i => i.name)).toEqual([
    'ماي', 'شاهي', 'قهوة', 'سكر', 'حليب', 'مشروبات غازية', 'سناكس', 'مناديل', 'أكياس زبالة', 'صابون مواعين', 'كاسات وصحون ورق', 'ثلج',
  ])
  expect(items.every(i => i.level === 'ok' && i.emoji.length > 0)).toBe(true)
})

it('two taps mark an item out: it joins the shopping list, everyone is told once, and who did it is recorded', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/stock')
  fireEvent.click(await screen.findByRole('button', { name: 'ثلج: متوفر' }))
  fireEvent.click(await screen.findByRole('button', { name: 'ثلج: قليل' }))
  await screen.findByRole('button', { name: 'ثلج: خلص' })
  const list = await screen.findByRole('list', { name: 'الناقص' })
  expect(within(list).getByText('ثلج')).toBeInTheDocument()
  await waitFor(() => expect(item(repo, 'ثلج')).toMatchObject({ level: 'out', updatedBy: repo.state.meId }))
  await waitFor(() => expect(repo.notified.filter(n => n.kind === 'stock_out')).toEqual([{ kind: 'stock_out', id: item(repo, 'ثلج').id }]))
  expect(repo.state.activity.filter(a => a.entity === 'stock')).toHaveLength(2)
})

it('buying two items saves one apartment expense split on all five and puts both back to متوفر', async () => {
  const repo = demo()
  await repo.setStockLevel(item(repo, 'ثلج').id, 'out')
  await repo.setStockLevel(item(repo, 'ماي').id, 'low')
  renderWithRepo(<Shell />, repo, '/stock')
  const sheet = await openBuyFlow()
  expect(within(sheet).getByRole('checkbox', { name: /ثلج/ })).toBeChecked()
  expect(within(sheet).getByRole('checkbox', { name: /ماي/ })).toBeChecked()
  expect(within(sheet).queryByRole('checkbox', { name: /قهوة/ })).not.toBeInTheDocument()
  fireEvent.click(within(sheet).getByRole('button', { name: 'أغراض ثانية (10)' }))
  expect(within(sheet).getByRole('checkbox', { name: /قهوة/ })).not.toBeChecked()
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '50' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'سجّلها' }))

  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  const e = repo.state.expenses[0]
  expect(e).toMatchObject({ totalH: 5000, category: 'supplies', forApartment: true, source: 'stock', payerId: repo.state.meId })
  expect(Object.keys(e.shares)).toHaveLength(5)
  expect(Object.values(e.shares).reduce((a, b) => a + b, 0)).toBe(5000)
  expect(item(repo, 'ثلج').level).toBe('ok')
  expect(item(repo, 'ماي').level).toBe('ok')
  await waitFor(() => expect(screen.queryByRole('list', { name: 'الناقص' })).not.toBeInTheDocument())
  expect(repo.notified).toContainEqual({ kind: 'expense', id: e.id })
})

it('600 SAR of stock is still saved and counted, with the "بدون تصويت" badge', async () => {
  const repo = demo()
  await repo.setStockLevel(item(repo, 'سناكس').id, 'out')
  renderWithRepo(<Shell />, repo, '/stock')
  const sheet = await openBuyFlow()
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '600' } })
  expect(within(sheet).getByRole('note')).toHaveTextContent('بدون تصويت')
  fireEvent.click(within(sheet).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(needsVoteBadge(repo.state.expenses[0])).toBe(true)
})

it('a purchase that fails to save leaves the levels as they were', async () => {
  const repo = demo()
  const ice = item(repo, 'ثلج')
  await repo.setStockLevel(ice.id, 'out')
  const [a] = repo.state.members.map(m => m.id)
  const bad: ExpenseDraft = {
    title: 'ثلج', totalH: 5000, category: 'supplies', payerId: a, spentAt: NOW.toISOString(), splitMethod: 'equal',
    forApartment: true, voteId: null, receiptPath: null, note: '', source: 'stock', shares: { [a]: 100 }, items: [],
  }
  await expect(repo.buyStock([ice.id], bad)).rejects.toThrow('shares_mismatch')
  expect(item(repo, 'ثلج').level).toBe('out')
  expect(repo.state.expenses).toHaveLength(0)
})

it('the dashboard lists what is low or out, and hides the card when nothing is', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/')
  await screen.findByText('رصيدك')
  expect(screen.queryByRole('region', { name: 'ناقص بالاستراحة' })).not.toBeInTheDocument()
  await act(async () => {
    await repo.setStockLevel(item(repo, 'ثلج').id, 'out')
    await repo.setStockLevel(item(repo, 'ماي').id, 'low')
  })
  const card = await screen.findByRole('region', { name: 'ناقص بالاستراحة' })
  expect(within(card).getByText('ثلج')).toBeInTheDocument()
  expect(within(card).getByText('ماي')).toBeInTheDocument()
  expect(within(card).queryByText('قهوة')).not.toBeInTheDocument()
})

it('members can add an item and take one off the list', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/stock')
  fireEvent.click(await screen.findByRole('button', { name: 'عدّل القائمة' }))
  fireEvent.change(screen.getByLabelText('غرض جديد'), { target: { value: ' فحم ' } })
  fireEvent.click(screen.getByRole('button', { name: 'أضف' }))
  await screen.findByRole('button', { name: 'فحم: متوفر' })
  fireEvent.click(screen.getByRole('button', { name: 'شيل ثلج' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: /^ثلج:/ })).not.toBeInTheDocument())
  expect((await repo.stock()).map(i => i.name)).toContain('فحم')
  expect((await repo.stock()).map(i => i.name)).not.toContain('ثلج')
})

it('the activity log says who changed which item', async () => {
  const repo = demo()
  await repo.setStockLevel(item(repo, 'ثلج').id, 'out')
  renderWithRepo(<Shell />, repo, '/more/activity')
  expect(await screen.findByText('أنت عدّلت غرض «ثلج»: خلص')).toBeInTheDocument()
})
