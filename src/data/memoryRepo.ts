import type { Repo } from './repo'
import { RESTORE_DAYS } from '../lib/rules'
import { SEED_STOCK } from '../lib/stock'
import type { ActivityEntry, Attendance, ClaimResult, Expense, ExpenseDraft, Member, NotifyKind, StockItem, TableName, Transfer } from './types'

/** In-memory Repo: same rules as the database. Used by tests, e2e and demo mode (VITE_DATA=memory). */

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const LOCK_MS = 15 * 60 * 1000
const MAX_FAILS = 5

export const DEMO_MEMBERS = [
  { name: 'الكابتن', emoji: '😎' }, { name: 'الدكتور', emoji: '🩺' }, { name: 'المهندس', emoji: '🛠️' },
  { name: 'الشيف', emoji: '🍳' }, { name: 'الحكم', emoji: '🧑‍⚖️' },
]

type MemberRow = Member & { pin: string | null; fails: number; lockedUntil: number }

export type MemoryState = {
  setupDone: boolean
  inviteCode: string
  members: MemberRow[]
  meId: string | null
  attendance: Attendance[]
  expenses: Expense[]
  activity: ActivityEntry[]
  transfers: Transfer[]
  stock: (StockItem & { deletedAt: string | null })[]
}

export type MemoryRepo = Repo & { state: MemoryState; notified: { kind: NotifyKind; id: string }[]; emit(table: TableName): void }

