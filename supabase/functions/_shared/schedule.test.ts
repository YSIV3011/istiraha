// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { dueReminders, dueVoteNudges, isReportDue } from './schedule'

// Riyadh is UTC+3 all year. Event: 2026-12-10 21:00 Riyadh = 18:00Z. Eve time: 2026-12-09 20:00 Riyadh = 17:00Z.
const START = '2026-12-10T18:00:00Z'
const ev = (o: Partial<Parameters<typeof dueReminders>[0][number]> = {}) => ({
  kind: 'night' as const, id: 'n1', startsAt: START, remindedEve: false, remindedTwoH: false, createdAt: '2026-12-01T10:00:00Z', ...o,
})

describe('dueReminders', () => {
  it('nothing at 19:59 the evening before; eve at 20:00', () => {
    expect(dueReminders([ev()], new Date('2026-12-09T16:59:00Z'))).toEqual([])
    expect(dueReminders([ev()], new Date('2026-12-09T17:00:00Z'))).toEqual([{ kind: 'night', id: 'n1', slot: 'eve' }])
  })
  it('already reminded means nothing is due', () => {
    expect(dueReminders([ev({ remindedEve: true })], new Date('2026-12-09T17:30:00Z'))).toEqual([])
    expect(dueReminders([ev({ remindedEve: true, remindedTwoH: true })], new Date('2026-12-10T16:30:00Z'))).toEqual([])
  })
  it('an event created after the eve time gets no eve reminder, only a skip', () => {
    const late = ev({ createdAt: '2026-12-09T18:00:00Z' }) // 21:00 Riyadh the evening before
    expect(dueReminders([late], new Date('2026-12-09T18:30:00Z'))).toEqual([{ kind: 'night', id: 'n1', slot: 'eve_skip' }])
  })
  it('2h before the start the 2h reminder is due; after the start nothing', () => {
    expect(dueReminders([ev({ remindedEve: true })], new Date('2026-12-10T16:00:00Z'))).toEqual([{ kind: 'night', id: 'n1', slot: '2h' }])
    expect(dueReminders([ev({ remindedEve: true })], new Date('2026-12-10T15:59:00Z'))).toEqual([])
    expect(dueReminders([ev()], new Date('2026-12-10T18:01:00Z'))).toEqual([])
  })
  it('a missed eve inside the 2h window is skipped, the 2h one sent', () => {
    expect(dueReminders([ev({ kind: 'outing', id: 'o1' })], new Date('2026-12-10T16:30:00Z'))).toEqual([
      { kind: 'outing', id: 'o1', slot: 'eve_skip' },
      { kind: 'outing', id: 'o1', slot: '2h' },
    ])
  })
})

describe('dueVoteNudges', () => {
  const v = { id: 'v1', createdAt: '2026-12-03T10:00:00Z', closesAt: '2026-12-06T10:00:00Z', nudged: false, status: 'open' as const }
  it('due at 24h, not at 23h', () => {
    expect(dueVoteNudges([v], new Date('2026-12-04T09:00:00Z'))).toEqual([])
    expect(dueVoteNudges([v], new Date('2026-12-04T10:00:00Z'))).toEqual(['v1'])
  })
  it('not when nudged, closed, or past its close time', () => {
    const now = new Date('2026-12-04T12:00:00Z')
    expect(dueVoteNudges([{ ...v, nudged: true }, { ...v, id: 'v2', status: 'approved' }], now)).toEqual([])
    expect(dueVoteNudges([v], new Date('2026-12-06T10:00:00Z'))).toEqual([])
  })
})

describe('isReportDue', () => {
  it('Riyadh day 1 from 00:05, once', () => {
    expect(isReportDue(new Date('2026-12-31T21:04:00Z'), false)).toBe(false) // 00:04 Jan 1 Riyadh
    expect(isReportDue(new Date('2026-12-31T21:05:00Z'), false)).toBe(true)
    expect(isReportDue(new Date('2026-12-31T21:05:00Z'), true)).toBe(false)
    expect(isReportDue(new Date('2027-01-02T10:00:00Z'), false)).toBe(false)
  })
})

it('reportMonthFor gives the month that just ended in Riyadh', async () => {
  const { reportMonthFor } = await import('./schedule')
  expect(reportMonthFor(new Date('2026-12-31T21:05:00Z'))).toBe('2026-12')
  expect(reportMonthFor(new Date('2026-12-01T00:00:00Z'))).toBe('2026-11')
})
