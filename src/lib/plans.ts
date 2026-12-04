/** Plans (الطلعات): night-ins, outings, outing ideas and the places wishlist. */

export type RsvpKind = 'night' | 'outing'
export type RsvpAnswer = 'in' | 'out' | 'maybe'
export type Rsvp = { memberId: string; answer: RsvpAnswer }

export type Night = {
  id: string; startsAt: string; food: string; orderId: string | null; watchItemId: string | null; notes: string; createdBy: string; rsvps: Rsvp[]
}
export type Outing = {
  id: string; title: string; placeUrl: string | null; startsAt: string; notes: string; ideaId: string | null; createdBy: string; rsvps: Rsvp[]
}
export type Idea = {
  id: string; title: string; placeUrl: string | null; roughCostH: number | null; createdBy: string; createdAt: string; outingId: string | null; votes: string[]
}
export type PlaceKind = 'restaurant' | 'cafe' | 'activity'
export type PlaceRating = { memberId: string; stars: number; review: string }
export type Place = {
  id: string; name: string; kind: PlaceKind; mapsUrl: string | null; note: string; visitedAt: string | null; createdBy: string; createdAt: string; ratings: PlaceRating[]
}

export type NightDraft = Pick<Night, 'startsAt' | 'food' | 'orderId' | 'watchItemId' | 'notes'> & { id?: string }
export type OutingDraft = Pick<Outing, 'title' | 'placeUrl' | 'startsAt' | 'notes'> & { id?: string }
export type IdeaDraft = Pick<Idea, 'title' | 'placeUrl' | 'roughCostH'>
export type PlaceDraft = Pick<Place, 'name' | 'kind' | 'mapsUrl' | 'note'> & { id?: string }

export const TITLE_MAX = 80
export const FOOD_MAX = 80
export const NOTES_MAX = 300
export const URL_MAX = 500
export const PLACE_NAME_MAX = 60
export const REVIEW_MAX = 120

export const PLACE_KINDS: PlaceKind[] = ['restaurant', 'cafe', 'activity']
export const PLACE_KIND_LABEL: Record<PlaceKind, string> = { restaurant: 'مطعم', cafe: 'كافيه', activity: 'نشاط' }
export const RSVP_LABEL: Record<RsvpAnswer, string> = { in: 'جاي', maybe: 'يمكن', out: 'مو جاي' }

const HOUR = 3_600_000
/** An event still counts as "next" until 3 hours after it starts. */
const STILL_ON_MS = 3 * HOUR
/** An outing's expenses default to its "in" members for 12 hours after it starts. */
const OUTING_WINDOW_MS = 12 * HOUR

const ms = (iso: string) => Date.parse(iso)

export type Upcoming = { kind: 'night'; item: Night } | { kind: 'outing'; item: Outing }

/** The earliest night-in or outing that has not been over for more than 3 hours. */
export function nextUpcoming(nights: Night[], outings: Outing[], now: Date): Upcoming | null {
  const from = now.getTime() - STILL_ON_MS
  const all: Upcoming[] = [...nights.map(item => ({ kind: 'night' as const, item })), ...outings.map(item => ({ kind: 'outing' as const, item }))]
  return all.filter(u => ms(u.item.startsAt) >= from).sort((a, b) => ms(a.item.startsAt) - ms(b.item.startsAt))[0] ?? null
}

/** The next one of a single kind (the الجاي tab shows one of each). */
export function nextOf<T extends { startsAt: string }>(list: T[], now: Date): T | null {
  const from = now.getTime() - STILL_ON_MS
  return list.filter(x => ms(x.startsAt) >= from).sort((a, b) => ms(a.startsAt) - ms(b.startsAt))[0] ?? null
}

/** Most votes first; on a tie, the idea added first. */
export function rankIdeas(ideas: Idea[]): Idea[] {
  return [...ideas].sort((a, b) => b.votes.length - a.votes.length || ms(a.createdAt) - ms(b.createdAt))
}

/** Who an outing expense is split between by default: the "in" members of the outing that started in the last 12 hours. */
export function outingParticipants(outings: Outing[], now: Date, memberOrder: string[]): string[] | null {
  const t = now.getTime()
  const o = outings.filter(x => ms(x.startsAt) <= t && ms(x.startsAt) >= t - OUTING_WINDOW_MS).sort((a, b) => ms(b.startsAt) - ms(a.startsAt))[0]
  if (!o) return null
  const going = new Set(o.rsvps.filter(r => r.answer === 'in').map(r => r.memberId))
  const list = memberOrder.filter(id => going.has(id))
  return list.length > 0 ? list : null
}

export function avgStars(ratings: PlaceRating[]): number | null {
  if (ratings.length === 0) return null
  return Math.round((ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) * 10) / 10
}

/** ISO instant → "YYYY-MM-DDTHH:mm" in Riyadh time, for <input type="datetime-local">. */
export function toLocalInput(iso: string): string {
  return new Date(ms(iso) + 3 * HOUR).toISOString().slice(0, 16)
}

/** "YYYY-MM-DDTHH:mm" typed in Riyadh time → ISO instant; null when empty or unreadable. */
export function fromLocalInput(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null
  const d = new Date(`${v}:00+03:00`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Only web links are kept. */
export function cleanUrl(u: string | null | undefined): string | null {
  const s = (u ?? '').trim()
  return s && s.length <= URL_MAX && /^https?:\/\/\S+$/i.test(s) ? s : null
}
