import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Shell } from '../../App'
import { createMemoryRepo, type MemoryRepo } from '../../data/memoryRepo'
import { encodeZatcaTlv } from '../../lib/zatca'
import { renderWithRepo } from '../../test/render'

// jsdom has no canvas: the photo goes through as-is and no QR is found.
vi.mock('../../lib/image', () => ({ compressImage: async (f: Blob) => f, toCanvas: async () => { throw new Error('no canvas') } }))
const qr = vi.hoisted(() => ({ text: null as string | null }))
vi.mock('./decodeQr', () => ({ decodeQr: async () => qr.text }))
beforeEach(() => { qr.text = null })

const ids = (repo: MemoryRepo) => repo.state.members.map(m => m.id)

async function attachPhoto() {
  fireEvent.click(await screen.findByRole('button', { name: 'مصروف جديد' }))
  const sheet = await screen.findByRole('dialog', { name: 'مصروف جديد' })
  const input = sheet.querySelector('input[type=file]') as HTMLInputElement
  fireEvent.change(input, { target: { files: [new File(['x'], 'r.jpg', { type: 'image/jpeg' })] } })
  return sheet
}

it('when the AI quota is used up it says so and the form stays usable', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  repo.state.aiResult = 'quota'
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  expect(await screen.findByText('الذكاء الاصطناعي تعب اليوم 😴 دخّلها يدوي')).toBeInTheDocument()
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '40' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(repo.state.expenses[0]).toMatchObject({ totalH: 4000, source: 'manual' })
  expect(repo.state.expenses[0].receiptPath).toBeTruthy()
})

it('a shared item assigned to two people splits its cost between them', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  const [me, doctor] = ids(repo)
  repo.state.aiResult = { store: 'بيتزا هت', date: '2026-12-03', totalH: 6000, items: [{ name: 'بيتزا كبيرة', qty: 1, priceH: 6000 }], mismatch: false }
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  const editor = await within(sheet).findByRole('region', { name: 'راجع الأصناف' })
  expect(within(editor).getByLabelText('وش اشتريت؟')).toHaveValue('بيتزا هت')
  const who = within(editor).getByRole('group', { name: 'مين يشترك في بيتزا كبيرة' })
  for (const name of ['الكابتن', 'الدكتور']) fireEvent.click(within(who).getByRole('button', { name }))
  expect(within(editor).getByRole('list', { name: 'على كل واحد' })).toHaveTextContent('30.00')
  fireEvent.click(within(editor).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(repo.state.expenses[0]).toMatchObject({
    title: 'بيتزا هت', totalH: 6000, splitMethod: 'items', source: 'ai', shares: { [me]: 3000, [doctor]: 3000 },
    items: [{ name: 'بيتزا كبيرة', qty: 1, priceH: 6000, memberIds: [me, doctor] }],
  })
})

it('rows can be added, edited and removed, and the per-person totals follow', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  const [me] = ids(repo)
  repo.state.aiResult = { store: null, date: null, totalH: 1000, items: [{ name: 'شاهي', qty: 1, priceH: 500 }, { name: 'ضريبة', qty: 1, priceH: 500 }], mismatch: false }
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  const editor = await within(sheet).findByRole('region', { name: 'راجع الأصناف' })
  fireEvent.click(within(editor).getByRole('button', { name: 'شيل ضريبة' }))
  fireEvent.click(within(editor).getByRole('button', { name: 'أضف صنف' }))
  fireEvent.change(within(editor).getByLabelText('اسم الصنف 2'), { target: { value: 'كيك' } })
  fireEvent.change(within(editor).getByLabelText('سعر كيك'), { target: { value: '١٥' } })
  fireEvent.click(within(within(editor).getByRole('group', { name: 'مين يشترك في شاهي' })).getByRole('button', { name: 'الكل' }))
  fireEvent.click(within(within(editor).getByRole('group', { name: 'مين يشترك في كيك' })).getByRole('button', { name: 'الكابتن' }))
  fireEvent.click(within(editor).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(repo.state.expenses[0].totalH).toBe(2000)
  expect(repo.state.expenses[0].shares[me]).toBe(1600)
})

