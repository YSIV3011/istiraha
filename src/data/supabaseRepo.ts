import type { SupabaseClient } from '@supabase/supabase-js'
import type { Repo } from './repo'
import { RESTORE_DAYS } from '../lib/rules'
import { NOTIFY_KINDS } from './types'
import { normalizeAiReceipt } from '../../supabase/functions/_shared/receiptSchema'
import type { ActivityEntry, Attendance, AttendanceStatus, Category, ClaimResult, Expense, ExpenseItem, GroupOrder, Idea, JoinMember, Night, Outing, Place, PlaceKind, Rsvp, RsvpAnswer, WatchItem, WatchKind, InsideJoke, Situation, Member, NotifyKind, StockItem, StockLevel, Transfer, Vote } from './types'

/** Supabase-backed Repo. Every write is an RPC; reads go through row-level security. */

export class RepoError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

/** Postgres `raise exception 'code'` arrives as error.message = 'code'. */
/** The server returns at most 1000 rows per request (config.toml max_rows); read page by page until a short page. */
export const PAGE = 1000
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message?: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    if (error) throw rpcError(error)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

export function rpcError(e: { message?: string } | null): RepoError {
  return new RepoError(e?.message?.trim() || 'failed')
}

type MemberRow = { id: string; name: string; emoji: string; stc_phone: string | null; sort: number }
export const toMember = (r: MemberRow): Member => ({ id: r.id, name: r.name, emoji: r.emoji, stcPhone: r.stc_phone, sort: r.sort })

type AttendanceRow = { member_id: string; day: string; status: AttendanceStatus; eta: string | null }
const toAttendance = (r: AttendanceRow): Attendance => ({ memberId: r.member_id, day: r.day, status: r.status, eta: r.eta })

type ItemRow = { name: string; qty: number; price_h: number; member_ids: string[]; sort?: number }
/** A row from `expenses` (with nested shares/items) or an `expense_snapshot()` JSON from the activity log. */
export type ExpenseRow = {
  id: string; title: string; total_h: number; category: Category; payer_id: string; spent_at: string
  split_method: Expense['splitMethod']; for_apartment: boolean; vote_id: string | null; receipt_path: string | null
  note: string; source: Expense['source']; created_by: string | null; updated_at: string; deleted_at: string | null
  expense_shares?: { member_id: string; share_h: number }[]
  expense_items?: ItemRow[]
  shares?: Record<string, number>
  items?: { name: string; qty: number; priceH: number; memberIds: string[] }[]
}

export function toExpense(r: ExpenseRow): Expense {
  const shares = r.shares
    ? Object.fromEntries(Object.entries(r.shares).map(([k, v]) => [k, Number(v)]))
    : Object.fromEntries((r.expense_shares ?? []).map(s => [s.member_id, Number(s.share_h)]))
  const items: ExpenseItem[] = r.items
    ? r.items.map(i => ({ name: i.name, qty: Number(i.qty), priceH: Number(i.priceH), memberIds: i.memberIds }))
    : [...(r.expense_items ?? [])].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .map(i => ({ name: i.name, qty: Number(i.qty), priceH: Number(i.price_h), memberIds: i.member_ids }))
  return {
    id: r.id, title: r.title, totalH: Number(r.total_h), category: r.category, payerId: r.payer_id, spentAt: r.spent_at,
    splitMethod: r.split_method, forApartment: r.for_apartment, voteId: r.vote_id, receiptPath: r.receipt_path,
    note: r.note ?? '', source: r.source, shares, items, createdBy: r.created_by ?? '', updatedAt: r.updated_at, deletedAt: r.deleted_at,
  }
}

type TransferRow = { id: string; from_id: string; to_id: string; amount_h: number; created_at: string; created_by: string | null; deleted_at: string | null }
export const toTransfer = (r: TransferRow): Transfer => ({
  id: r.id, fromId: r.from_id, toId: r.to_id, amountH: Number(r.amount_h), createdAt: r.created_at, createdBy: r.created_by ?? '', deletedAt: r.deleted_at,
})

