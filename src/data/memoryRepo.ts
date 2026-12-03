import type { Repo } from './repo'
import type { Attendance, ClaimResult, Member, NotifyKind, TableName } from './types'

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
}

export type MemoryRepo = Repo & { state: MemoryState; notified: { kind: NotifyKind; id: string }[]; emit(table: TableName): void }

let seq = 0
export const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`
const normCode = (c: string) => c.trim().toUpperCase()

export function createMemoryRepo(opts: { now?: () => Date; seed?: 'demo' | 'empty' } = {}): MemoryRepo {
  const now = opts.now ?? (() => new Date())
  const listeners = new Set<(t: TableName) => void>()
  const state: MemoryState = { setupDone: false, inviteCode: '', members: [], meId: null, attendance: [] }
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

    subscribe(onChange) {
      listeners.add(onChange)
      return () => { listeners.delete(onChange) }
    },

    async notify(kind, id) { notified.push({ kind, id }) },
  }
  return repo
}
