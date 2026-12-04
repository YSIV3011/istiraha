import type { InsideJoke, Situation, WatchDraft, WatchItem } from './types'
import type { ActivityEntry, AiReceipt, Idea, IdeaDraft, Night, NightDraft, Outing, OutingDraft, Place, PlaceDraft, RsvpAnswer, RsvpKind, Attendance, AttendanceStatus, ClaimResult, Expense, ExpenseDraft, GroupOrder, JoinMember, Member, NewOrderItem, NotifyKind, StockItem, StockLevel, TableName, Transfer, Vote } from './types'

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
  /** Every attendance row whose day is in the month ("2026-11"). */
  attendanceMonth(month: string): Promise<Attendance[]>
  /** Sets the current member's status for that attendance day. */
  setAttendance(day: string, status: AttendanceStatus, eta: string | null): Promise<void>
}

export interface ExpensesRepo {
  /** Live expenses, newest first. */
  expenses(): Promise<Expense[]>
  /** Deleted in the last 30 days, most recently deleted first. */
  trash(): Promise<Expense[]>
  /** Creates (no id) or updates. Throws 'shares_mismatch' | 'not_found' | 'bad_vote' (vote not approved) | 'vote_used' (linked to another expense). Returns the id. */
  saveExpense(d: ExpenseDraft): Promise<string>
  /** Stores a receipt photo; returns its path for ExpenseDraft.receiptPath. */
  uploadReceipt(b: Blob): Promise<string>
  /** A short-lived link to show a stored receipt photo. */
  receiptUrl(path: string): Promise<string>
  /** Reads a receipt photo's line items with the free AI tier. Never throws: 'quota' when today's free uses are gone. */
  scanReceiptAI(b: Blob): Promise<AiReceipt | 'quota' | 'failed'>
  /** Soft delete. Throws 'not_found' if already gone. */
  deleteExpense(id: string): Promise<void>
  /** Throws 'not_found' (not deleted) | 'too_old' (deleted 30+ days ago). */
  restoreExpense(id: string): Promise<void>
  /** Every change to one thing, newest first. */
  history(entityId: string): Promise<ActivityEntry[]>
  /** Latest changes across the app, newest first. */
  activity(limit: number): Promise<ActivityEntry[]>
  /** Changes to one kind of thing between two instants (from inclusive, to exclusive), oldest first. */
  activityBetween(entity: string, fromIso: string, toIso: string): Promise<ActivityEntry[]>
}

export interface TransfersRepo {
  /** Live transfers, newest first. */
  transfers(): Promise<Transfer[]>
  /** Counts the moment the sender records it. Throws 'bad_transfer' for a zero amount or a self transfer. */
  addTransfer(fromId: string, toId: string, amountH: number): Promise<string>
  /** Undo. Throws 'not_found' if already undone. */
  deleteTransfer(id: string): Promise<void>
}

export interface StockRepo {
  /** Live items in list order. */
  stock(): Promise<StockItem[]>
  /** Records who changed it and when. Throws 'not_found'. */
  setStockLevel(id: string, level: StockLevel): Promise<void>
  /** Throws 'bad_name' unless 1–40 characters. */
  addStockItem(name: string, emoji: string): Promise<void>
  removeStockItem(id: string): Promise<void>
  /** One transaction: saves the expense (always source 'stock', for the apartment) and puts the items back to 'ok'. Returns the expense id. */
  buyStock(itemIds: string[], d: ExpenseDraft): Promise<string>
}

export interface VotesRepo {
  /** Newest first, with every ballot. */
  votes(): Promise<Vote[]>
  /** Also casts the requester's yes. Throws 'bad_title' | 'bad_amount'. */
  createVote(d: { title: string; estH: number; reason: string; link: string | null }): Promise<string>
  /** One ballot per member, changeable while open. Throws 'closed' once decided or expired. */
  castBallot(voteId: string, choice: boolean): Promise<void>
}

