import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import type { ExpenseDraft } from '../../data/types'
import { riyadhDay } from '../../lib/time'
import { renderWithRepo } from '../../test/render'

const NOW = new Date('2026-12-03T19:00:00Z') // 22:00 in Riyadh

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

const demo = () => createMemoryRepo({ seed: 'demo', now: () => NOW })
const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)
const present = (repo: MemoryRepo, n: number) =>
  ids(repo).slice(0, n).forEach(memberId => repo.state.attendance.push({ memberId, day: riyadhDay(NOW), status: 'here', eta: null }))
const sum = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0)

function draft(repo: MemoryRepo, p: Partial<ExpenseDraft> = {}): ExpenseDraft {
  const [a, b] = ids(repo)
  const totalH = p.totalH ?? 3000
  return {
    title: 'فحم', totalH, category: 'supplies', payerId: a, spentAt: NOW.toISOString(), splitMethod: 'custom',
    forApartment: false, voteId: null, receiptPath: null, note: '', source: 'manual',
    shares: { [a]: totalH / 2, [b]: totalH / 2 }, items: [], ...p,
  }
}

async function openNewForm() {
  fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
  return screen.findByRole('dialog', { name: 'مصروف جديد' })
}
const fill = (scope: HTMLElement, label: string, value: string) => fireEvent.change(within(scope).getByLabelText(label), { target: { value } })

describe('adding an expense', () => {
  it('45 SAR with 3 here: shares go to those 3 and add up to 4500', async () => {
    const repo = demo()
    present(repo, 3)
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '45')
    fill(form, 'وش اشتريت؟', 'شاورما')
    await within(form).findByText('3 من 5')
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    const e = repo.state.expenses[0]
    expect(e.totalH).toBe(4500)
    expect(Object.keys(e.shares).sort()).toEqual(ids(repo).slice(0, 3).sort())
    expect(sum(e.shares)).toBe(4500)
    expect(e.payerId).toBe(repo.state.meId)
    expect(await screen.findByText('شاورما')).toBeInTheDocument()
  })

  it('tells everyone: notify("expense", id)', async () => {
    const repo = demo()
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '20')
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    await waitFor(() => expect(repo.notified).toContainEqual({ kind: 'expense', id: repo.state.expenses[0].id }))
  })

  it('reads the Arabic keypad: ٤٥٫٥ saves as 4550 halalas', async () => {
    const repo = demo()
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '٤٥٫٥')
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    expect(repo.state.expenses[0].totalH).toBe(4550)
    expect(sum(repo.state.expenses[0].shares)).toBe(4550)
  })

  it('says when the amount makes no sense, and cannot save', async () => {
    const repo = demo()
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '4..5')
    expect(await within(form).findByText('الرقم مو مفهوم')).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'احفظ' })).toBeDisabled()
  })

  it('600 for the apartment with no vote: counted now, all five, with the "بدون تصويت" badge', async () => {
    const repo = demo()
    present(repo, 2)
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '600')
    fill(form, 'وش اشتريت؟', 'شاشة')
    fireEvent.click(within(form).getByRole('switch', { name: 'للاستراحة كلها' }))
    expect(within(form).getByText(/بدون تصويت/)).toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    expect(Object.keys(repo.state.expenses[0].shares)).toHaveLength(5)
    const row = (await screen.findByText('شاشة')).closest('a')!
    expect(within(row).getByText('بدون تصويت')).toBeInTheDocument()
  })

  it('custom split shows what is left, and saves the typed amounts', async () => {
    const repo = demo()
    present(repo, 2)
    const [a, b] = ids(repo)
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'المبلغ', '50')
    await within(form).findByText('2 من 5')
    fireEvent.click(within(form).getByRole('radio', { name: 'مبالغ مختلفة' }))
    const inputs = within(form).getAllByLabelText(/^نصيب /)
    fireEvent.change(inputs[0], { target: { value: '30' } })
    expect(within(form).getByText(/باقي/)).toBeInTheDocument()
    fireEvent.change(inputs[1], { target: { value: '20' } })
    expect(await within(form).findByText('مضبوط ✓')).toBeInTheDocument()
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    expect(repo.state.expenses[0].shares).toEqual({ [a]: 3000, [b]: 2000 })
    expect(repo.state.expenses[0].splitMethod).toBe('custom')
  })
})

