import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach } from 'vitest'
import Gate from './Gate'
import { createMemoryRepo } from '../../data/memoryRepo'
import { renderWithRepo } from '../../test/render'

const setStandalone = (on: boolean) => Object.defineProperty(window.navigator, 'standalone', { value: on, configurable: true })
const app = <Gate><div>داخل التطبيق</div></Gate>

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setStandalone(true) })
afterEach(() => setStandalone(false))

async function signedOutDemo() {
  const repo = createMemoryRepo({ seed: 'demo' })
  await repo.signOut()
  return repo
}

it('installed app with nothing stored asks for the code (no blank screen, no loop)', async () => {
  renderWithRepo(app, await signedOutDemo())
  const field = await screen.findByLabelText('كود الاستراحة')
  expect(field).toHaveValue('')
  expect(field).toBeEnabled()
  expect(field).toHaveFocus()
})

it('the invite route pre-fills and remembers the code', async () => {
  renderWithRepo(app, await signedOutDemo(), '/join/abc234')
  expect(await screen.findByLabelText('كود الاستراحة')).toHaveValue('ABC234')
  expect(localStorage.getItem('istiraha.code')).toBe('ABC234')
})

it('joins with code → name → existing PIN and lands in the app', async () => {
  const user = userEvent.setup()
  renderWithRepo(app, await signedOutDemo())
  await user.type(await screen.findByLabelText('كود الاستراحة'), 'demo23')
  await user.click(screen.getByRole('button', { name: 'التالي' }))
  await user.click(await screen.findByRole('button', { name: /الدكتور/ }))
  await user.type(await screen.findByLabelText('الرقم السري'), '1234')
  expect(await screen.findByText('داخل التطبيق')).toBeInTheDocument()
})

it('accepts a PIN typed with Arabic digits', async () => {
  const user = userEvent.setup()
  renderWithRepo(app, await signedOutDemo(), '/join/DEMO23')
  await user.click(await screen.findByRole('button', { name: 'التالي' }))
  await user.click(await screen.findByRole('button', { name: /الشيف/ }))
  await user.type(await screen.findByLabelText('الرقم السري'), '١٢٣٤')
  expect(await screen.findByText('داخل التطبيق')).toBeInTheDocument()
})

it('wrong code, wrong PIN and lockout each say what happened', async () => {
  const user = userEvent.setup()
  renderWithRepo(app, await signedOutDemo())
  await user.type(await screen.findByLabelText('كود الاستراحة'), 'WRONG1')
  await user.click(screen.getByRole('button', { name: 'التالي' }))
  expect(await screen.findByText('الكود غلط، اطلبه من القروب')).toBeInTheDocument()

  await user.clear(screen.getByLabelText('كود الاستراحة'))
  await user.type(screen.getByLabelText('كود الاستراحة'), 'DEMO23')
  await user.click(screen.getByRole('button', { name: 'التالي' }))
  await user.click(await screen.findByRole('button', { name: /المهندس/ }))
  const pin = await screen.findByLabelText('الرقم السري')
  for (let i = 0; i < 5; i++) {
    await user.type(pin, '0000')
    expect(await screen.findByText('الرقم غلط 🤨')).toBeInTheDocument()
  }
  await user.type(pin, '1234')
  expect(await screen.findByText('انقفلت 15 دقيقة، روح سوّ شاهي ☕')).toBeInTheDocument()
})

it('a member without a PIN sets one twice', async () => {
  const user = userEvent.setup()
  const repo = createMemoryRepo({ seed: 'empty' })
  const { inviteCode } = await repo.setupGroup(['أ', 'ب', 'ج', 'د', 'ه'].map(name => ({ name, emoji: '🙂' })))
  renderWithRepo(app, repo, `/join/${inviteCode}`)
  await user.click(await screen.findByRole('button', { name: 'التالي' }))
  await user.click(await screen.findByRole('button', { name: /ب/ }))
  expect(await screen.findByText('اختر رقم سري من 4 أرقام')).toBeInTheDocument()
  await user.type(screen.getByLabelText('الرقم السري'), '2468')
  expect(await screen.findByText('عيده مرة ثانية للتأكيد')).toBeInTheDocument()
  await user.type(screen.getByLabelText('الرقم السري'), '2469')
  expect(await screen.findByText('ما تطابق، عيد من الأول')).toBeInTheDocument()
  await user.type(screen.getByLabelText('الرقم السري'), '2468')
  await user.type(screen.getByLabelText('الرقم السري'), '2468')
  expect(await screen.findByText('داخل التطبيق')).toBeInTheDocument()
})

it('an empty group shows setup and produces the invite link', async () => {
  const user = userEvent.setup()
  const repo = createMemoryRepo({ seed: 'empty' })
  renderWithRepo(app, repo)
  const names = await screen.findAllByLabelText(/اسم الشخص/)
  expect(names).toHaveLength(5)
  for (const [i, n] of names.entries()) await user.type(n, `صاحب${i + 1}`)
  await user.click(screen.getByRole('button', { name: 'أنشئ الاستراحة' }))
  const code = repo.state.inviteCode
  expect(await screen.findByText(code)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /واتساب/ })).toHaveAttribute('href', expect.stringContaining('wa.me'))
  expect(screen.getByTestId('invite-link').textContent).toContain(`#/join/${code}`)
})

it('in Safari (not installed) it shows how to add to the home screen, with a way to continue', async () => {
  setStandalone(false)
  const user = userEvent.setup()
  renderWithRepo(app, await signedOutDemo(), '/join/DEMO23')
  expect(await screen.findByText(/إضافة إلى الشاشة الرئيسية/)).toBeInTheDocument()
  expect(screen.getByText('DEMO23')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'كمّل من المتصفح' }))
  await waitFor(() => expect(screen.getByLabelText('كود الاستراحة')).toHaveValue('DEMO23'))
})

it('a joined member goes straight in', async () => {
  renderWithRepo(app, createMemoryRepo({ seed: 'demo' }))
  expect(await screen.findByText('داخل التطبيق')).toBeInTheDocument()
})
