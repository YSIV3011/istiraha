import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import App, { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import { PERSIST_KEY } from '../../data/persist'
import type { Repo } from '../../data/repo'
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
const doctorPaid = (repo: MemoryRepo, title: string, totalH = 6000): ExpenseDraft => {
  const [a, b] = ids(repo)
  return {
    title, totalH, category: 'food', payerId: b, spentAt: NOW.toISOString(), splitMethod: 'equal', forApartment: false,
    voteId: null, receiptPath: null, note: '', source: 'manual', shares: { [a]: totalH / 2, [b]: totalH / 2 }, items: [],
  }
}
const fill = (scope: HTMLElement, label: string, value: string) => fireEvent.change(within(scope).getByLabelText(label), { target: { value } })

/** Every call fails like a phone with no signal; realtime is silent. */
const offline = (r: Repo): Repo => new Proxy(r, {
  get(target, key) {
    if (key === 'subscribe') return () => () => {}
    const v = (target as unknown as Record<string | symbol, unknown>)[key]
    return typeof v === 'function' ? () => Promise.reject(new Error('Failed to fetch')) : v
  },
})
const setOnline = (on: boolean) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on })
  window.dispatchEvent(new Event(on ? 'online' : 'offline'))
}

describe('dashboard', () => {
  it('shows my net balance (linking to the balances screen) and tonight\'s strip', async () => {
    const repo = demo()
    await repo.saveExpense(doctorPaid(repo, 'عشا'))
    renderWithRepo(<Shell />, repo, '/')
    await waitFor(() => {
      const card = screen.getByRole('link', { name: /رصيدك/ })
      expect(card).toHaveAttribute('href', '/balances')
      expect(within(card).getByText(/30\.00/)).toBeInTheDocument()
      expect(within(card).getByText('عليك')).toBeInTheDocument()
    })
    expect(screen.getByRole('region', { name: 'الليلة' })).toBeInTheDocument()
  })
})

describe('failures and offline', () => {
  it('a write that fails keeps the form and what was typed, with an error toast', async () => {
    const repo = demo()
    vi.spyOn(repo, 'saveExpense').mockRejectedValue(new Error('Failed to fetch'))
    renderWithRepo(<Shell />, repo, '/')
    fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
    const form = await screen.findByRole('dialog', { name: 'مصروف جديد' })
    fill(form, 'المبلغ', '45')
    fill(form, 'وش اشتريت؟', 'شاورما')
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    expect(await within(screen.getByRole('status')).findByText(/ما انحفظ/)).toBeInTheDocument()
    const still = screen.getByRole('dialog', { name: 'مصروف جديد' })
    expect(within(still).getByLabelText('المبلغ')).toHaveValue('45')
    expect(within(still).getByLabelText('وش اشتريت؟')).toHaveValue('شاورما')
  })

  it('offline with a saved cache: the last data shows, with the banner', async () => {
    localStorage.clear()
    window.location.hash = '#/expenses'
    const repo = demo()
    await repo.saveExpense(doctorPaid(repo, 'شاورما'))
    const first = render(<App repo={repo} persist />)
    expect(await screen.findByText('شاورما')).toBeInTheDocument()
    await waitFor(() => expect(localStorage.getItem(PERSIST_KEY) ?? '').toContain('شاورما'))
    first.unmount()

    setOnline(false)
    try {
      render(<App repo={offline(repo)} persist />)
      expect(await screen.findByText('شاورما')).toBeInTheDocument()
      expect(screen.getByText('مافي نت — هذي آخر بيانات')).toBeInTheDocument()
    } finally {
      setOnline(true)
      window.location.hash = ''
    }
  })

  it('no banner when online and loading works', async () => {
    renderWithRepo(<Shell />, demo(), '/')
    await screen.findByRole('region', { name: 'الليلة' })
    expect(screen.queryByText('مافي نت — هذي آخر بيانات')).not.toBeInTheDocument()
  })
})

describe('settings and activity', () => {
  it('rejects an STC number that is not 05 + 8 digits, and saves a valid one typed in Arabic digits', async () => {
    const repo = demo()
    const spy = vi.spyOn(repo, 'updateMe')
    renderWithRepo(<Shell />, repo, '/more/settings')
    const input = await screen.findByLabelText('رقم STC Bank')
    fireEvent.change(input, { target: { value: '12345' } })
    fireEvent.click(screen.getByRole('button', { name: 'احفظ الرقم' }))
    expect(await screen.findByText('الرقم لازم يبدأ بـ 05 ويكون 10 أرقام')).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '٠٥٥ ١٢٣ ٤٥٦٧' } })
    fireEvent.click(screen.getByRole('button', { name: 'احفظ الرقم' }))
    await waitFor(() => expect(spy).toHaveBeenCalledWith({ stcPhone: '0551234567' }))
  })

  it('changes my emoji', async () => {
    const repo = demo()
    renderWithRepo(<Shell />, repo, '/more/settings')
    fireEvent.click(await screen.findByRole('button', { name: 'اختر 🦁' }))
    await waitFor(() => expect(repo.state.members[0].emoji).toBe('🦁'))
  })

  it('the activity log says who did what', async () => {
    const repo = demo()
    await repo.saveExpense(doctorPaid(repo, 'فحم'))
    renderWithRepo(<Shell />, repo, '/more/activity')
    const log = await screen.findByRole('list', { name: 'سجل النشاط' })
    expect(await within(log).findByText(/أنت سجّلت مصروف «فحم»/)).toBeInTheDocument()
  })

  it('the المزيد menu links to votes, settings, activity and trash', async () => {
    renderWithRepo(<Shell />, demo(), '/more')
    for (const name of [/التصويت/, /الإعدادات/, /سجل النشاط/, /المحذوفات/]) expect(await screen.findByRole('link', { name })).toBeInTheDocument()
  })

  it('signing out clears the saved cache and returns to the join screen', async () => {
    localStorage.clear()
    const repo = demo()
    window.location.hash = '#/more/settings'
    try {
      render(<App repo={repo} persist />)
      fireEvent.click(await screen.findByRole('button', { name: 'اطلع من الحساب' }))
      fireEvent.click(await screen.findByRole('button', { name: 'إيه، اطلع' }))
      await waitFor(() => expect(repo.state.meId).toBeNull())
      expect(await screen.findByText(/ثبّتها على جوالك|كود الاستراحة/)).toBeInTheDocument()
      await waitFor(() => expect(localStorage.getItem(PERSIST_KEY) ?? '').not.toContain(ids(repo)[0]))
    } finally {
      window.location.hash = ''
    }
  })
})
