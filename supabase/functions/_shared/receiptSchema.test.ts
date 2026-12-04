import { normalizeAiReceipt } from './receiptSchema'

it('converts SAR prices given as numbers or strings to halalas, qty defaults to 1', () => {
  expect(normalizeAiReceipt({ store: 'البيك', date: '2026-12-03', total: '25.00', items: [{ name: 'مسحب', price: 12.5 }, { name: 'بيبسي', qty: 2, price: '6.25' }] }))
    .toEqual({ store: 'البيك', date: '2026-12-03', totalH: 2500, items: [{ name: 'مسحب', qty: 1, priceH: 1250 }, { name: 'بيبسي', qty: 2, priceH: 625 }], mismatch: false })
  expect(normalizeAiReceipt({ items: [{ name: 'x', price: '12.50' }] })!.items[0].priceH).toBe(1250)
})

it('drops nameless and zero-price items', () => {
  const r = normalizeAiReceipt({ store: null, date: null, total: 10, items: [{ name: '', price: 3 }, { name: 'ضريبة', price: 0 }, { name: 'شاهي', price: 10 }, { price: 4 }] })
  expect(r!.items).toEqual([{ name: 'شاهي', qty: 1, priceH: 1000 }])
})

it('flags a mismatch over 1 SAR between items and the receipt total', () => {
  expect(normalizeAiReceipt({ total: 30, items: [{ name: 'a', price: 28.5 }] })!.mismatch).toBe(true)
  expect(normalizeAiReceipt({ total: 30, items: [{ name: 'a', price: 29.25 }] })!.mismatch).toBe(false)
  expect(normalizeAiReceipt({ total: null, items: [{ name: 'a', price: 5 }] })!.mismatch).toBe(false)
})

it('reads "SAR 1,150.50" and rounds a silly quantity', () => {
  const r = normalizeAiReceipt({ total: 'SAR 1,150.50', items: [{ name: 'a', qty: 2.4, price: '575.25 ر.س' }] })
  expect(r).toMatchObject({ totalH: 115050, items: [{ name: 'a', qty: 2, priceH: 57525 }], mismatch: false })
  expect(normalizeAiReceipt({ items: [{ name: 'a', qty: 0, price: 1 }] })!.items[0].qty).toBe(1)
})

it.each([null, 'nope', 42, {}, { items: 'x' }, []])('garbage %j gives null', raw => expect(normalizeAiReceipt(raw)).toBeNull())
