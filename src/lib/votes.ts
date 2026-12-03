export const YES_NEEDED = 3
export const NO_NEEDED = 3
/** An undecided vote closes this many days after it was asked. */
export const VOTE_DAYS = 7

export type Ballot = { memberId: string; choice: boolean }
export type Vote = {
  id: string; title: string; estH: number; reason: string; link: string | null; requestedBy: string
  createdAt: string; closesAt: string; expenseId: string | null; ballots: Ballot[]
}
export type VoteStatus = 'open' | 'approved' | 'rejected' | 'expired'

export function tally(ballots: Ballot[]): { yes: number; no: number } {
  const yes = ballots.filter(b => b.choice).length
  return { yes, no: ballots.length - yes }
}

/** 3 yes approves and 3 no rejects; both stay decided. Otherwise it is open until closesAt, then expired (counts as rejected). */
export function voteStatus(ballots: Ballot[], closesAt: Date, now: Date): VoteStatus {
  const { yes, no } = tally(ballots)
  if (yes >= YES_NEEDED) return 'approved'
  if (no >= NO_NEEDED) return 'rejected'
  return now.getTime() >= closesAt.getTime() ? 'expired' : 'open'
}

export const statusOf = (v: Vote, now: Date) => voteStatus(v.ballots, new Date(v.closesAt), now)
