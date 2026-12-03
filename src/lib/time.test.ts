import { formatRiyadh, riyadhDay, riyadhMonthKey } from './time'

it('attendance day flips at 06:00 Riyadh', () => {
  expect(riyadhDay(new Date('2026-12-03T22:59:00Z'))).toBe('2026-12-03') // 01:59 Riyadh on the 4th
  expect(riyadhDay(new Date('2026-12-04T02:59:59Z'))).toBe('2026-12-03') // 05:59:59
  expect(riyadhDay(new Date('2026-12-04T03:00:00Z'))).toBe('2026-12-04') // 06:00
  expect(riyadhDay(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31') // year boundary
})

it('month key uses Riyadh time', () => {
  expect(riyadhMonthKey(new Date('2026-11-30T21:30:00Z'))).toBe('2026-12')
  expect(riyadhMonthKey(new Date('2026-11-30T20:59:00Z'))).toBe('2026-11')
})

it('formats in Riyadh time with Western digits', () => {
  const d = new Date('2026-12-03T18:05:00Z') // 21:05 Riyadh
  expect(formatRiyadh(d, 'time')).toMatch(/9:05/)
  expect(formatRiyadh(d, 'date')).toMatch(/3/)
  expect(formatRiyadh(d, 'datetime')).not.toMatch(/[٠-٩]/)
})
