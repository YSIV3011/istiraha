import type { Shares } from '../lib/split'
import type { Attendance, AttendanceStatus } from '../lib/attendance'
import type { StockItem, StockLevel } from '../lib/stock'
import type { Ballot, Vote } from '../lib/votes'
import type { GroupOrder, NewOrderItem, OrderItem } from '../lib/orders'
import type { AiReceipt } from '../../supabase/functions/_shared/receiptSchema'
import type { InsideJoke, Situation } from '../lib/jokes'
export type { InsideJoke, Situation }
import type { WatchDraft, WatchItem, WatchKind, WatchRating } from '../lib/watch'
export type { WatchDraft, WatchItem, WatchKind, WatchRating }
import type { Idea, IdeaDraft, Night, NightDraft, Outing, OutingDraft, Place, PlaceDraft, PlaceKind, PlaceRating, Rsvp, RsvpAnswer, RsvpKind } from '../lib/plans'
export type { Idea, IdeaDraft, Night, NightDraft, Outing, OutingDraft, Place, PlaceDraft, PlaceKind, PlaceRating, Rsvp, RsvpAnswer, RsvpKind }
export type { AiReceipt }
export type { Shares, Attendance, AttendanceStatus, StockItem, StockLevel, Ballot, Vote, GroupOrder, NewOrderItem, OrderItem }

export type Category = 'food' | 'drinks' | 'supplies' | 'cleaning' | 'maintenance' | 'outing' | 'fun' | 'other'
export const CATEGORY_LABELS: Record<Category, string> = {
  food: 'أكل', drinks: 'مشروبات وسناكس', supplies: 'أغراض الاستراحة', cleaning: 'تنظيف',
  maintenance: 'صيانة', outing: 'طلعات', fun: 'ترفيه', other: 'أخرى',
}
export const CATEGORY_EMOJI: Record<Category, string> = {
  food: '🍔', drinks: '🥤', supplies: '🧻', cleaning: '🧽', maintenance: '🔧', outing: '🚗', fun: '🎮', other: '📦',
}

export type Member = { id: string; name: string; emoji: string; stcPhone: string | null; sort: number }
export type ExpenseItem = { name: string; qty: number; priceH: number; memberIds: string[] }
export type Expense = {
  id: string; title: string; totalH: number; category: Category; payerId: string; spentAt: string
  splitMethod: 'equal' | 'custom' | 'items'; forApartment: boolean; voteId: string | null; receiptPath: string | null
  note: string; source: 'manual' | 'order' | 'stock' | 'qr' | 'ai'
  shares: Shares; items: ExpenseItem[]; createdBy: string; updatedAt: string; deletedAt: string | null
}
export type ExpenseDraft = Omit<Expense, 'id' | 'createdBy' | 'updatedAt' | 'deletedAt'> & { id?: string }
export type Transfer = { id: string; fromId: string; toId: string; amountH: number; createdAt: string; createdBy: string; deletedAt: string | null }
export type ActivityEntry = {
  id: string; at: string; actorId: string | null; entity: string; entityId: string
  action: 'create' | 'update' | 'delete' | 'restore'; before: unknown; after: unknown
}
export type JoinMember = { id: string; name: string; emoji: string; hasPin: boolean }
export type ClaimResult = 'ok' | 'bad_code' | 'bad_pin' | 'locked'
export type NotifyKind = 'expense' | 'vote' | 'transfer' | 'stock_out' | 'reminder' | 'report'
export const NOTIFY_KINDS: NotifyKind[] = ['expense', 'vote', 'transfer', 'stock_out', 'reminder', 'report']
export type TableName = string
