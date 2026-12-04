import { encodeZatcaTlv, parseZatcaQr } from './zatca'

const enc = (total = '115.00') =>
  encodeZatcaTlv([[1, 'مطعم البيك'], [2, '310122393500003'], [3, '2026-12-03T20:15:00Z'], [4, total], [5, '15.00']])

it('parses Arabic seller and totals', () =>
  expect(parseZatcaQr(enc())).toEqual({ seller: 'مطعم البيك', vatNumber: '310122393500003', timestamp: '2026-12-03T20:15:00Z', totalH: 11500, vatH: 1500 }))

it('total without decimals', () => expect(parseZatcaQr(enc('115'))!.totalH).toBe(11500))

it('phase-2 long fields do not break it', () => {
  const long = 'x'.repeat(200)
  const s = encodeZatcaTlv([[1, 'مطعم البيك'], [2, '310122393500003'], [3, '2026-12-03T20:15:00Z'], [4, '115.00'], [5, '15.00'],
    [6, long], [7, long], [8, long], [9, long]])
  expect(parseZatcaQr(s)).toMatchObject({ seller: 'مطعم البيك', totalH: 11500, vatH: 1500 })
})

it('a value over 127 bytes uses a long-form length', () => {
  const bytes = Uint8Array.from(atob(encodeZatcaTlv([[6, 'y'.repeat(200)]])), c => c.charCodeAt(0))
  expect([...bytes.slice(0, 3)]).toEqual([6, 0x81, 200])
})

it('a total with a thousands separator or one decimal still reads right', () => {
  expect(parseZatcaQr(enc('1,150.5'))!.totalH).toBe(115050)
})

it.each(['https://menu.example.com', '%%%notbase64', encodeZatcaTlv([[1, 'x'], [2, '1'], [3, 't'], [5, '1']]), enc('abc'), enc('0'), ''])(
  'rejects %s', s => expect(parseZatcaQr(s)).toBeNull())

it('receipt times without a zone are Riyadh time', async () => {
  const { zatcaDate } = await import('./zatca')
  expect(zatcaDate('2026-12-03 23:15:00')).toBe('2026-12-03T20:15:00.000Z')
  expect(zatcaDate('2026-12-03T20:15:00Z')).toBe('2026-12-03T20:15:00.000Z')
  expect(zatcaDate('امس')).toBeNull()
})
