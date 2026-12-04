import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import { computeShares } from '../../lib/split'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

/** Do something as another member, then switch back to me. */
async function as<T>(repo: MemoryRepo, memberIndex: number, fn: () => Promise<T>): Promise<T> {
  const me = repo.state.meId
  repo.state.meId = ids(repo)[memberIndex]
  try {
    return await fn()
  } finally {
    repo.state.meId = me
  }
}

it('closing an order saves the shares computeShares gives for its items, fees and discount', async () => {
  const repo = demo()
  const [me, doctor] = ids(repo)
  const orderId = await repo.startOrder('البيك')
  await repo.addOrderItem(orderId, { name: 'برجر', qty: 1, priceH: 2500, memberIds: [me] })
  await repo.addOrderItem(orderId, { name: 'بطاطس', qty: 2, priceH: 750, memberIds: [me, doctor] })
  await as(repo, 1, () => repo.addOrderItem(orderId, { name: 'شاورما', qty: 1, priceH: 2000, memberIds: [doctor] }))

  renderWithRepo(<Shell />, repo, `/orders/${orderId}`)
  fireEvent.click(await screen.findByRole('button', { name: 'سكّر الطلب' }))
  const sheet = await screen.findByRole('dialog', { name: 'سكّر الطلب' })
  fireEvent.change(within(sheet).getByLabelText('التوصيل والخدمة'), { target: { value: '١٠' } })
  fireEvent.change(within(sheet).getByLabelText('الخصم'), { target: { value: '5' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'سجّلها' }))

  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  const e = repo.state.expenses[0]
  const items = repo.state.orders[0].items.map(({ name, qty, priceH, memberIds }) => ({ name, qty, priceH, memberIds }))
  expect(e.shares).toEqual(computeShares({ method: 'items', items, feesH: 1000, discountH: 500, payerId: me }, ids(repo)).shares)
  expect(e).toMatchObject({ splitMethod: 'items', source: 'order', payerId: me, title: 'طلب البيك', items })
  expect(repo.state.orders[0]).toMatchObject({ status: 'closed', expenseId: e.id })
})

it('an item another member adds shows up without a refresh', async () => {
  const repo = demo()
  const orderId = await repo.startOrder('هرفي')
  renderWithRepo(<Shell />, repo, `/orders/${orderId}`)
  await screen.findByRole('heading', { name: 'هرفي' })
  await act(async () => {
    await as(repo, 2, () => repo.addOrderItem(orderId, { name: 'وجبة دجاج', qty: 1, priceH: 2300, memberIds: [ids(repo)[2]] }))
  })
  expect(await screen.findByText('وجبة دجاج')).toBeInTheDocument()
})

it('only the member who started the order can close it', async () => {
  const repo = demo()
  const orderId = await as(repo, 1, () => repo.startOrder('ماكدونالدز'))
  await repo.addOrderItem(orderId, { name: 'بيج ماك', qty: 1, priceH: 2200, memberIds: [ids(repo)[0]] })
  renderWithRepo(<Shell />, repo, `/orders/${orderId}`)
  await screen.findByText('بيج ماك')
  expect(screen.queryByRole('button', { name: 'سكّر الطلب' })).not.toBeInTheDocument()
  await expect(repo.closeOrder(orderId, {} as never)).rejects.toThrow('forbidden')
})

it('adding my item from the order screen, shared with a friend', async () => {
  const repo = demo()
  const [me, doctor] = ids(repo)
  const orderId = await repo.startOrder('البيك')
  renderWithRepo(<Shell />, repo, `/orders/${orderId}`)
  const form = await screen.findByRole('form', { name: 'ضيف طلبك' })
  fireEvent.change(within(form).getByLabelText('وش طلبت؟'), { target: { value: 'مسحب' } })
  fireEvent.change(within(form).getByLabelText('السعر'), { target: { value: '18.5' } })
  fireEvent.click(within(form).getByRole('button', { name: 'الدكتور' }))
  fireEvent.click(within(form).getByRole('button', { name: 'أضف' }))
  await waitFor(() => expect(repo.state.orders[0].items).toHaveLength(1))
  expect(repo.state.orders[0].items[0]).toMatchObject({ name: 'مسحب', qty: 1, priceH: 1850, memberIds: [me, doctor], addedBy: me })
})

it('the dashboard shows an open order and links to it', async () => {
  const repo = demo()
  await as(repo, 3, () => repo.startOrder('كودو'))
  renderWithRepo(<Shell />, repo, '/')
  const slot = await screen.findByRole('region', { name: 'طلب مفتوح' })
  expect(within(slot).getByRole('link', { name: /طلب مفتوح من كودو — ضيف طلبك/ })).toBeInTheDocument()
})