type StockRow = { id: string; name: string; emoji: string; level: StockLevel; sort: number; updated_by: string | null; updated_at: string }
export const toStockItem = (r: StockRow): StockItem => ({
  id: r.id, name: r.name, emoji: r.emoji, level: r.level, sort: r.sort, updatedBy: r.updated_by, updatedAt: r.updated_at,
})

type VoteRow = {
  id: string; title: string; est_h: number; reason: string; link: string | null; requested_by: string; created_at: string
  closes_at: string; expense_id: string | null; vote_ballots?: { member_id: string; choice: boolean }[]
}
export const toVote = (r: VoteRow): Vote => ({
  id: r.id, title: r.title, estH: Number(r.est_h), reason: r.reason ?? '', link: r.link, requestedBy: r.requested_by,
  createdAt: r.created_at, closesAt: r.closes_at, expenseId: r.expense_id,
  ballots: (r.vote_ballots ?? []).map(b => ({ memberId: b.member_id, choice: b.choice })),
})

type OrderItemRow = { id: string; name: string; qty: number; price_h: number; member_ids: string[]; added_by: string; created_at: string }
type OrderRow = {
  id: string; place: string; started_by: string; status: 'open' | 'closed'; expense_id: string | null; created_at: string
  order_items?: OrderItemRow[]; items?: OrderItemRow[]
}
export const toOrder = (r: OrderRow): GroupOrder => ({
  id: r.id, place: r.place, startedBy: r.started_by, status: r.status, expenseId: r.expense_id, createdAt: r.created_at,
  items: [...(r.order_items ?? r.items ?? [])]
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))
    .map(i => ({ id: i.id, name: i.name, qty: i.qty, priceH: Number(i.price_h), memberIds: i.member_ids, addedBy: i.added_by })),
})

type RsvpRow = { kind: 'night' | 'outing'; ref_id: string; member_id: string; answer: RsvpAnswer }
const rsvpsFor = (rows: RsvpRow[], kind: RsvpRow['kind'], id: string): Rsvp[] =>
  rows.filter(r => r.kind === kind && r.ref_id === id).map(r => ({ memberId: r.member_id, answer: r.answer }))

type NightRow = { id: string; starts_at: string; food: string; order_id: string | null; watch_item_id: string | null; notes: string; created_by: string }
export const toNight = (r: NightRow, rsvps: RsvpRow[] = []): Night => ({
  id: r.id, startsAt: new Date(r.starts_at).toISOString(), food: r.food ?? '', orderId: r.order_id, watchItemId: r.watch_item_id,
  notes: r.notes ?? '', createdBy: r.created_by, rsvps: rsvpsFor(rsvps, 'night', r.id),
})

type OutingRow = { id: string; title: string; place_url: string | null; starts_at: string; notes: string; idea_id: string | null; created_by: string }
export const toOuting = (r: OutingRow, rsvps: RsvpRow[] = []): Outing => ({
  id: r.id, title: r.title, placeUrl: r.place_url, startsAt: new Date(r.starts_at).toISOString(), notes: r.notes ?? '', ideaId: r.idea_id,
  createdBy: r.created_by, rsvps: rsvpsFor(rsvps, 'outing', r.id),
})

type IdeaRow = {
  id: string; title: string; place_url: string | null; rough_cost_h: number | null; created_by: string; created_at: string; outing_id: string | null
  idea_votes?: { member_id: string }[]
}
export const toIdea = (r: IdeaRow): Idea => ({
  id: r.id, title: r.title, placeUrl: r.place_url, roughCostH: r.rough_cost_h === null ? null : Number(r.rough_cost_h), createdBy: r.created_by,
  createdAt: r.created_at, outingId: r.outing_id, votes: (r.idea_votes ?? []).map(v => v.member_id),
})

