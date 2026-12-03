import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../App'
import { createMemoryRepo } from '../data/memoryRepo'
import { renderWithRepo } from '../test/render'
import { enablePush, keyToBytes } from './subscribe'

const KEY = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'

function stubInstalled(permission: NotificationPermission, answer: NotificationPermission = 'granted') {
  const requestPermission = vi.fn(async () => answer)
  vi.stubGlobal('Notification', { permission, requestPermission })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone'), media: q, addEventListener() {}, removeEventListener() {} }))
  return requestPermission
}

function stubServiceWorker() {
  const json = { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }
  const subscribe = vi.fn(async () => ({ toJSON: () => json }))
  const pushManager = { getSubscription: vi.fn(async () => null), subscribe }
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager }) } })
  vi.stubGlobal('PushManager', function PushManager() {})
  return { subscribe, json }
}

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

it('keyToBytes decodes a base64url VAPID key to 65 bytes', () => {
  const bytes = keyToBytes(KEY)
  expect(bytes).toHaveLength(65)
  expect(bytes[0]).toBe(4)
})

it('enablePush: unsupported without push APIs, denied when refused, saved when granted', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  expect(await enablePush(repo)).toBe('unsupported')

  stubInstalled('default', 'denied')
  stubServiceWorker()
  expect(await enablePush(repo)).toBe('denied')
  expect(repo.state.pushSubscriptions).toHaveLength(0)

  stubInstalled('default', 'granted')
  const { subscribe, json } = stubServiceWorker()
  repo.state.pushPublicKey = KEY
  expect(await enablePush(repo)).toBe('granted')
  expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: keyToBytes(KEY) })
  expect(repo.state.pushSubscriptions).toEqual([{ memberId: repo.state.meId, sub: json }])
})

it('the dashboard asks to turn on notifications only in the installed app, while undecided', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  renderWithRepo(<Shell />, repo, '/')
  await screen.findByText('رصيدك')
  expect(screen.queryByRole('button', { name: /فعّل التنبيهات/ })).not.toBeInTheDocument()
})

it('tapping the card asks for permission; a refusal explains how to turn it on later', async () => {
  const ask = stubInstalled('default', 'denied')
  stubServiceWorker()
  const repo = createMemoryRepo({ seed: 'demo' })
  renderWithRepo(<Shell />, repo, '/')
  fireEvent.click(await screen.findByRole('button', { name: /فعّل التنبيهات/ }))
  await waitFor(() => expect(ask).toHaveBeenCalled())
  expect(await screen.findByText(/من إعدادات الآيفون/)).toBeInTheDocument()
})

it('when notifications are already allowed (signed back in on the same phone), the app quietly saves the subscription again', async () => {
  stubInstalled('granted')
  const { subscribe } = stubServiceWorker()
  const repo = createMemoryRepo({ seed: 'demo' })
  repo.state.pushPublicKey = KEY
  renderWithRepo(<Shell />, repo, '/')
  await waitFor(() => expect(repo.state.pushSubscriptions).toHaveLength(1))
  expect(subscribe).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('button', { name: /فعّل التنبيهات/ })).not.toBeInTheDocument()
})

it('settings: each kind of notification can be muted, and it sticks', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  renderWithRepo(<Shell />, repo, '/more/settings')
  const card = await screen.findByRole('region', { name: 'التنبيهات' })
  const expense = within(card).getByRole('switch', { name: 'مصروف يشملك' })
  await waitFor(() => expect(expense).toBeChecked())
  fireEvent.click(expense)
  await waitFor(() => expect(repo.state.prefs[repo.state.meId!]?.expense).toBe(false))
  expect(await repo.prefs()).toMatchObject({ expense: false, vote: true, transfer: true, stock_out: true })
  await waitFor(() => expect(within(card).getByRole('switch', { name: 'مصروف يشملك' })).not.toBeChecked())
})
