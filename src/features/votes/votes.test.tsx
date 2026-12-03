import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { needsVoteBadge } from '../../lib/rules'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

/** Cast a ballot as another member, then switch back to me. */
async function castAs(repo: MemoryRepo, memberIndex: number, voteId: string, choice: boolean) {
  const me = repo.state.meId
  repo.state.meId = ids(repo)[memberIndex]
  try {
    await repo.castBallot(voteId, choice)
  } finally {
    repo.state.meId = me
  }
}

async function approvedVote(repo: MemoryRepo) {
  const id = await repo.createVote({ title: 'مكيف جديد', estH: 120000, reason: 'الحر', link: null })
  await castAs(repo, 1, id, true)
  await castAs(repo, 2, id, true)
  return id
}

const apartmentDraft = (repo: MemoryRepo, voteId: string | null): ExpenseDraft => {
  const order = ids(repo)
  return {
    title: 'مكيف', totalH: 125000, category: 'other', payerId: order[0], spentAt: NOW.toISOString(), splitMethod: 'equal',
    forApartment: true, voteId, receiptPath: null, note: '', source: 'manual', items: [],
    shares: Object.fromEntries(order.map(id => [id, 25000])),
  }
}

it('asking for a vote puts my yes on it and tells everyone', async () => {
  const repo = demo()
  renderWithRepo(<Shell />, repo, '/votes')
  fireEvent.click(await screen.findByRole('button', { name: 'اطلب تصويت' }))
  const sheet = await screen.findByRole('dialog', { name: 'اطلب تصويت' })
  fireEvent.change(within(sheet).getByLabelText('وش تبي تشتري؟'), { target: { value: 'بلايستيشن' } })
  fireEvent.change(within(sheet).getByLabelText('كم تقريباً؟'), { target: { value: '٢٠٠٠' } })
  fireEvent.change(within(sheet).getByLabelText('ليش؟'), { target: { value: 'الطلعات صارت مملة' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'أرسل للشباب' }))

  await waitFor(() => expect(repo.state.votes).toHaveLength(1))
  const v = repo.state.votes[0]
  expect(v).toMatchObject({ title: 'بلايستيشن', estH: 200000, reason: 'الطلعات صارت مملة', requestedBy: repo.state.meId, expenseId: null })
  expect(v.ballots).toEqual([{ memberId: repo.state.meId, choice: true }])
  expect(Date.parse(v.closesAt) - NOW.getTime()).toBe(7 * 86_400_000)
  expect(repo.notified).toContainEqual({ kind: 'vote', id: v.id })
  const card = await screen.findByRole('article', { name: 'بلايستيشن' })
  expect(within(card).getByText('1 موافق')).toBeInTheDocument()
})

it('changing my ballot from yes to no counts once', async () => {
  const repo = demo()
  const id = await repo.createVote({ title: 'شاشة', estH: 80000, reason: '', link: null })
  renderWithRepo(<Shell />, repo, '/votes')
  const card = await screen.findByRole('article', { name: 'شاشة' })
  await waitFor(() => expect(within(card).getByRole('button', { name: 'موافق' })).toHaveAttribute('aria-pressed', 'true'))
  fireEvent.click(within(card).getByRole('button', { name: 'لا' }))
  await waitFor(() => expect(within(card).getByText('1 رافض')).toBeInTheDocument())
  expect(within(card).getByText('0 موافق')).toBeInTheDocument()
  expect(repo.state.votes.find(v => v.id === id)!.ballots).toEqual([{ memberId: repo.state.meId, choice: false }])
})

it('three yes approve it, and a decided vote takes no more ballots', async () => {
  const repo = demo()
  const id = await approvedVote(repo)
  renderWithRepo(<Shell />, repo, '/votes')
  const card = await screen.findByRole('article', { name: 'مكيف جديد' })
  expect(within(card).getByText('انقبل')).toBeInTheDocument()
  expect(within(card).queryByRole('button', { name: 'لا' })).not.toBeInTheDocument()
  await expect(castAs(repo, 3, id, false)).rejects.toThrow('closed')
})

it('three no reject it', async () => {
  const repo = demo()
  const id = await repo.createVote({ title: 'جاكوزي', estH: 900000, reason: '', link: null })
  for (const i of [1, 2, 3]) await castAs(repo, i, id, false)
  renderWithRepo(<Shell />, repo, '/votes')
  const card = await screen.findByRole('article', { name: 'جاكوزي' })
  expect(within(card).getByText('انرفض')).toBeInTheDocument()
})