type PlaceRow = {
  id: string; name: string; kind: PlaceKind; maps_url: string | null; note: string; visited_at: string | null; created_by: string; created_at: string
  place_ratings?: { member_id: string; stars: number; review: string }[]
}
export const toPlace = (r: PlaceRow): Place => ({
  id: r.id, name: r.name, kind: r.kind, mapsUrl: r.maps_url, note: r.note ?? '', visitedAt: r.visited_at, createdBy: r.created_by, createdAt: r.created_at,
  ratings: (r.place_ratings ?? []).map(x => ({ memberId: x.member_id, stars: x.stars, review: x.review ?? '' })),
})

type WatchRow = {
  id: string; title: string; kind: WatchKind; url: string | null; created_by: string; created_at: string; watched_at: string | null
  watch_votes?: { member_id: string }[]; watch_ratings?: { member_id: string; stars: number }[]
}
export const toWatch = (r: WatchRow): WatchItem => ({
  id: r.id, title: r.title, kind: r.kind, url: r.url, createdBy: r.created_by, createdAt: r.created_at, watchedAt: r.watched_at,
  votes: (r.watch_votes ?? []).map(v => v.member_id), ratings: (r.watch_ratings ?? []).map(x => ({ memberId: x.member_id, stars: x.stars })),
})

type ActivityRow = { id: string; at: string; actor_id: string | null; entity: string; entity_id: string; action: ActivityEntry['action']; before: unknown; after: unknown }
const snapshot = (entity: string, x: unknown) => {
  if (!x) return null
  if (entity === 'expense') return toExpense(x as ExpenseRow)
  if (entity === 'transfer') return toTransfer(x as TransferRow)
  if (entity === 'stock') return toStockItem(x as StockRow)
  if (entity === 'vote') return toVote(x as VoteRow)
  if (entity === 'order') return toOrder(x as OrderRow)
  if (entity === 'night') return toNight(x as NightRow)
  if (entity === 'outing') return toOuting(x as OutingRow)
  if (entity === 'idea') return toIdea(x as IdeaRow)
  if (entity === 'place') return toPlace(x as PlaceRow)
  if (entity === 'watch') return toWatch(x as WatchRow)
  return x
}
export function toActivity(r: ActivityRow): ActivityEntry {
  return { id: r.id, at: r.at, actorId: r.actor_id, entity: r.entity, entityId: r.entity_id, action: r.action, before: snapshot(r.entity, r.before), after: snapshot(r.entity, r.after) }
}

const EXPENSE_SELECT = '*, expense_shares(member_id, share_h), expense_items(name, qty, price_h, member_ids, sort)'

