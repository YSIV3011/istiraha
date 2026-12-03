import { useQuery } from '@tanstack/react-query'
import { qk } from '../../data/queries'
import { useRepo } from '../../data/RepoContext'

export function useVotes() {
  const repo = useRepo()
  return useQuery({ queryKey: qk.votes, queryFn: () => repo.votes() })
}

/** "باقي 7 أيام"، "باقي يومين"، "باقي 5 ساعات"، "باقي أقل من ساعة". */
export function timeLeft(ms: number): string {
  const h = Math.ceil(ms / 3_600_000)
  if (h <= 1) return 'باقي أقل من ساعة'
  if (h <= 24) return h === 2 ? 'باقي ساعتين' : h <= 10 ? `باقي ${h} ساعات` : `باقي ${h} ساعة`
  const d = Math.ceil(ms / 86_400_000)
  return d === 2 ? 'باقي يومين' : `باقي ${d} أيام`
}

/** Only web links open; anything else (javascript:, data:) is never rendered as a link. */
export function safeLink(link: string | null): string | null {
  return link && /^https?:\/\/\S+$/i.test(link) ? link : null
}
