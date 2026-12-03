// POST { kind, id } with the member's session token. Works out who gets the push on the server, then sends it.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { messageFor, NOTIFY_KINDS, recipientsFor, type MessageInput, type NotifyKind, type RecipientContext } from '../_shared/recipients.ts'
import { getSender, json, preflight, type Subscription } from '../_shared/webpush.ts'

const USER_KINDS: NotifyKind[] = ['expense', 'vote', 'transfer', 'stock_out']

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: actorId, error: whoErr } = await caller.rpc('current_member_id')
  if (whoErr || !actorId) return json({ error: 'not_member' }, 403)

  let body: { kind?: unknown; id?: unknown }
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  const kind = body.kind as NotifyKind
  const id = typeof body.id === 'string' ? body.id : ''
  if (!NOTIFY_KINDS.includes(kind) || !USER_KINDS.includes(kind) || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'bad_request' }, 400)

  const send = getSender()
  if (!send) return json({ sent: 0, reason: 'push_not_configured' })

  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: members } = await db.from('members').select('id, name')
  const allMemberIds = (members ?? []).map(m => m.id as string)
  const nameOf = (mid: string) => (members ?? []).find(m => m.id === mid)?.name ?? 'واحد'
  const actor = nameOf(actorId)

  const ctx: RecipientContext = { actorId, allMemberIds }
  // One message per recipient (an expense tells each person their own share).
  let messageFor_: (memberId: string) => MessageInput | null

  if (kind === 'expense') {
    const { data: e } = await db.from('expenses').select('title, deleted_at, expense_shares(member_id, share_h)').eq('id', id).maybeSingle()
    if (!e || e.deleted_at) return json({ sent: 0, reason: 'gone' })
    const shares = (e.expense_shares ?? []) as { member_id: string; share_h: number }[]
    ctx.shareMemberIds = shares.map(s => s.member_id)
    messageFor_ = mid => ({ kind, id, actor, title: e.title, shareH: Number(shares.find(s => s.member_id === mid)?.share_h ?? 0) })
  } else if (kind === 'vote') {
    const { data: v } = await db.from('votes').select('title, est_h').eq('id', id).maybeSingle()
    if (!v) return json({ sent: 0, reason: 'gone' })
    messageFor_ = () => ({ kind, id, actor, title: v.title, estH: Number(v.est_h) })
  } else if (kind === 'transfer') {
    const { data: t } = await db.from('transfers').select('to_id, amount_h, deleted_at').eq('id', id).maybeSingle()
    if (!t || t.deleted_at) return json({ sent: 0, reason: 'gone' })
    ctx.toId = t.to_id
    messageFor_ = () => ({ kind, id, actor, amountH: Number(t.amount_h) })
  } else {
    const { data: s } = await db.from('stock_items').select('name, level, deleted_at').eq('id', id).maybeSingle()
    if (!s || s.deleted_at || s.level !== 'out') return json({ sent: 0, reason: 'not_out' })
    messageFor_ = () => ({ kind: 'stock_out', id, item: s.name })
  }

  const { data: prefs } = await db.from('notification_prefs').select('member_id, kind').eq('enabled', false)
  const muted: Record<string, NotifyKind[]> = {}
  for (const p of prefs ?? []) (muted[p.member_id] ??= []).push(p.kind as NotifyKind)

  const to = recipientsFor(kind, ctx, muted)
  if (to.length === 0) return json({ sent: 0 })
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, member_id, p256dh, auth').in('member_id', to)

  const sender = await send
  const gone: string[] = []
  let sent = 0
  await Promise.all((subs ?? []).map(async (s: Subscription & { member_id: string }) => {
    const input = messageFor_(s.member_id)
    if (!input) return
    const r = await sender(s, messageFor(input))
    if (r === 'ok') sent++
    if (r === 'gone') gone.push(s.endpoint)
  }))
  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone)
  return json({ sent, removed: gone.length })
})