describe('editing and deleting', () => {
  it('editing an expense someone just deleted: friendly toast, form stays open with what was typed', async () => {
    const repo = demo()
    const id = await repo.saveExpense(draft(repo))
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'عدّل' }))
    const form = await screen.findByRole('dialog', { name: 'تعديل المصروف' })
    await repo.deleteExpense(id) // someone else, at the same moment
    fill(form, 'وش اشتريت؟', 'فحم وولاعة')
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    expect(await screen.findByText('أحد حذفها قبلك 🤷')).toBeInTheDocument()
    const still = screen.getByRole('dialog', { name: 'تعديل المصروف' })
    expect(within(still).getByLabelText('وش اشتريت؟')).toHaveValue('فحم وولاعة')
  })

  it('switching an itemized expense to an equal split drops the old item breakdown', async () => {
    const repo = demo()
    const [a, b] = ids(repo)
    const id = await repo.saveExpense(draft(repo, {
      splitMethod: 'items', source: 'ai', totalH: 3000, shares: { [a]: 2000, [b]: 1000 },
      items: [{ name: 'برجر', qty: 1, priceH: 2000, memberIds: [a] }, { name: 'بطاطس', qty: 1, priceH: 1000, memberIds: [b] }],
    }))
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'عدّل' }))
    const form = await screen.findByRole('dialog', { name: 'تعديل المصروف' })
    fireEvent.click(within(form).getByRole('radio', { name: 'بالتساوي' }))
    fireEvent.click(within(form).getByRole('button', { name: 'احفظ' }))
    await waitFor(() => expect(repo.state.expenses[0].splitMethod).toBe('equal'))
    expect(repo.state.expenses[0].items).toEqual([])
  })

  it('deletes after a confirm step, then restores from the trash', async () => {
    const repo = demo()
    const id = await repo.saveExpense(draft(repo, { title: 'فحم' }))
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'احذف' }))
    expect(repo.state.expenses[0].deletedAt).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'إيه احذفها' }))
    await waitFor(() => expect(repo.state.expenses[0].deletedAt).not.toBeNull())
    fireEvent.click(screen.getByRole('link', { name: /المزيد/ }))
    fireEvent.click(await screen.findByRole('link', { name: /المحذوفات/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'رجّعها' }))
    await waitFor(() => expect(repo.state.expenses[0].deletedAt).toBeNull())
  })

  it('shows who changed what in the history', async () => {
    const repo = demo()
    const [a, b] = ids(repo)
    const id = await repo.saveExpense(draft(repo, { totalH: 3000 }))
    await repo.saveExpense({ ...draft(repo, { totalH: 4000 }), id, shares: { [a]: 2000, [b]: 2000 } })
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    const history = await screen.findByRole('list', { name: 'سجل التعديلات' })
    expect(within(history).getByText(/عدّلها/)).toBeInTheDocument()
    expect(within(history).getByText(/سجّلها/)).toBeInTheDocument()
    expect(within(history).getByText('المبلغ')).toBeInTheDocument()
  })
})

describe('several items by hand', () => {
  it('adds items one by one, each with its owner or «الكل», and the total adds itself up', async () => {
    const repo = demo()
    present(repo, 3)
    const [me, doctor, eng] = ids(repo)
    renderWithRepo(<Shell />, repo, '/expenses')
    const form = await openNewForm()
    fill(form, 'وش اشتريت؟', 'البيك')
    fireEvent.click(within(form).getByRole('button', { name: /كذا صنف/ }))
    const sheet = await screen.findByRole('dialog', { name: 'فاتورة صنف صنف' })
    expect(within(sheet).getByLabelText('وش اشتريت؟')).toHaveValue('البيك')
    fill(sheet, 'اسم الصنف 1', 'مسحب')
    fill(sheet, 'سعر مسحب', '18')
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'مين يشترك في مسحب' })).getByRole('button', { name: 'الدكتور' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'أضف صنف' }))
    fill(sheet, 'اسم الصنف 2', 'بطاطس')
    fill(sheet, 'كمية بطاطس', '2')
    fill(sheet, 'سعر بطاطس', '4.5')
    expect(within(sheet).getByText(/مجموع الأصناف/)).toHaveTextContent('27')
    fireEvent.click(within(within(sheet).getByRole('group', { name: 'مين يشترك في بطاطس' })).getByRole('button', { name: 'الكل' }))
    fireEvent.click(within(sheet).getByRole('button', { name: 'سجّلها' }))
    await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
    const e = repo.state.expenses[0]
    expect(e).toMatchObject({ title: 'البيك', totalH: 2700, splitMethod: 'items', source: 'manual', receiptPath: null, payerId: me })
    expect(e.items).toEqual([
      { name: 'مسحب', qty: 1, priceH: 1800, memberIds: [doctor] },
      { name: 'بطاطس', qty: 2, priceH: 450, memberIds: [me, doctor, eng] },
    ])
    expect(e.shares).toEqual({ [me]: 300, [doctor]: 2100, [eng]: 300 })
  })

  it('editing an itemized expense reopens its items and keeps the same expense', async () => {
    const repo = demo()
    const [a, b] = ids(repo)
    const id = await repo.saveExpense(draft(repo, {
      title: 'هرفي', splitMethod: 'items', source: 'manual', totalH: 3500, shares: { [a]: 2250, [b]: 1250 },
      items: [{ name: 'برجر', qty: 1, priceH: 2000, memberIds: [a] }, { name: 'بطاطس', qty: 1, priceH: 1000, memberIds: [b] }],
    }))
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    fireEvent.click(await screen.findByRole('button', { name: 'عدّل' }))
    const form = await screen.findByRole('dialog', { name: 'تعديل المصروف' })
    fireEvent.click(within(form).getByRole('button', { name: 'عدّل الأصناف' }))
    const sheet = await screen.findByRole('dialog', { name: 'فاتورة صنف صنف' })
    expect(within(sheet).getByLabelText('التوصيل والخدمة')).toHaveValue('5')
    fill(sheet, 'سعر برجر', '22')
    fireEvent.click(within(sheet).getByRole('button', { name: 'سجّلها' }))
    await waitFor(() => expect(repo.state.expenses[0].totalH).toBe(3700))
    expect(repo.state.expenses).toHaveLength(1)
    expect(repo.state.expenses[0]).toMatchObject({ id, title: 'هرفي', splitMethod: 'items' })
    expect(repo.state.expenses[0].items[0]).toMatchObject({ name: 'برجر', priceH: 2200, memberIds: [a] })
  })
})