it('logging from an approved vote saves the voteId, shows no badge, and links the vote', async () => {
  const repo = demo()
  const id = await approvedVote(repo)
  renderWithRepo(<Shell />, repo, '/votes')
  const card = await screen.findByRole('article', { name: 'مكيف جديد' })
  fireEvent.click(within(card).getByRole('button', { name: 'سجّل الشراء' }))
  const form = await screen.findByRole('dialog', { name: 'مصروف جديد' })
  expect(within(form).getByLabelText('المبلغ')).toHaveValue('1200')
  expect(within(form).getByRole('switch')).toBeChecked()
  expect(within(form).queryByRole('note')).not.toBeInTheDocument()
  fireEvent.change(within(form).getByLabelText('المبلغ'), { target: { value: '1250' } })
  fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))

  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  const e = repo.state.expenses[0]
  expect(e).toMatchObject({ voteId: id, forApartment: true, totalH: 125000, title: 'مكيف جديد' })
  expect(needsVoteBadge(e)).toBe(false)
  expect(repo.state.votes.find(v => v.id === id)!.expenseId).toBe(e.id)
  await waitFor(() => expect(within(card).getByRole('link', { name: 'انسجل ✓ شوف المصروف' })).toBeInTheDocument())
})

it('the expense form offers only approved votes that are not linked yet', async () => {
  const repo = demo()
  const free = await approvedVote(repo)
  const used = await approvedVote(repo)
  repo.state.votes.find(v => v.id === used)!.title = 'مكيف ثاني'
  await repo.saveExpense(apartmentDraft(repo, used))
  await repo.createVote({ title: 'لسه مفتوح', estH: 60000, reason: '', link: null })
  renderWithRepo(<Shell />, repo, '/')
  fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
  const form = await screen.findByRole('dialog', { name: 'مصروف جديد' })
  fireEvent.click(within(form).getByRole('switch'))
  const picker = within(form).getByLabelText('مربوط بتصويت')
  const options = within(picker).getAllByRole('option').map(o => o.textContent)
  expect(options).toHaveLength(2)
  expect(options[1]).toContain('مكيف جديد')
  fireEvent.change(picker, { target: { value: free } })
  fireEvent.change(within(form).getByLabelText('المبلغ'), { target: { value: '1300' } })
  expect(within(form).queryByRole('note')).not.toBeInTheDocument()
})

it('a vote can be linked to one expense only', async () => {
  const repo = demo()
  const id = await approvedVote(repo)
  await repo.saveExpense(apartmentDraft(repo, id))
  await expect(repo.saveExpense(apartmentDraft(repo, id))).rejects.toThrow('vote_used')
  const open = await repo.createVote({ title: 'مفتوح', estH: 60000, reason: '', link: null })
  await expect(repo.saveExpense(apartmentDraft(repo, open))).rejects.toThrow('bad_vote')
})

it('the expense detail shows the difference from the estimate', async () => {
  const repo = demo()
  const id = await approvedVote(repo)
  const eid = await repo.saveExpense(apartmentDraft(repo, id))
  renderWithRepo(<Shell />, repo, `/expenses/${eid}`)
  const diff = await screen.findByText(/الفرق عن التقدير/)
  expect(diff).toHaveTextContent('+50.00')
})

it('the dashboard lists open votes I have not voted on', async () => {
  const repo = demo()
  const mine = await repo.createVote({ title: 'طلبي أنا', estH: 60000, reason: '', link: null })
  repo.state.meId = ids(repo)[1]
  await repo.createVote({ title: 'طلب الدكتور', estH: 70000, reason: '', link: null })
  repo.state.meId = ids(repo)[0]
  renderWithRepo(<Shell />, repo, '/')
  const slot = await screen.findByRole('region', { name: 'تصويت ينتظرك' })
  expect(within(slot).getByText('طلب الدكتور')).toBeInTheDocument()
  expect(within(slot).queryByText('طلبي أنا')).not.toBeInTheDocument()
  await act(async () => { await repo.castBallot(repo.state.votes.find(v => v.id !== mine)!.id, true) })
  await waitFor(() => expect(screen.queryByRole('region', { name: 'تصويت ينتظرك' })).not.toBeInTheDocument())
})

it('only web links become clickable; a bare domain gets https', async () => {
  const repo = demo()
  await repo.createVote({ title: 'رابط خبيث', estH: 60000, reason: '', link: 'javascript:alert(1)' })
  renderWithRepo(<Shell />, repo, '/votes')
  const bad = await screen.findByRole('article', { name: 'رابط خبيث' })
  expect(within(bad).queryByRole('link')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'اطلب تصويت' }))
  const sheet = await screen.findByRole('dialog', { name: 'اطلب تصويت' })
  fireEvent.change(within(sheet).getByLabelText('وش تبي تشتري؟'), { target: { value: 'كنب' } })
  fireEvent.change(within(sheet).getByLabelText('كم تقريباً؟'), { target: { value: '900' } })
  fireEvent.change(within(sheet).getByLabelText('رابط (اختياري)'), { target: { value: 'example.com/sofa' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'أرسل للشباب' }))
  const good = await screen.findByRole('article', { name: 'كنب' })
  expect(within(good).getByRole('link', { name: 'افتح الرابط' })).toHaveAttribute('href', 'https://example.com/sofa')
})