export interface OrdersRepo {
  /** Newest first, each with its items in the order they were added. */
  orders(): Promise<GroupOrder[]>
  startOrder(place: string): Promise<string>
  /** Throws closed when the order was closed meanwhile, bad_item for a bad name, price, quantity or members. */
  addOrderItem(orderId: string, i: NewOrderItem): Promise<void>
  /** The member who added it or who started the order. */
  removeOrderItem(id: string): Promise<void>
  /** Starter only (forbidden). Throws items_changed when d.items no longer match the order. Returns the expense id. */
  closeOrder(orderId: string, d: ExpenseDraft): Promise<string>
}

export interface PlansRepo {
  /** Every night-in, earliest first, each with its RSVPs. */
  nights(): Promise<Night[]>
  /** Creates (no id) or updates. Throws 'bad_time' | 'bad_text'. Moving the time re-arms the reminders. Returns the id. */
  saveNight(d: NightDraft): Promise<string>
  /** Every outing, earliest first, each with its RSVPs. */
  outings(): Promise<Outing[]>
  /** Creates (no id) or updates. Throws 'bad_title' | 'bad_time' | 'bad_text'. Returns the id. */
  saveOuting(d: OutingDraft): Promise<string>
  /** My answer; answering again replaces it. Throws 'not_found'. */
  rsvp(kind: RsvpKind, refId: string, answer: RsvpAnswer): Promise<void>
  /** Every idea, oldest first, with who upvoted it. */
  ideas(): Promise<Idea[]>
  /** Throws 'bad_title' | 'bad_cost'. Returns the id. */
  addIdea(d: IdeaDraft): Promise<string>
  /** Adds my upvote, or takes it back. Throws 'promoted' once it became an outing. */
  toggleIdeaVote(id: string): Promise<void>
  /** One transaction: a new outing from the idea, linked both ways. Throws 'promoted' | 'bad_time'. Returns the outing id. */
  promoteIdea(id: string, startsAt: string): Promise<string>
  /** Every place, oldest first, with its ratings. */
  places(): Promise<Place[]>
  /** Creates (no id) or updates. Throws 'bad_name' | 'bad_kind' | 'bad_text'. Returns the id. */
  savePlace(d: PlaceDraft): Promise<string>
  /** Moves it to "جربناها". */
  markVisited(id: string): Promise<void>
  /** My 1–5 stars and one line; again replaces it. Throws 'not_visited' | 'bad_stars'. */
  ratePlace(id: string, stars: number, review: string): Promise<void>
}

export interface WatchRepo {
  /** Everything on the list, oldest first, with votes and ratings. */
  watchItems(): Promise<WatchItem[]>
  /** Throws 'bad_title' | 'bad_kind'. Returns the id. */
  addWatchItem(d: WatchDraft): Promise<string>
  /** Adds my vote, or takes it back. Throws 'watched' once it was watched. */
  toggleWatchVote(id: string): Promise<void>
  /** Moves it to the watched list; calling it again changes nothing. */
  markWatched(id: string): Promise<void>
  /** My 1–5 stars; again replaces it. Throws 'not_watched' | 'bad_stars'. */
  rateWatch(id: string, stars: number): Promise<void>
}

export interface InsideJokesRepo {
  /** The group's own lines, oldest first. */
  insideJokes(): Promise<InsideJoke[]>
  /** Throws 'bad_text' (1–200 characters) | 'bad_situation'. Returns the id. */
  addInsideJoke(situation: Situation, text: string): Promise<string>
  /** Any member can remove any of them. */
  removeInsideJoke(id: string): Promise<void>
}

export interface PushRepo {
  /** The VAPID public key to subscribe with; null until push is set up on the server. */
  pushPublicKey(): Promise<string | null>
  savePushSubscription(s: PushSubscriptionJSON): Promise<void>
  /** My settings per kind; every kind defaults to on. */
  prefs(): Promise<Record<NotifyKind, boolean>>
  setPref(k: NotifyKind, on: boolean): Promise<void>
}

export interface CoreRepo {
  subscribe(onChange: (table: TableName) => void): () => void
  /** Asks the server to push this event to whoever should get it. Never throws: a failed push must not block the user. */
  notify(kind: NotifyKind, id: string): Promise<void>
}

export interface Repo extends AuthRepo, MembersRepo, AttendanceRepo, ExpensesRepo, TransfersRepo, StockRepo, VotesRepo, OrdersRepo, PlansRepo, WatchRepo, InsideJokesRepo, PushRepo, CoreRepo {}
