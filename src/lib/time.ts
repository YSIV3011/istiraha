/** Riyadh is UTC+3 all year (no daylight saving). */
const RIYADH_MS = 3 * 60 * 60 * 1000
const DAY_START_MS = 6 * 60 * 60 * 1000 // attendance day starts at 06:00

const iso = (d: Date) => d.toISOString().slice(0, 10)

/** The attendance "day" in Riyadh: a night that runs past midnight belongs to the evening it started. */
export function riyadhDay(now: Date): string {
  return iso(new Date(now.getTime() + RIYADH_MS - DAY_START_MS))
}

/** Calendar date in Riyadh, YYYY-MM-DD. */
export function riyadhDate(d: Date): string {
  return iso(new Date(d.getTime() + RIYADH_MS))
}

export function riyadhMonthKey(d: Date): string {
  return riyadhDate(d).slice(0, 7)
}

const LOCALE = 'ar-SA-u-nu-latn-ca-gregory'
const FORMATS: Record<'date' | 'time' | 'datetime', Intl.DateTimeFormatOptions> = {
  date: { day: 'numeric', month: 'long' },
  time: { hour: 'numeric', minute: '2-digit', hour12: true },
  datetime: { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true },
}

export function formatRiyadh(d: Date, kind: 'date' | 'time' | 'datetime'): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone: 'Asia/Riyadh', ...FORMATS[kind] }).format(d)
}
