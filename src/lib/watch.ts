/** وش نشوف: movies, shows and YouTube videos to watch on a night in. */

export type WatchKind = 'movie' | 'show' | 'youtube'
export type WatchRating = { memberId: string; stars: number }
export type WatchItem = {
  id: string; title: string; kind: WatchKind; url: string | null; createdBy: string; createdAt: string; watchedAt: string | null
  votes: string[]; ratings: WatchRating[]
}
export type WatchDraft = Pick<WatchItem, 'title' | 'kind' | 'url'>

export const WATCH_TITLE_MAX = 80
export const WATCH_KINDS: WatchKind[] = ['movie', 'show', 'youtube']
export const WATCH_KIND_LABEL: Record<WatchKind, string> = { movie: 'فيلم', show: 'مسلسل', youtube: 'يوتيوب' }

const YT_ID = /^[A-Za-z0-9_-]{11}$/
const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtu.be'])

/** The video's thumbnail straight from YouTube's image server: no key, no oEmbed call. */
export function youtubeThumb(url: string): string | null {
  let u: URL
  try {
    u = new URL(url.trim())
  } catch {
    return null
  }
  if (!/^https?:$/.test(u.protocol) || !YT_HOSTS.has(u.hostname.toLowerCase())) return null
  const parts = u.pathname.split('/').filter(Boolean)
  const id = u.hostname.toLowerCase().endsWith('youtu.be') ? parts[0]
    : parts[0] === 'watch' ? u.searchParams.get('v')
    : parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' ? parts[1]
    : null
  return id && YT_ID.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null
}

/** What is still to watch: most votes first, the one added first on a tie. */
export function rankWatch(items: WatchItem[]): WatchItem[] {
  return items.filter(i => !i.watchedAt).sort((a, b) => b.votes.length - a.votes.length || Date.parse(a.createdAt) - Date.parse(b.createdAt))
}

export function watchAvg(ratings: WatchRating[]): number | null {
  if (ratings.length === 0) return null
  return Math.round((ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) * 10) / 10
}
