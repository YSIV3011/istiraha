import { avgStars, nextUpcoming, outingParticipants, rankIdeas, toLocalInput, type Idea, type Night, type Outing } from './plans'

const NOW = new Date('2026-12-03T19:00:00Z')
const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString()

const night = (id: string, startsAt: string): Night => ({ id, startsAt, food: '', orderId: null, watchItemId: null, notes: '', createdBy: 'a', rsvps: [] })
const outing = (id: string, startsAt: string, rsvps: Outing['rsvps'] = []): Outing => ({ id, title: id, placeUrl: null, startsAt, notes: '', ideaId: null, createdBy: 'a', rsvps })
const idea = (id: string, createdAt: string, votes: string[]): Idea => ({ id, title: id, placeUrl: null, roughCostH: null, createdBy: 'a', createdAt, outingId: null, votes })

it('rankIdeas puts the most voted first, and the older idea first on a tie', () => {
  const ideas = [idea('new-tie', at(-1), ['a', 'b']), idea('top', at(-5), ['a', 'b', 'c']), idea('old-tie', at(-9), ['c', 'd']), idea('none', at(-20), [])]
  expect(rankIdeas(ideas).map(i => i.id)).toEqual(['top', 'old-tie', 'new-tie', 'none'])
})

it('nextUpcoming ignores what started more than 3 hours ago and picks the earliest of the rest', () => {
  const nights = [night('stale', at(-3.5)), night('later', at(30))]
  const outings = [outing('soon', at(-2)), outing('far', at(48))]
  expect(nextUpcoming(nights, outings, NOW)).toEqual({ kind: 'outing', item: outings[0] })
  expect(nextUpcoming([nights[0]], [], NOW)).toBeNull()
  expect(nextUpcoming(nights, [], NOW)).toEqual({ kind: 'night', item: nights[1] })
})

it('outingParticipants gives the "in" members of an outing that started in the last 12 hours, in member order', () => {
  const order = ['a', 'b', 'c', 'd', 'e']
  const rsvps = [{ memberId: 'd', answer: 'in' as const }, { memberId: 'b', answer: 'in' as const }, { memberId: 'c', answer: 'maybe' as const }, { memberId: 'a', answer: 'out' as const }]
  expect(outingParticipants([outing('o', at(-2), rsvps)], NOW, order)).toEqual(['b', 'd'])
  expect(outingParticipants([outing('old', at(-13), rsvps)], NOW, order)).toBeNull()
  expect(outingParticipants([outing('future', at(2), rsvps)], NOW, order)).toBeNull()
  expect(outingParticipants([outing('nobody', at(-1), [{ memberId: 'a', answer: 'out' }])], NOW, order)).toBeNull()
})

it('avgStars is the mean rating rounded to one decimal, or null with no ratings', () => {
  expect(avgStars([])).toBeNull()
  expect(avgStars([{ memberId: 'a', stars: 5, review: '' }, { memberId: 'b', stars: 4, review: '' }, { memberId: 'c', stars: 4, review: '' }])).toBe(4.3)
})

it('toLocalInput writes a Riyadh time the date picker understands', () => {
  expect(toLocalInput('2026-12-03T19:00:00Z')).toBe('2026-12-03T22:00')
})