it('a save that fails after the photo uploaded does not upload it again on retry (manual form)', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  repo.state.aiResult = 'quota'
  const upload = vi.spyOn(repo, 'uploadReceipt')
  vi.spyOn(repo, 'saveExpense').mockRejectedValueOnce(new Error('network'))
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  await screen.findByText('الذكاء الاصطناعي تعب اليوم 😴 دخّلها يدوي')
  fireEvent.change(within(sheet).getByLabelText('المبلغ'), { target: { value: '40' } })
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ' }))
  await screen.findByText('اللي كتبته باقي. جرّب مرة ثانية لما يرجع النت.')
  fireEvent.click(within(sheet).getByRole('button', { name: 'احفظ' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(upload).toHaveBeenCalledTimes(1)
})

it('a save that fails after the photo uploaded does not upload it again on retry (AI items)', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  repo.state.aiResult = { store: 'كودو', date: null, totalH: 2000, items: [{ name: 'وجبة', qty: 1, priceH: 2000 }], mismatch: false }
  const upload = vi.spyOn(repo, 'uploadReceipt')
  vi.spyOn(repo, 'saveExpense').mockRejectedValueOnce(new Error('network'))
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  const editor = await within(sheet).findByRole('region', { name: 'راجع الأصناف' })
  fireEvent.click(within(within(editor).getByRole('group', { name: 'مين يشترك في وجبة' })).getByRole('button', { name: 'الكل' }))
  fireEvent.click(within(editor).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(within(editor).getByRole('button', { name: 'سجّلها' })).toBeEnabled())
  fireEvent.click(within(editor).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  expect(upload).toHaveBeenCalledTimes(1)
})

it('attaching a photo reads the items by itself; each item starts with nobody until the uploader picks', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  const [me, doctor] = ids(repo)
  repo.state.aiResult = { store: 'هرفي', date: null, totalH: 4500, items: [{ name: 'برجر', qty: 1, priceH: 2500 }, { name: 'بطاطس عائلي', qty: 1, priceH: 2000 }], mismatch: false }
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  const editor = await within(sheet).findByRole('region', { name: 'راجع الأصناف' })
  expect(within(editor).getByLabelText('وش اشتريت؟')).toHaveValue('هرفي')
  const burger = within(editor).getByRole('group', { name: 'مين يشترك في برجر' })
  expect(within(burger).getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true')).toHaveLength(0)
  expect(within(editor).getByRole('button', { name: 'سجّلها' })).toBeDisabled()

  fireEvent.click(within(burger).getByRole('button', { name: 'الدكتور' }))
  const fries = within(editor).getByRole('group', { name: 'مين يشترك في بطاطس عائلي' })
  fireEvent.click(within(fries).getByRole('button', { name: 'الكل' }))
  expect(within(fries).getByRole('button', { name: 'الكل' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(within(editor).getByRole('button', { name: 'سجّلها' }))
  await waitFor(() => expect(repo.state.expenses).toHaveLength(1))
  const e = repo.state.expenses[0]
  expect(e.shares[doctor]).toBe(2500 + 400)
  expect(e.shares[me]).toBe(400)
  expect(e.items[0]).toMatchObject({ name: 'برجر', memberIds: [doctor] })
  expect(e.items[1].memberIds).toHaveLength(5)
})

it('tapping الكل again clears the item; a receipt with a tax barcode still gets its items read', async () => {
  const repo = createMemoryRepo({ seed: 'demo' })
  qr.text = encodeZatcaTlv([[1, 'مطعم البيك'], [2, '300000000000003'], [3, '2026-12-03T21:10:00'], [4, '46.00'], [5, '6.00']])
  repo.state.aiResult = { store: null, date: null, totalH: null, items: [{ name: 'مسحب', qty: 2, priceH: 2300 }], mismatch: false }
  renderWithRepo(<Shell />, repo, '/')
  const sheet = await attachPhoto()
  const editor = await within(sheet).findByRole('region', { name: 'راجع الأصناف' })
  expect(within(editor).getByLabelText('وش اشتريت؟')).toHaveValue('مطعم البيك')
  expect(editor).toHaveTextContent('46.00')
  const who = within(editor).getByRole('group', { name: 'مين يشترك في مسحب' })
  fireEvent.click(within(who).getByRole('button', { name: 'الكل' }))
  fireEvent.click(within(who).getByRole('button', { name: 'الكل' }))
  expect(within(who).getAllByRole('button').filter(b => b.getAttribute('aria-pressed') === 'true')).toHaveLength(0)
  fireEvent.click(within(editor).getByRole('button', { name: 'رجوع' }))
  expect(within(screen.getByRole('dialog', { name: 'مصروف جديد' })).getByLabelText('المبلغ')).toHaveValue('46')
})