export function createSupabaseRepo(sb: SupabaseClient): Repo {
  let sessionReady: Promise<void> | null = null
  /** Every device gets an anonymous auth user once; joining binds it to a member. */
  const ensureSession = () => {
    sessionReady ??= (async () => {
      const { data } = await sb.auth.getSession()
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously()
        if (error) { sessionReady = null; throw rpcError(error) }
      }
    })()
    return sessionReady
  }

  const rpc = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
    await ensureSession()
    const { data, error } = await sb.rpc(fn, args)
    if (error) throw rpcError(error)
    return data as T
  }

  return {
    groupStatus: () => rpc<'empty' | 'ready'>('group_status'),

    async setupGroup(members) {
      const inviteCode = await rpc<string>('setup_group', { p_members: members })
      return { inviteCode }
    },

    async listJoinMembers(code) {
      try {
        const rows = await rpc<{ id: string; name: string; emoji: string; has_pin: boolean }[]>('list_join_members', { p_code: code })
        return rows.map((r): JoinMember => ({ id: r.id, name: r.name, emoji: r.emoji, hasPin: r.has_pin }))
      } catch (e) {
        if (e instanceof RepoError && e.code === 'bad_code') return null
        throw e
      }
    },

    claimMember: (code, memberId, pin) => rpc<ClaimResult>('claim_member', { p_code: code, p_member: memberId, p_pin: pin }),

    currentMemberId: () => rpc<string | null>('current_member_id'),

    async signOut() {
      await rpc('release_device')
      await sb.auth.signOut()
      sessionReady = null
    },

    async members() {
      await ensureSession()
      const { data, error } = await sb.from('members').select('id, name, emoji, stc_phone, sort').order('sort')
      if (error) throw rpcError(error)
      return (data as MemberRow[]).map(toMember)
    },

    async updateMe(patch) {
      await rpc('update_me', { p: patch })
    },

    async attendance(day) {
      await ensureSession()
      const { data, error } = await sb.from('attendance').select('member_id, day, status, eta').eq('day', day)
      if (error) throw rpcError(error)
      return (data as AttendanceRow[]).map(toAttendance)
    },

    async attendanceMonth(month) {
      await ensureSession()
      const [y, m] = month.split('-').map(Number)
      const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
      const { data, error } = await sb.from('attendance').select('member_id, day, status, eta').gte('day', `${month}-01`).lt('day', next)
      if (error) throw rpcError(error)
      return (data as AttendanceRow[]).map(toAttendance)
    },

    async setAttendance(day, status, eta) {
      await rpc('set_attendance', { p_day: day, p_status: status, p_eta: eta })
    },

    async expenses() {
      await ensureSession()
      const rows = await fetchAll<ExpenseRow>((from, to) => sb.from('expenses').select(EXPENSE_SELECT).is('deleted_at', null)
        .order('spent_at', { ascending: false }).order('id').range(from, to))
      return rows.map(toExpense)
    },

    async trash() {
      await ensureSession()
      const since = new Date(Date.now() - RESTORE_DAYS * 86_400_000).toISOString()
      const { data, error } = await sb.from('expenses').select(EXPENSE_SELECT).not('deleted_at', 'is', null).gt('deleted_at', since)
        .order('deleted_at', { ascending: false })
      if (error) throw rpcError(error)
      return (data as ExpenseRow[]).map(toExpense)
    },

    saveExpense: d => rpc<string>('save_expense', { p: { ...d, id: d.id ?? '' } }),
    deleteExpense: async id => { await rpc('delete_expense', { p_id: id }) },
    restoreExpense: async id => { await rpc('restore_expense', { p_id: id }) },

    async transfers() {
      await ensureSession()
      const rows = await fetchAll<TransferRow>((from, to) => sb.from('transfers').select('id, from_id, to_id, amount_h, created_at, created_by, deleted_at')
        .is('deleted_at', null).order('created_at', { ascending: false }).order('id').range(from, to))
      return rows.map(toTransfer)
    },

    async addTransfer(fromId, toId, amountH) {
      if (!(amountH > 0) || fromId === toId) throw new RepoError('bad_transfer')
      return rpc<string>('add_transfer', { p_from: fromId, p_to: toId, p_amount: amountH })
    },

    deleteTransfer: async id => { await rpc('delete_transfer', { p_id: id }) },

    async stock() {
      await ensureSession()
      const { data, error } = await sb.from('stock_items').select('id, name, emoji, level, sort, updated_by, updated_at')
        .is('deleted_at', null).order('sort')
      if (error) throw rpcError(error)
      return (data as StockRow[]).map(toStockItem)
    },

    setStockLevel: async (id, level) => { await rpc('set_stock_level', { p_id: id, p_level: level }) },
    addStockItem: async (name, emoji) => { await rpc('add_stock_item', { p_name: name, p_emoji: emoji }) },
    removeStockItem: async id => { await rpc('remove_stock_item', { p_id: id }) },
    buyStock: (itemIds, d) => rpc<string>('buy_stock', { p_item_ids: itemIds, p_expense: { ...d, id: '' } }),

    async votes() {
      await ensureSession()
      const rows = await fetchAll<VoteRow>((from, to) => sb.from('votes').select('*, vote_ballots(member_id, choice)')
        .order('created_at', { ascending: false }).order('id').range(from, to))
      return rows.map(toVote)
    },

    createVote: d => rpc<string>('create_vote', { p: d }),

    async uploadReceipt(b) {
      await ensureSession()
      const path = `${crypto.randomUUID()}.jpg`
      const { error } = await sb.storage.from('receipts').upload(path, b, { contentType: b.type || 'image/jpeg', upsert: false })
      if (error) throw rpcError(error)
      return path
    },

    async receiptUrl(path) {
      await ensureSession()
      const { data, error } = await sb.storage.from('receipts').createSignedUrl(path, 3600)
      if (error || !data) throw rpcError(error)
      return data.signedUrl
    },

    async scanReceiptAI(b) {
      try {
        await ensureSession()
        const bytes = new Uint8Array(await b.arrayBuffer())
        let bin = ''
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        const { data, error } = await sb.functions.invoke('scan-receipt', { body: { image: btoa(bin), mime: b.type || 'image/jpeg' } })
        if (error) return 'failed'
        if (data?.error === 'quota') return 'quota'
        return normalizeAiReceipt(data) ?? 'failed'
      } catch {
        return 'failed'
      }
    },

    async orders() {
      await ensureSession()
      const { data, error } = await sb.from('group_orders').select('*, order_items(*)').order('created_at', { ascending: false })
      if (error) throw rpcError(error)
      return (data as OrderRow[]).map(toOrder)
    },

    startOrder: place => rpc<string>('start_order', { p_place: place }),
    addOrderItem: async (orderId, i) => { await rpc('add_order_item', { p_order: orderId, p: i }) },
    removeOrderItem: async id => { await rpc('remove_order_item', { p_id: id }) },
    closeOrder: (orderId, d) => rpc<string>('close_order', { p_order: orderId, p_expense: { ...d, id: '' } }),
    async nights() {
      await ensureSession()
      const [n, r] = await Promise.all([
        sb.from('nights').select('*').order('starts_at'),
        sb.from('rsvps').select('kind, ref_id, member_id, answer').eq('kind', 'night'),
      ])
      if (n.error || r.error) throw rpcError(n.error ?? r.error)
      return (n.data as NightRow[]).map(x => toNight(x, r.data as RsvpRow[]))
    },
    saveNight: d => rpc<string>('save_night', { p: { ...d, id: d.id ?? '' } }),

    async outings() {
      await ensureSession()
      const [o, r] = await Promise.all([
        sb.from('outings').select('*').order('starts_at'),
        sb.from('rsvps').select('kind, ref_id, member_id, answer').eq('kind', 'outing'),
      ])
      if (o.error || r.error) throw rpcError(o.error ?? r.error)
      return (o.data as OutingRow[]).map(x => toOuting(x, r.data as RsvpRow[]))
    },
    saveOuting: d => rpc<string>('save_outing', { p: { ...d, id: d.id ?? '' } }),
    rsvp: async (kind, refId, answer) => { await rpc('set_rsvp', { p_kind: kind, p_ref: refId, p_answer: answer }) },

    async ideas() {
      await ensureSession()
      const { data, error } = await sb.from('ideas').select('*, idea_votes(member_id)').order('created_at')
      if (error) throw rpcError(error)
      return (data as IdeaRow[]).map(toIdea)
    },
    addIdea: d => rpc<string>('add_idea', { p: d }),
    toggleIdeaVote: async id => { await rpc('toggle_idea_vote', { p_idea: id }) },
    promoteIdea: (id, startsAt) => rpc<string>('promote_idea', { p_idea: id, p_starts_at: startsAt }),

    async places() {
      await ensureSession()
      const { data, error } = await sb.from('places').select('*, place_ratings(member_id, stars, review)').order('created_at')
      if (error) throw rpcError(error)
      return (data as PlaceRow[]).map(toPlace)
    },
    savePlace: d => rpc<string>('save_place', { p: { ...d, id: d.id ?? '' } }),
    markVisited: async id => { await rpc('mark_visited', { p_place: id }) },
    ratePlace: async (id, stars, review) => { await rpc('rate_place', { p_place: id, p_stars: stars, p_review: review }) },

    async watchItems() {
      await ensureSession()
      const { data, error } = await sb.from('watch_items').select('*, watch_votes(member_id), watch_ratings(member_id, stars)').order('created_at')
      if (error) throw rpcError(error)
      return (data as WatchRow[]).map(toWatch)
    },
    addWatchItem: d => rpc<string>('add_watch_item', { p: d }),
    toggleWatchVote: async id => { await rpc('toggle_watch_vote', { p_item: id }) },
    markWatched: async id => { await rpc('mark_watched', { p_item: id }) },
    rateWatch: async (id, stars) => { await rpc('rate_watch', { p_item: id, p_stars: stars }) },

    async insideJokes() {
      await ensureSession()
      const { data, error } = await sb.from('inside_jokes').select('id, situation, text, added_by, created_at').order('created_at')
      if (error) throw rpcError(error)
      return (data as { id: string; situation: Situation; text: string; added_by: string; created_at: string }[])
        .map((r): InsideJoke => ({ id: r.id, situation: r.situation, text: r.text, addedBy: r.added_by, createdAt: r.created_at }))
    },
    addInsideJoke: (situation, text) => rpc<string>('add_inside_joke', { p_situation: situation, p_text: text }),
    removeInsideJoke: async id => { await rpc('remove_inside_joke', { p_id: id }) },

    castBallot: async (voteId, choice) => { await rpc('cast_ballot', { p_vote: voteId, p_choice: choice }) },

    async history(entityId) {
      await ensureSession()
      const { data, error } = await sb.from('activity_log').select('*').eq('entity_id', entityId).order('at', { ascending: false })
      if (error) throw rpcError(error)
      return (data as ActivityRow[]).map(toActivity)
    },

    async activity(limit) {
      await ensureSession()
      const { data, error } = await sb.from('activity_log').select('*').order('at', { ascending: false }).limit(limit)
      if (error) throw rpcError(error)
      return (data as ActivityRow[]).map(toActivity)
    },

    async activityBetween(entity, fromIso, toIso) {
      await ensureSession()
      const rows = await fetchAll<ActivityRow>((from, to) => sb.from('activity_log').select('*').eq('entity', entity)
        .gte('at', fromIso).lt('at', toIso).order('at').order('id').range(from, to))
      return rows.map(toActivity)
    },

    subscribe(onChange) {
      const ch = sb.channel('istiraha-db')
        .on('postgres_changes', { event: '*', schema: 'public' }, payload => onChange(payload.table))
        .subscribe()
      return () => { void sb.removeChannel(ch) }
    },

    async notify(kind, id) {
      try {
        await ensureSession()
        const { error } = await sb.functions.invoke('send-push', { body: { kind, id } })
        if (error) console.warn('push not sent:', error.message)
      } catch (e) {
        console.warn('push not sent:', e)
      }
    },

    async pushPublicKey() {
      const { data, error } = await sb.functions.invoke<{ publicKey: string | null }>('push-config', { method: 'GET' })
      if (error) throw rpcError(error)
      return data?.publicKey ?? null
    },

    async savePushSubscription(s) {
      await rpc('save_push_subscription', { p_endpoint: s.endpoint, p_p256dh: s.keys?.p256dh, p_auth: s.keys?.auth })
    },

    async prefs() {
      await ensureSession()
      const { data, error } = await sb.from('notification_prefs').select('kind, enabled')
      if (error) throw rpcError(error)
      const off = new Set((data as { kind: NotifyKind; enabled: boolean }[]).filter(r => !r.enabled).map(r => r.kind))
      return Object.fromEntries(NOTIFY_KINDS.map(k => [k, !off.has(k)])) as Record<NotifyKind, boolean>
    },

    setPref: async (k, on) => { await rpc('set_notification_pref', { p_kind: k, p_enabled: on }) },
  }
}
