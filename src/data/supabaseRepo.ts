import type { SupabaseClient } from '@supabase/supabase-js'
import type { Repo } from './repo'
import type { Attendance, AttendanceStatus, ClaimResult, JoinMember, Member } from './types'

/** Supabase-backed Repo. Every write is an RPC; reads go through row-level security. */

export class RepoError extends Error {
  code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

/** Postgres `raise exception 'code'` arrives as error.message = 'code'. */
export function rpcError(e: { message?: string } | null): RepoError {
  return new RepoError(e?.message?.trim() || 'failed')
}

type MemberRow = { id: string; name: string; emoji: string; stc_phone: string | null; sort: number }
export const toMember = (r: MemberRow): Member => ({ id: r.id, name: r.name, emoji: r.emoji, stcPhone: r.stc_phone, sort: r.sort })

type AttendanceRow = { member_id: string; day: string; status: AttendanceStatus; eta: string | null }
const toAttendance = (r: AttendanceRow): Attendance => ({ memberId: r.member_id, day: r.day, status: r.status, eta: r.eta })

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

    async setAttendance(day, status, eta) {
      await rpc('set_attendance', { p_day: day, p_status: status, p_eta: eta })
    },

    subscribe(onChange) {
      const ch = sb.channel('istiraha-db')
        .on('postgres_changes', { event: '*', schema: 'public' }, payload => onChange(payload.table))
        .subscribe()
      return () => { void sb.removeChannel(ch) }
    },

    async notify() {
      // Wired to the send-push Edge Function in Task 15.
    },
  }
}