let seq = 0
export const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`
const normCode = (c: string) => c.trim().toUpperCase()

export function createMemoryRepo(opts: { now?: () => Date; seed?: 'demo' | 'empty' } = {}): MemoryRepo {
  const now = opts.now ?? (() => new Date())
  const listeners = new Set<(t: TableName) => void>()
  const state: MemoryState = { setupDone: false, inviteCode: '', members: [], meId: null, attendance: [], expenses: [], activity: [], transfers: [],
    stock: SEED_STOCK.map((s, i) => ({ id: newId(), ...s, level: 'ok' as const, sort: i, updatedBy: null, updatedAt: now().toISOString(), deletedAt: null })) }
  const notified: { kind: NotifyKind; id: string }[] = []
  const emit = (table: TableName) => listeners.forEach(l => l(table))
  const publicMember = ({ pin: _p, fails: _f, lockedUntil: _l, ...m }: MemberRow): Member => m

  const makeMembers = (list: { name: string; emoji: string }[]) =>
    list.map((m, i) => ({ id: newId(), name: m.name, emoji: m.emoji, stcPhone: null, sort: i, pin: null, fails: 0, lockedUntil: 0 }))

  if (opts.seed === 'demo') {
    state.setupDone = true
    state.inviteCode = 'DEMO23'
    state.members = makeMembers(DEMO_MEMBERS)
    state.members.forEach(m => { m.pin = '1234' })
    state.meId = state.members[0].id
  }

  const requireMe = () => {
    if (!state.meId) throw new Error('not_member')
    return state.meId
  }

  const clone = <T,>(x: T): T => structuredClone(x)
  const log = (entity: string, entityId: string, action: ActivityEntry['action'], before: unknown, after: unknown) => {
    state.activity.push({ id: newId(), at: now().toISOString(), actorId: state.meId, entity, entityId, action, before, after })
    emit('activity_log')
  }
  const findExpense = (id: string) => state.expenses.find(e => e.id === id)
  const liveStock = (id: string) => {
    const s = state.stock.find(x => x.id === id && !x.deletedAt)
    if (!s) throw new Error('not_found')
    return s
  }
  const byNewest = (a: ActivityEntry, b: ActivityEntry) => (a.at < b.at ? 1 : a.at > b.at ? -1 : state.activity.indexOf(b) - state.activity.indexOf(a))

  const repo: MemoryRepo = {
    state,
    notified,
    emit,

    async groupStatus() { return state.setupDone ? 'ready' : 'empty' },

    async setupGroup(list) {
      if (state.setupDone) throw new Error('already_setup')
      if (list.length !== 5 || list.some(m => !m.name.trim())) throw new Error('need_five')
      state.members = makeMembers(list.map(m => ({ name: m.name.trim(), emoji: m.emoji })))
      state.inviteCode = Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('')
      state.setupDone = true
      emit('members')
      return { inviteCode: state.inviteCode }
    },

    async listJoinMembers(code) {
      if (!state.setupDone || normCode(code) !== state.inviteCode) return null
      return [...state.members].sort((a, b) => a.sort - b.sort).map(m => ({ id: m.id, name: m.name, emoji: m.emoji, hasPin: m.pin !== null }))
    },

    async claimMember(code, memberId, pin): Promise<ClaimResult> {
      if (!state.setupDone || normCode(code) !== state.inviteCode) return 'bad_code'
      const m = state.members.find(x => x.id === memberId)
      if (!m) return 'bad_code'
      const t = now().getTime()
      if (m.lockedUntil > t) return 'locked'
      if (m.lockedUntil && m.lockedUntil <= t) { m.lockedUntil = 0; m.fails = 0 }
      if (m.pin === null) {
        if (!/^\d{4}$/.test(pin)) return 'bad_pin'
        m.pin = pin
      } else if (m.pin !== pin) {
        m.fails += 1
        if (m.fails >= MAX_FAILS) m.lockedUntil = t + LOCK_MS
        return 'bad_pin'
      }
      m.fails = 0
      state.meId = m.id
      return 'ok'
    },

    async currentMemberId() { return state.meId },
    async signOut() { state.meId = null },

    async members() { return [...state.members].sort((a, b) => a.sort - b.sort).map(publicMember) },

    async updateMe(patch) {
      const m = state.members.find(x => x.id === requireMe())!
      if (patch.emoji !== undefined) m.emoji = patch.emoji
      if (patch.stcPhone !== undefined) m.stcPhone = patch.stcPhone
      emit('members')
    },

    async attendance(day) { return state.attendance.filter(a => a.day === day).map(a => ({ ...a })) },

    async setAttendance(day, status, eta) {
      const memberId = requireMe()
      const row: Attendance = { memberId, day, status, eta: eta || null }
      const i = state.attendance.findIndex(a => a.memberId === memberId && a.day === day)
      if (i >= 0) state.attendance[i] = row
      else state.attendance.push(row)
      emit('attendance')
    },

    async expenses() {
      return clone(state.expenses.filter(e => !e.deletedAt).sort((a, b) => (a.spentAt < b.spentAt ? 1 : a.spentAt > b.spentAt ? -1 : 0)))
    },

    async trash() {
      const cutoff = now().getTime() - RESTORE_DAYS * 86_400_000
      return clone(state.expenses.filter(e => e.deletedAt && Date.parse(e.deletedAt) > cutoff)
        .sort((a, b) => (a.deletedAt! < b.deletedAt! ? 1 : -1)))
    },

    async saveExpense(d) {
      const me = requireMe()
      const shares = Object.entries(d.shares ?? {})
      const sumH = shares.reduce((acc, [, v]) => acc + v, 0)
      if (!(d.totalH > 0) || sumH !== d.totalH || shares.some(([, v]) => !(v > 0))) throw new Error('shares_mismatch')
      const title = d.title.trim()
      if (title.length < 1 || title.length > 80) throw new Error('bad_title')
      const fields = {
        title, totalH: d.totalH, category: d.category, payerId: d.payerId, splitMethod: d.splitMethod,
        forApartment: !!d.forApartment, voteId: d.voteId || null, receiptPath: d.receiptPath || null, note: d.note ?? '',
        shares: { ...d.shares }, items: clone(d.items ?? []),
      }
      const at = now().toISOString()
      if (d.id) {
        const e = findExpense(d.id)
        if (!e || e.deletedAt) throw new Error('not_found')
        const before = clone(e)
        Object.assign(e, fields, { spentAt: d.spentAt || e.spentAt, source: d.source || e.source, updatedAt: at })
        log('expense', e.id, 'update', before, clone(e))
        emit('expenses')
        return e.id
      }
      const e: Expense = { id: newId(), ...fields, spentAt: d.spentAt || at, source: d.source || 'manual', createdBy: me, updatedAt: at, deletedAt: null }
      state.expenses.push(e)
      log('expense', e.id, 'create', null, clone(e))
      emit('expenses')
      return e.id
    },

    async deleteExpense(id) {
      requireMe()
      const e = findExpense(id)
      if (!e || e.deletedAt) throw new Error('not_found')
      const before = clone(e)
      e.deletedAt = now().toISOString()
      log('expense', id, 'delete', before, clone(e))
      emit('expenses')
    },

    async restoreExpense(id) {
      requireMe()
      const e = findExpense(id)
      if (!e || !e.deletedAt) throw new Error('not_found')
      if (Date.parse(e.deletedAt) < now().getTime() - RESTORE_DAYS * 86_400_000) throw new Error('too_old')
      e.deletedAt = null
      e.updatedAt = now().toISOString()
      log('expense', id, 'restore', null, clone(e))
      emit('expenses')
    },

    async transfers() {
      return clone(state.transfers.filter(t => !t.deletedAt).reverse())
    },

    async addTransfer(fromId, toId, amountH) {
      const me = requireMe()
      if (!(amountH > 0) || !Number.isInteger(amountH) || fromId === toId) throw new Error('bad_transfer')
      const t: Transfer = { id: newId(), fromId, toId, amountH, createdAt: now().toISOString(), createdBy: me, deletedAt: null }
      state.transfers.push(t)
      log('transfer', t.id, 'create', null, clone(t))
      emit('transfers')
      return t.id
    },

    async deleteTransfer(id) {
      requireMe()
      const t = state.transfers.find(x => x.id === id)
      if (!t || t.deletedAt) throw new Error('not_found')
      const before = clone(t)
      t.deletedAt = now().toISOString()
      log('transfer', id, 'delete', before, null)
      emit('transfers')
    },

    async stock() {
      return clone(state.stock.filter(s => !s.deletedAt).sort((a, b) => a.sort - b.sort)).map(({ deletedAt: _d, ...s }) => s)
    },

    async setStockLevel(id, level) {
      const me = requireMe()
      const s = liveStock(id)
      const before = clone(s)
      Object.assign(s, { level, updatedBy: me, updatedAt: now().toISOString() })
      log('stock', id, 'update', before, clone(s))
      emit('stock_items')
    },

    async addStockItem(name, emoji) {
      const me = requireMe()
      const n = name.trim()
      if (n.length < 1 || n.length > 40) throw new Error('bad_name')
      const sort = Math.max(-1, ...state.stock.map(s => s.sort)) + 1
      const s = { id: newId(), name: n, emoji: emoji.trim() || '📦', level: 'ok' as const, sort, updatedBy: me, updatedAt: now().toISOString(), deletedAt: null }
      state.stock.push(s)
      log('stock', s.id, 'create', null, clone(s))
      emit('stock_items')
    },

    async removeStockItem(id) {
      requireMe()
      const s = liveStock(id)
      const before = clone(s)
      s.deletedAt = now().toISOString()
      log('stock', id, 'delete', before, clone(s))
      emit('stock_items')
    },

    async buyStock(itemIds, d) {
      const me = requireMe()
      if (itemIds.length === 0) throw new Error('no_items')
      const items = itemIds.map(liveStock)
      // saveExpense validates before it changes anything, so a failed save leaves the levels alone.
      const id = await repo.saveExpense({ ...d, id: undefined, source: 'stock', forApartment: true })
      const at = now().toISOString()
      items.forEach(s => Object.assign(s, { level: 'ok', updatedBy: me, updatedAt: at }))
      emit('stock_items')
      return id
    },

    async history(entityId) { return clone(state.activity.filter(a => a.entityId === entityId).sort(byNewest)) },

    async activity(limit) { return clone([...state.activity].sort(byNewest).slice(0, limit)) },

    subscribe(onChange) {
      listeners.add(onChange)
      return () => { listeners.delete(onChange) }
    },

    async notify(kind, id) { notified.push({ kind, id }) },
  }
  return repo
}
