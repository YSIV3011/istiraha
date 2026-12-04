// Shared by the tick Edge Function (Deno) and tested by Vitest (Node): plain TypeScript, no runtime imports.
// Riyadh is UTC+3 all year (no daylight saving).

const RIYADH_MS = 3 * 3600_000
const HOUR = 3600_000

/** 'eve_skip' marks an eve reminder that came too late to send: the flag is set, nothing is pushed. */
export type Slot = 'eve' | '2h' | 'eve_skip'
export type ReminderEvent = { kind: 'night' | 'outing'; id: string; startsAt: string; remindedEve: boolean; remindedTwoH: boolean; createdAt: string }
export type DueReminder = { kind: 'night' | 'outing'; id: string; slot: Slot }

/** 20:00 Riyadh on the day before the event, as epoch ms. */
export function eveTime(startsAt: string): number {
  const r = new Date(new Date(startsAt).getTime() + RIYADH_MS)
  return Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate() - 1, 20) - RIYADH_MS
}

export function dueReminders(events: ReminderEvent[], now: Date): DueReminder[] {
  const t = now.getTime()
  const out: DueReminder[] = []
  for (const e of events) {
    const start = new Date(e.startsAt).getTime()
    if (!(start > t)) continue
    const inTwoH = t >= start - 2 * HOUR
    if (!e.remindedEve) {
      const eve = eveTime(e.startsAt)
      if (t >= eve) {
        const late = new Date(e.createdAt).getTime() > eve || inTwoH
        out.push({ kind: e.kind, id: e.id, slot: late ? 'eve_skip' : 'eve' })
      }
    }
    if (!e.remindedTwoH && inTwoH) out.push({ kind: e.kind, id: e.id, slot: '2h' })
  }
  return out
}

export type NudgeVote = { id: string; createdAt: string; closesAt: string; nudged: boolean; status: 'open' | 'approved' | 'rejected' | 'expired' }

/** Open votes at least 24h old, still before their close time, not yet nudged. */
export function dueVoteNudges(votes: NudgeVote[], now: Date): string[] {
  const t = now.getTime()
  return votes
    .filter(v => v.status === 'open' && !v.nudged && t - new Date(v.createdAt).getTime() >= 24 * HOUR && t < new Date(v.closesAt).getTime())
    .map(v => v.id)
}

/** Riyadh day 1, from 00:05, and not pushed yet. */
export function isReportDue(now: Date, alreadyPushed: boolean): boolean {
  if (alreadyPushed) return false
  const r = new Date(now.getTime() + RIYADH_MS)
  return r.getUTCDate() === 1 && r.getUTCHours() * 60 + r.getUTCMinutes() >= 5
}

/** The month the report on Riyadh day 1 covers: 'YYYY-MM' of the month that just ended. */
export function reportMonthFor(now: Date): string {
  const r = new Date(now.getTime() + RIYADH_MS)
  const d = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() - 1, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
