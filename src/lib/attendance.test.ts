import { defaultParticipants, type Attendance, type AttendanceStatus } from './attendance'

const order = ['a', 'b', 'c', 'd', 'e']
const att = (memberId: string, status: AttendanceStatus): Attendance => ({ memberId, day: '2026-12-03', status, eta: null })

describe('defaultParticipants', () => {
  it('is everyone when nobody has said anything yet', () => {
    expect(defaultParticipants([], order)).toEqual(order)
  })

  it('is whoever is here or coming', () => {
    expect(defaultParticipants([att('a', 'here'), att('b', 'coming'), att('c', 'not')], order)).toEqual(['a', 'b'])
  })

  it('keeps member order, not the order statuses were set', () => {
    expect(defaultParticipants([att('d', 'coming'), att('b', 'here')], order)).toEqual(['b', 'd'])
  })

  it('falls back to everyone when all said not coming', () => {
    expect(defaultParticipants(order.map(id => att(id, 'not')), order)).toEqual(order)
  })
})
