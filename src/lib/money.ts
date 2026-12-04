/** Money is always integer halalas (1 SAR = 100). */

const DIGITS: Record<string, string> = {}
for (let i = 0; i < 10; i++) {
  DIGITS[String.fromCharCode(0x0660 + i)] = String(i) // Arabic-Indic ٠-٩
  DIGITS[String.fromCharCode(0x06f0 + i)] = String(i) // Extended (Persian) ۰-۹
}

/** ١٢٣ / ۱۲۳ → 123 */
export function toWesternDigits(input: string): string {
  return input.replace(/[٠-٩۰-۹]/g, c => DIGITS[c])
}

function normalize(input: string): string {
  return toWesternDigits(input.trim())
    .replace(/٫/g, '.') // Arabic decimal separator ٫
    .replace(/٬/g, ',') // Arabic thousands separator ٬
}

/** Parse what a person typed into halalas. Returns null for anything unclear, zero or negative. */
export function parseSAR(input: string): number | null {
  let s = normalize(input)
  if (!s || !/^[\d.,]+$/.test(s)) return null

  const commas = (s.match(/,/g) ?? []).length
  if (!s.includes('.') && commas === 1 && /,\d{1,2}$/.test(s)) {
    s = s.replace(',', '.') // "12,5" → decimal comma
  } else if (commas > 0) {
    if (!/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return null
    s = s.replace(/,/g, '')
  }

  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s)
  if (!m) return null
  const h = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(h) && h > 0 ? h : null
}

/** For optional amounts (fees, discount): empty is zero, anything unreadable is null. */
export const parseOptionalSAR = (input: string): number | null => (input.trim() === '' ? 0 : parseSAR(input))

/** "1,234.50 ر.س". With sign, positive values get "+" and negative "-". */
export function formatSAR(h: number, opts: { sign?: boolean } = {}): string {
  const abs = Math.abs(Math.round(h))
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const frac = String(abs % 100).padStart(2, '0')
  const sign = opts.sign ? (h > 0 ? '+' : h < 0 ? '-' : '') : ''
  return `${sign}${int}.${frac} ر.س`
}
