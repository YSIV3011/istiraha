import type { Attendance, AttendanceStatus, ClaimResult, JoinMember, Member, NotifyKind, TableName } from './types'

export interface AuthRepo {
  groupStatus(): Promise<'empty' | 'ready'>
  /** Exactly 5 members. Throws 'already_setup' | 'need_five'. */
  setupGroup(members: { name: string; emoji: string }[]): Promise<{ inviteCode: string }>
  /** null = bad code */
  listJoinMembers(code: string): Promise<JoinMember[] | null>
  /** Sets the PIN when the member has none yet. */
  claimMember(code: string, memberId: string, pin: string): Promise<ClaimResult>
  currentMemberId(): Promise<string | null>
  signOut(): Promise<void>
}

export interface MembersRepo {
  members(): Promise<Member[]>
  updateMe(patch: { emoji?: string; stcPhone?: string | null }): Promise<void>
}

export interface AttendanceRepo {
  attendance(day: string): Promise<Attendance[]>
  /** Sets the current member's status for that attendance day. */
  setAttendance(day: string, status: AttendanceStatus, eta: string | null): Promise<void>
}

export interface CoreRepo {
  subscribe(onChange: (table: TableName) => void): () => void
  notify(kind: NotifyKind, id: string): Promise<void>
}

export interface Repo extends AuthRepo, MembersRepo, AttendanceRepo, CoreRepo {}
