// Shared by the Edge Functions (Deno) and tested by Vitest (Node): plain TypeScript, no runtime imports.

export type NotifyKind = 'expense' | 'vote' | 'transfer' | 'stock_out' | 'reminder' | 'report'
export const NOTIFY_KINDS: NotifyKind[] = ['expense', 'vote', 'transfer', 'stock_out', 'reminder', 'report']

export type RecipientContext = {
  actorId: string | null
  allMemberIds: string[]
  shareMemberIds?: string[]
  toId?: string
  rsvpOutIds?: string[]
  /** A vote nudge goes only to these. */
  nonVoterIds?: string[]
}

/** Who gets a push. The actor never notifies themself, and a member who muted the kind never gets it. */
export function recipientsFor(kind: NotifyKind, ctx: RecipientContext, muted: Record<string, NotifyKind[]>): string[] {
  const everyone = ctx.allMemberIds
  let ids: string[]
  switch (kind) {
    case 'expense': ids = ctx.shareMemberIds ?? []; break
    case 'transfer': ids = ctx.toId ? [ctx.toId] : []; break
    case 'vote': ids = ctx.nonVoterIds ?? everyone; break
    case 'stock_out': ids = everyone; break
    case 'reminder': ids = everyone.filter(id => !(ctx.rsvpOutIds ?? []).includes(id)); break
    case 'report': ids = everyone; break
  }
  return [...new Set(ids)].filter(id => id !== ctx.actorId && !(muted[id] ?? []).includes(kind))
}

/** 123450 → "1,234.50 ر.س" (same format as the app's formatSAR). */
export function sar(h: number): string {
  const abs = Math.abs(Math.round(h))
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${h < 0 ? '-' : ''}${int}.${String(abs % 100).padStart(2, '0')} ر.س`
}

export type MessageInput =
  | { kind: 'expense'; id: string; actor: string; title: string; shareH: number }
  | { kind: 'vote'; id: string; actor: string; title: string; estH: number }
  | { kind: 'transfer'; id: string; actor: string; amountH: number }
  | { kind: 'stock_out'; id: string; item: string }
  | { kind: 'reminder'; id: string; what: 'night' | 'outing'; title: string; startsAt: string; slot: 'eve' | '2h' }
  | { kind: 'vote_nudge'; id: string; title: string }
  | { kind: 'report'; month: string }

export type PushMessage = { title: string; body: string; url: string; tag: string }

/** "9:30 م" in Riyadh time (UTC+3, no daylight saving). */
export function riyadhClock(iso: string): string {
  const r = new Date(new Date(iso).getTime() + 3 * 3600_000)
  const h = r.getUTCHours()
  return `${h % 12 || 12}:${String(r.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`
}

/** Fixed copy. `url` is a hash route, resolved against the service worker's scope. */
export function messageFor(m: MessageInput): PushMessage {
  if (m.kind === 'report') return { title: 'استراحة', body: 'تقرير الفضايح نزل 🔥 شوف مين فاز', url: `#/more/report/${m.month}`, tag: `report-${m.month}` }
  if (m.kind === 'vote_nudge') return { title: 'استراحة', body: `باقي صوتك على ${m.title} — لا تخلّينا معلّقين`, url: '#/votes', tag: `vote-${m.id}` }
  const base = { title: 'استراحة', tag: `${m.kind}-${m.id}` }
  switch (m.kind) {
    case 'reminder': {
      const name = m.what === 'night' ? 'سهرة الاستراحة' : m.title
      const at = riyadhClock(m.startsAt)
      return { ...base, body: m.slot === 'eve' ? `بكرة ${name} الساعة ${at} — جاي؟` : `بعد ساعتين: ${name} الساعة ${at} 🕘`, url: '#/plans' }
    }
    case 'expense': return { ...base, body: `${m.actor} سجّل ${m.title} — عليك ${sar(m.shareH)}`, url: `#/expenses/${m.id}` }
    case 'vote': return { ...base, body: `${m.actor} يبي يشتري ${m.title} (${sar(m.estH)}) — صوّت`, url: '#/votes' }
    case 'transfer': return { ...base, body: `${m.actor} حوّل لك ${sar(m.amountH)}`, url: '#/balances' }
    case 'stock_out': return { ...base, body: `${m.item} خلص! 😱 أحد يشتري`, url: '#/stock' }
  }
}

const fromB64u = (s: string): Uint8Array => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0))
}
const toB64u = (u: Uint8Array): string => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** web-push style keys (base64url: 65-byte uncompressed public point, 32-byte private scalar) → P-256 JWKs for WebCrypto. */
export function vapidToJwk(publicKey: string, privateKey: string): { publicKey: JsonWebKey; privateKey: JsonWebKey } {
  const pub = fromB64u(publicKey)
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('bad_vapid_public_key')
  const x = toB64u(pub.slice(1, 33))
  const y = toB64u(pub.slice(33, 65))
  const jwk = { kty: 'EC', crv: 'P-256', x, y, ext: true }
  return { publicKey: jwk, privateKey: { ...jwk, d: privateKey } }
}