describe('only the person who added it can change it', () => {
  it('someone in the split sees no edit or delete buttons, and who to ask', async () => {
    const repo = demo()
    const [me, doctor] = ids(repo)
    repo.state.meId = doctor
    const id = await repo.saveExpense(draft(repo))
    repo.state.meId = me
    renderWithRepo(<Shell />, repo, `/expenses/${id}`)
    expect(await screen.findByText(/بس الدكتور يقدر يعدّلها أو يحذفها/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'عدّل' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'احذف' })).not.toBeInTheDocument()
  })

  it('the trash only offers to restore my own', async () => {
    const repo = demo()
    const [me, doctor] = ids(repo)
    repo.state.meId = doctor
    const theirs = await repo.saveExpense(draft(repo, { title: 'فحم الدكتور' }))
    await repo.deleteExpense(theirs)
    repo.state.meId = me
    const mine = await repo.saveExpense(draft(repo, { title: 'فحمي' }))
    await repo.deleteExpense(mine)
    renderWithRepo(<Shell />, repo, '/more/trash')
    const row = (await screen.findByText('فحم الدكتور')).closest('li')!
    expect(within(row).queryByRole('button', { name: 'رجّعها' })).not.toBeInTheDocument()
    expect(within(screen.getByText('فحمي').closest('li')!).getByRole('button', { name: 'رجّعها' })).toBeInTheDocument()
  })

  it('the memory repo refuses others: forbidden', async () => {
    const repo = demo()
    const [me, doctor] = ids(repo)
    const id = await repo.saveExpense(draft(repo))
    repo.state.meId = doctor
    await expect(repo.saveExpense({ ...draft(repo), id })).rejects.toThrow('forbidden')
    await expect(repo.deleteExpense(id)).rejects.toThrow('forbidden')
    repo.state.meId = me
    await repo.deleteExpense(id)
    repo.state.meId = doctor
    await expect(repo.restoreExpense(id)).rejects.toThrow('forbidden')
  })
})

describe('memory repo keeps the database rules', () => {
  it('rejects shares that do not add up', async () => {
    const repo = demo()
    const [a] = ids(repo)
    await expect(repo.saveExpense(draft(repo, { totalH: 3000, shares: { [a]: 2999 } }))).rejects.toThrow('shares_mismatch')
    await expect(repo.saveExpense(draft(repo, { totalH: 3000, shares: { [a]: 3000, x: 0 } }))).rejects.toThrow('shares_mismatch')
  })

  it('not_found for editing or deleting a deleted expense, and for restoring a live one', async () => {
    const repo = demo()
    const id = await repo.saveExpense(draft(repo))
    await expect(repo.restoreExpense(id)).rejects.toThrow('not_found')
    await repo.deleteExpense(id)
    await expect(repo.deleteExpense(id)).rejects.toThrow('not_found')
    await expect(repo.saveExpense({ ...draft(repo), id })).rejects.toThrow('not_found')
  })
})
