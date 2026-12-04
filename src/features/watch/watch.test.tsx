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

it('adding a YouTube video shows its thumbnail, and the most voted item is on top', async () => {
  const repo = demo()
  const film = await repo.addWatchItem({ title: 'فيلم قديم', kind: 'movie', url: null })
  renderWithRepo(<Shell />, repo, '/more/watch')
  const form = await screen.findByRole('form', { name: 'أضف للقائمة' })
  fireEvent.change(within(form).getByLabelText('وش اسمه؟'), { target: { value: 'مقلب الشباب' } })
  fireEvent.click(within(form).getByRole('button', { name: 'يوتيوب' }))
  fireEvent.change(within(form).getByLabelText('الرابط'), { target: { value: 'https://youtu.be/dQw4w9WgXcQ' } })
  fireEvent.click(within(form).getByRole('button', { name: 'أضف' }))
  await waitFor(() => expect(repo.state.watch).toHaveLength(2))
  expect(repo.state.watch[1]).toMatchObject({ title: 'مقلب الشباب', kind: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ', watchedAt: null })

  const list = await screen.findByRole('list', { name: 'وش نشوف' })
  await within(list).findByText('مقلب الشباب')
  // The thumbnail is decorative (alt=""): the title next to it already says what it is.
  expect([...list.querySelectorAll('img')].map(i => i.getAttribute('src'))).toEqual(['https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'])
  await as(repo, 1, () => repo.toggleWatchVote(repo.state.watch[1].id))
  await waitFor(() => expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('مقلب الشباب'))
  fireEvent.click(within(list).getByRole('button', { name: /أبي أشوف: فيلم قديم/ }))
  await waitFor(() => expect(repo.state.watch.find(w => w.id === film)?.votes).toEqual([ids(repo)[0]]))
})

it('marking an item watched asks for my rating, and the watched list shows the average', async () => {
  const repo = demo()
  const id = await repo.addWatchItem({ title: 'الدحيح', kind: 'show', url: null })
  renderWithRepo(<Shell />, repo, '/more/watch')
  const list = await screen.findByRole('list', { name: 'وش نشوف' })
  fireEvent.click(await within(list).findByRole('button', { name: 'شفناه: الدحيح' }))
  const sheet = await screen.findByRole('dialog', { name: 'كيف كان الدحيح؟' })
  await waitFor(() => expect(repo.state.watch[0].watchedAt).not.toBeNull())
  await as(repo, 1, () => repo.rateWatch(id, 2))
  fireEvent.click(within(sheet).getByRole('button', { name: '5 من 5' }))
  fireEvent.click(within(sheet).getByRole('button', { name: 'قيّم' }))
  await waitFor(() => expect(repo.state.watch[0].ratings).toContainEqual({ memberId: ids(repo)[0], stars: 5 }))
  const watched = await screen.findByRole('region', { name: 'شفناها' })
  expect(await within(watched).findByText('3.5')).toBeInTheDocument()
  await expect(repo.toggleWatchVote(id)).rejects.toThrow('watched')
})

it('the night-in can pick what to watch from the list', async () => {
  const repo = demo()
  const id = await repo.addWatchItem({ title: 'باب الحارة', kind: 'show', url: null })
  renderWithRepo(<Shell />, repo, '/plans')
  fireEvent.click(await screen.findByRole('button', { name: 'حدد جلسة' }))
  const sheet = await screen.findByRole('dialog', { name: 'جلسة جديدة' })
  fireEvent.click(within(sheet).getByRole('button', { name: 'باب الحارة' }))
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ الجلسة' }))
  await waitFor(() => expect(repo.state.nights).toHaveLength(1))
  expect(repo.state.nights[0].watchItemId).toBe(id)
  const card = await screen.findByRole('region', { name: 'الجلسة الجاية' })
  expect(await within(card).findByText('باب الحارة')).toBeInTheDocument()
})
