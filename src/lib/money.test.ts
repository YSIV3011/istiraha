import { formatSAR, parseSAR } from './money'

it.each([
  ['12', 1200], ['12.5', 1250], ['12.50', 1250], ['١٢٫٥', 1250], ['۱۲', 1200], ['1,234.5', 123450],
  ['١٬٢٣٤٫٥٠', 123450], [' 7 ', 700], ['12,5', 1250], ['0.05', 5], ['1,234', 123400],
])('parseSAR(%s) = %s halalas', (s, h) => expect(parseSAR(s)).toBe(h))

it.each(['12.345', '', 'abc', '-5', '0', '0.00', '1.2.3', '12,345,6'])('parseSAR(%s) is null', s => expect(parseSAR(s)).toBeNull())

it('formats halalas as SAR with Western digits', () => {
  expect(formatSAR(123450)).toBe('1,234.50 ر.س')
  expect(formatSAR(5)).toBe('0.05 ر.س')
  expect(formatSAR(0)).toBe('0.00 ر.س')
  expect(formatSAR(-500)).toBe('5.00 ر.س')
  expect(formatSAR(-500, { sign: true })).toBe('-5.00 ر.س')
  expect(formatSAR(500, { sign: true })).toBe('+5.00 ر.س')
})
