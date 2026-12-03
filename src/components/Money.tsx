import { formatSAR } from '../lib/money'

type Props = { h: number; sign?: boolean; tone?: 'owed' | 'owe'; className?: string }

/** Every amount goes through here so it never flips inside right-to-left text. */
export default function Money({ h, sign, tone, className }: Props) {
  const cls = ['money', tone && `money-${tone}`, className].filter(Boolean).join(' ')
  return <bdi dir="ltr" className={cls}>{formatSAR(h, { sign })}</bdi>
}
