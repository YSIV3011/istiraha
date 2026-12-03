/** An apartment purchase at or above this needs a 3-of-5 vote (500 SAR). */
export const VOTE_THRESHOLD_H = 50000

/** Logged for the apartment, 500+ and no vote: still counted, but flagged "بدون تصويت". */
export function needsVoteBadge(e: { forApartment: boolean; totalH: number; voteId: string | null }): boolean {
  return e.forApartment && e.totalH >= VOTE_THRESHOLD_H && !e.voteId
}

/** Deleted things can be restored for this long. */
export const RESTORE_DAYS = 30
