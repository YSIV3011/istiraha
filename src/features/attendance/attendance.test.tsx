import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRepo } from '../../data/memoryRepo'
import { renderWithRepo } from '../../test/render'
import { riyadhDay } from '../../lib/time'
import TonightStrip from './TonightStrip'

const NOW = new Date('2026-12-03T19:00:00Z') // 22:00 in Riyadh

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const setup = () => {
  const repo = createMemoryRepo({ seed: 'demo', now: () => NOW })
  const spy = vi.spyOn(repo, 'setAttendance')
  renderWithRepo(<TonightStrip />, repo)
  return { repo, spy }
}

it('shows all five as not decided yet', async () => {
  setup()
  expect(await screen.findAllByText('ما حدد')).toHaveLength(5)
})

it('tapping "موجود الحين" marks me here for tonight', async () => {
  const { spy, repo } = setup()
  fireEvent.click(await screen.findByRole('button', { name: 'وش وضعك الليلة؟' }))
  fireEvent.click(screen.getByRole('button', { name: 'موجود الحين' }))
  await waitFor(() => expect(spy).toHaveBeenCalledWith(riyadhDay(NOW), 'here', null))
  const mine = await screen.findByTestId(`tonight-${repo.state.meId}`)
  await waitFor(() => expect(within(mine).getByText('موجود')).toBeInTheDocument())
})

it('an ETA chip marks me coming at that time', async () => {
  const { spy, repo } = setup()
  fireEvent.click(await screen.findByRole('button', { name: 'وش وضعك الليلة؟' }))
  fireEvent.click(screen.getByRole('button', { name: '9م' }))
  await waitFor(() => expect(spy).toHaveBeenCalledWith(riyadhDay(NOW), 'coming', '9'))
  const mine = await screen.findByTestId(`tonight-${repo.state.meId}`)
  await waitFor(() => expect(within(mine).getByText('جاي 9م')).toBeInTheDocument())
})

it("shows the others' statuses, including not coming", async () => {
  const repo = createMemoryRepo({ seed: 'demo', now: () => NOW })
  const other = repo.state.members[1].id
  repo.state.attendance.push({ memberId: other, day: riyadhDay(NOW), status: 'not', eta: null })
  renderWithRepo(<TonightStrip />, repo)
  const row = await screen.findByTestId(`tonight-${other}`)
  await waitFor(() => expect(within(row).getByText('مو جاي')).toBeInTheDocument())
})

it("ignores yesterday's statuses", async () => {
  const repo = createMemoryRepo({ seed: 'demo', now: () => NOW })
  repo.state.attendance.push({ memberId: repo.state.members[2].id, day: '2026-12-02', status: 'here', eta: null })
  renderWithRepo(<TonightStrip />, repo)
  expect(await screen.findAllByText('ما حدد')).toHaveLength(5)
})
