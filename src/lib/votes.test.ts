import { NO_NEEDED, tally, voteStatus, YES_NEEDED } from './votes'

const closesAt = new Date('2026-12-10T19:00:00Z')
const before = new Date('2026-12-05T19:00:00Z')
const after = new Date('2026-12-11T19:00:00Z')
const b = (choices: boolean[]) => choices.map((choice, i) => ({ memberId: `m${i}`, choice }))

it('needs 3 of 5 either way', () => {
  expect(YES_NEEDED).toBe(3)
  expect(NO_NEEDED).toBe(3)
})

it('3 yes approves, and it stays approved after closesAt', () => {
  expect(voteStatus(b([true, true, true]), closesAt, before)).toBe('approved')
  expect(voteStatus(b([true, true, true, false]), closesAt, after)).toBe('approved')
})

it('3 no rejects, and it stays rejected after closesAt', () => {
  expect(voteStatus(b([false, false, false, true]), closesAt, before)).toBe('rejected')
  expect(voteStatus(b([false, false, false]), closesAt, after)).toBe('rejected')
})

it('2 yes and 2 no is open until closesAt, then expired', () => {
  expect(voteStatus(b([true, true, false, false]), closesAt, before)).toBe('open')
  expect(voteStatus(b([true, true, false, false]), closesAt, closesAt)).toBe('expired')
})

it('tally counts yes and no', () => {
  expect(tally(b([true, false, true]))).toEqual({ yes: 2, no: 1 })
  expect(tally([])).toEqual({ yes: 0, no: 0 })
})
