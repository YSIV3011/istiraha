import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

async function as<T>(repo: MemoryRepo, memberIndex: number, fn: () => Promise<T>): Promise<T> {
  const me = repo.state.meId
  repo.state.meId = ids(repo)[memberIndex]
  try {
    return await fn()
  } finally {
    repo.state.meId = me
  }
}

it('tapping جاي on the next night-in marks me in and the card shows it', async () => {
  const repo = demo()
  await repo.saveNight({ startsAt: '2026-12-04T18:00:00Z', food: 'كبسة', orderId: null, watchItemId: null, notes: '' })
  renderWithRepo(<Shell />, repo, '/plans')
  const card = await screen.findByRole('region', { name: 'الجلسة الجاية' })
  expect(within(card).getByText('كبسة')).toBeInTheDocument()
  fireEvent.click(within(card).getByRole('button', { name: 'جاي' }))
  await waitFor(() => expect(within(card).getByRole('button', { name: 'جاي' })).toHaveAttribute('aria-pressed', 'true'))
  expect(within(card).getByText(/جايين: أنت/)).toBeInTheDocument()
  expect(repo.state.nights[0].rsvps).toEqual([{ memberId: ids(repo)[0], answer: 'in' }])
})

it('promoting the top idea creates an outing linked to it', async () => {
  const repo = demo()
  await as(repo, 1, () => repo.addIdea({ title: 'بولينج', placeUrl: null, roughCostH: 6000 }))
  const id = await repo.addIdea({ title: 'كارتينج', placeUrl: 'https://maps.app.goo.gl/x', roughCostH: null })
  await as(repo, 2, () => repo.toggleIdeaVote(id))
  renderWithRepo(<Shell />, repo, '/plans')
  fireEvent.click(await screen.findByRole('button', { name: 'أفكار' }))
  const list = await screen.findByRole('list', { name: 'الأفكار' })
  const rows = within(list).getAllByRole('listitem')
  expect(rows[0]).toHaveTextContent('كارتينج')
  fireEvent.click(within(rows[0]).getByRole('button', { name: 'حددها طلعة' }))
  const sheet = await screen.findByRole('dialog', { name: 'حدد الطلعة' })
  fireEvent.change(within(sheet).getByLabelText('متى؟'), { target: { value: '2026-12-05T20:30' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'اعتمدها' }))

  await waitFor(() => expect(repo.state.outings).toHaveLength(1))
  const o = repo.state.outings[0]
  expect(o).toMatchObject({ title: 'كارتينج', placeUrl: 'https://maps.app.goo.gl/x', ideaId: id, startsAt: '2026-12-05T17:30:00.000Z' })
  expect(repo.state.ideas.find(i => i.id === id)?.outingId).toBe(o.id)
})

it('upvoting an idea counts my vote once and a second tap takes it back', async () => {
  const repo = demo()
  await repo.addIdea({ title: 'مخيم', placeUrl: null, roughCostH: null })
  renderWithRepo(<Shell />, repo, '/plans')
  fireEvent.click(await screen.findByRole('button', { name: 'أفكار' }))
  const vote = await screen.findByRole('button', { name: /أبيها: مخيم/ })
  fireEvent.click(vote)
  await waitFor(() => expect(vote).toHaveAttribute('aria-pressed', 'true'))
  expect(repo.state.ideas[0].votes).toEqual([ids(repo)[0]])
  fireEvent.click(vote)
  await waitFor(() => expect(vote).toHaveAttribute('aria-pressed', 'false'))
  expect(repo.state.ideas[0].votes).toEqual([])
})

it('a place we tried moves to جربناها and shows the average of our ratings', async () => {
  const repo = demo()
  const id = await repo.savePlace({ name: 'كافيه الزاوية', kind: 'cafe', mapsUrl: null, note: '' })
  renderWithRepo(<Shell />, repo, '/plans')
  fireEvent.click(await screen.findByRole('button', { name: 'أماكن' }))
  const wish = await screen.findByRole('region', { name: 'نبي نجربها' })
  fireEvent.click(within(wish).getByRole('button', { name: 'جربناها: كافيه الزاوية' }))
  const tried = await screen.findByRole('region', { name: 'جربناها' })
  await within(tried).findByText('كافيه الزاوية')
  await as(repo, 1, () => repo.ratePlace(id, 3, 'عادي'))
  fireEvent.click(within(tried).getByRole('button', { name: '4 من 5' }))
  fireEvent.change(within(tried).getByLabelText('كلمة عن كافيه الزاوية'), { target: { value: 'القهوة نار' } })
  fireEvent.click(within(tried).getByRole('button', { name: 'قيّم' }))
  await waitFor(() => expect(repo.state.places[0].ratings).toHaveLength(2))
  expect(repo.state.places[0].ratings).toContainEqual({ memberId: ids(repo)[0], stars: 4, review: 'القهوة نار' })
  expect(await within(tried).findByText('3.5')).toBeInTheDocument()
})

it('an outing expense is split between the members who said جاي by default', async () => {
  const repo = demo()
  const [, doctor, eng] = ids(repo)
  const oid = await repo.saveOuting({ title: 'بولينج', placeUrl: null, startsAt: '2026-12-03T17:00:00Z', notes: '' })
  await as(repo, 1, () => repo.rsvp('outing', oid, 'in'))
  await as(repo, 2, () => repo.rsvp('outing', oid, 'in'))
  await as(repo, 3, () => repo.rsvp('outing', oid, 'out'))
  renderWithRepo(<Shell />, repo, '/')
  fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
  const sheet = await screen.findByRole('dialog', { name: 'مصروف جديد' })
  fireEvent.click(within(sheet).getByRole('button', { name: /طلعات/ }))
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '90' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(repo.state.expenses[0].shares).toEqual({ [doctor]: 4500, [eng]: 4500 })
})
