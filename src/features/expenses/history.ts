import { CATEGORY_LABELS, type ActivityEntry, type Expense } from '../../data/types'

export type Change =
  | { label: string; kind: 'money'; from: number; to: number }
  | { label: string; kind: 'text'; from: string; to: string }
  | { label: string; kind: 'note'; to: string }

export const VERB: Record<ActivityEntry['action'], string> = { create: 'سجّلها', update: 'عدّلها', delete: 'حذفها', restore: 'رجّعها' }

const sameShares = (a: Expense['shares'], b: Expense['shares']) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v)

/** What an edit changed, in words a person reads in the timeline. */
export function expenseChanges(before: Expense, after: Expense, nameOf: (id: string) => string): Change[] {
  const out: Change[] = []
  if (before.totalH !== after.totalH) out.push({ label: 'المبلغ', kind: 'money', from: before.totalH, to: after.totalH })
  if (before.title !== after.title) out.push({ label: 'العنوان', kind: 'text', from: before.title, to: after.title })
  if (before.payerId !== after.payerId) out.push({ label: 'اللي دفع', kind: 'text', from: nameOf(before.payerId), to: nameOf(after.payerId) })
  if (before.category !== after.category) out.push({ label: 'التصنيف', kind: 'text', from: CATEGORY_LABELS[before.category], to: CATEGORY_LABELS[after.category] })
  if (!sameShares(before.shares, after.shares)) {
    const nb = Object.keys(before.shares).length
    const na = Object.keys(after.shares).length
    if (nb !== na) out.push({ label: 'التقسيم', kind: 'text', from: `على ${nb}`, to: `على ${na}` })
    else out.push({ label: 'التقسيم', kind: 'note', to: 'تغيّرت المبالغ' })
  }
  if (before.forApartment !== after.forApartment) out.push({ label: 'للاستراحة كلها', kind: 'note', to: after.forApartment ? 'صارت للاستراحة' : 'ما عادت للاستراحة' })
  if (before.note !== after.note) out.push({ label: 'الملاحظة', kind: 'note', to: after.note ? `«${after.note}»` : 'انشالت' })
  return out
}
