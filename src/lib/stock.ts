export type StockLevel = 'ok' | 'low' | 'out'

export type StockItem = {
  id: string; name: string; emoji: string; level: StockLevel; sort: number; updatedBy: string | null; updatedAt: string
}

export const LEVEL_LABEL: Record<StockLevel, string> = { ok: 'متوفر', low: 'قليل', out: 'خلص' }

/** One tap: متوفر → قليل → خلص → متوفر. */
export function nextLevel(l: StockLevel): StockLevel {
  return l === 'ok' ? 'low' : l === 'low' ? 'out' : 'ok'
}

/** The shopping list: everything قليل or خلص, خلص first. */
export function shoppingList(items: StockItem[]): StockItem[] {
  return items.filter(i => i.level !== 'ok').sort((a, b) => (a.level === b.level ? a.sort - b.sort : a.level === 'out' ? -1 : 1))
}

/** The starting list (the migration seeds the same twelve). */
export const SEED_STOCK: { name: string; emoji: string }[] = [
  { name: 'ماي', emoji: '💧' }, { name: 'شاهي', emoji: '🫖' }, { name: 'قهوة', emoji: '☕' }, { name: 'سكر', emoji: '🍬' },
  { name: 'حليب', emoji: '🥛' }, { name: 'مشروبات غازية', emoji: '🥤' }, { name: 'سناكس', emoji: '🍿' }, { name: 'مناديل', emoji: '🧻' },
  { name: 'أكياس زبالة', emoji: '🗑️' }, { name: 'صابون مواعين', emoji: '🧼' }, { name: 'كاسات وصحون ورق', emoji: '🥡' }, { name: 'ثلج', emoji: '🧊' },
]
