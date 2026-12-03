import { needsVoteBadge, VOTE_THRESHOLD_H } from './rules'

describe('needsVoteBadge', () => {
  it('the threshold is 500 SAR', () => expect(VOTE_THRESHOLD_H).toBe(50000))
  it('49.99 under the line: no badge', () => expect(needsVoteBadge({ forApartment: true, totalH: 49999, voteId: null })).toBe(false))
  it('500 for the apartment without a vote: badge', () => expect(needsVoteBadge({ forApartment: true, totalH: 50000, voteId: null })).toBe(true))
  it('500 with a vote: no badge', () => expect(needsVoteBadge({ forApartment: true, totalH: 50000, voteId: 'v1' })).toBe(false))
  it('not for the apartment: no badge, whatever the amount', () => expect(needsVoteBadge({ forApartment: false, totalH: 900000, voteId: null })).toBe(false))
})
