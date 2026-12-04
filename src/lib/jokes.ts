/** The joke library: built-in lines (src/content/jokes.json) plus the group's own inside jokes from the database. */

export const SITUATIONS = [
  'dashboard', 'empty_expenses', 'empty_stock', 'empty_plans', 'empty_watch', 'loading', 'error', 'offline',
  'expense_added', 'big_expense', 'no_vote_buy', 'settled', 'big_debt', 'stock_out', 'vote_rejected', 'nobody_tonight',
  'award_karim', 'award_madyoon', 'award_hader', 'award_ghayeb', 'award_yikhallis', 'award_abta', 'award_talab',
] as const
export type Situation = (typeof SITUATIONS)[number]
export type JokeVars = { name?: string; amount?: string; item?: string }
export type InsideJoke = { id: string; situation: Situation; text: string; addedBy: string; createdAt: string }

export const INSIDE_JOKE_MAX = 200

/** Where each situation shows up, in words the screen can use. */
export const SITUATION_LABEL: Record<Situation, string> = {
  dashboard: 'الرئيسية', empty_expenses: 'ما فيه مصاريف', empty_stock: 'قائمة أغراض فاضية', empty_plans: 'ما فيه خطط',
  empty_watch: 'وش نشوف فاضية', loading: 'وهو يحمّل', error: 'لما يصير خطأ', offline: 'لما يفصل النت',
  expense_added: 'بعد تسجيل مصروف', big_expense: 'مصروف كبير', no_vote_buy: 'شراء بدون تصويت', settled: 'بعد السداد',
  big_debt: 'أكبر مديون', stock_out: 'غرض خلص', vote_rejected: 'تصويت انرفض', nobody_tonight: 'محد جاي الليلة',
  award_karim: 'جائزة الكريم', award_madyoon: 'جائزة المديون', award_hader: 'جائزة الحاضر الدائم', award_ghayeb: 'جائزة الغايب',
  award_yikhallis: 'جائزة يخلّص ولا يشتري', award_abta: 'جائزة أبطأ واحد يسدد', award_talab: 'جائزة أكثر واحد يطلب تصويت',
}

/** Used only when no line in the pool can be filled in. No placeholders here. */
export const FALLBACK: Record<Situation, string> = {
  dashboard: 'سجّل مصاريفك وخل الحسابات واضحة.', empty_expenses: 'ما فيه مصاريف للحين.', empty_stock: 'القائمة فاضية.',
  empty_plans: 'ما فيه خطة للحين.', empty_watch: 'القائمة فاضية.', loading: 'لحظة…', error: 'صار خطأ، جرّب مرة ثانية.',
  offline: 'مافي نت — هذي آخر بيانات', expense_added: 'انسجل ✓', big_expense: 'مصروف كبير ✓', no_vote_buy: 'انسجل بدون تصويت.',
  settled: 'انسجل التحويل ✓', big_debt: 'عليك ديون، سددها.', stock_out: 'فيه غرض خلص.', vote_rejected: 'انرفض التصويت.',
  nobody_tonight: 'محد جاي الليلة.', award_karim: 'الكريم.', award_madyoon: 'المديون.', award_hader: 'الحاضر الدائم.',
  award_ghayeb: 'الغايب.', award_yikhallis: 'يخلّص ولا يشتري.', award_abta: 'أبطأ واحد يسدد.', award_talab: 'أكثر واحد يطلب تصويت.',
}

const PLACEHOLDER = /\{([^{}]*)\}/g

/** Every {placeholder} in the line has a value in vars. */
const fillable = (line: string, vars: JokeVars) =>
  [...line.matchAll(PLACEHOLDER)].every(m => (m[1] === 'name' || m[1] === 'amount' || m[1] === 'item') && !!vars[m[1]])

/** A random line for the situation with its blanks filled; lines that need a missing value are skipped. */
export function pickJoke(s: Situation, vars: JokeVars, pool: Record<Situation, string[]>, rand: () => number = Math.random): string {
  const usable = (pool[s] ?? []).filter(l => fillable(l, vars))
  if (usable.length === 0) return FALLBACK[s]
  const line = usable[Math.min(usable.length - 1, Math.floor(rand() * usable.length))]
  return line.replace(PLACEHOLDER, (_, key: 'name' | 'amount' | 'item') => vars[key]!)
}

export function mergePools(builtIn: Record<Situation, string[]>, inside: { situation: Situation; text: string }[]): Record<Situation, string[]> {
  const out = Object.fromEntries(SITUATIONS.map(s => [s, [...(builtIn[s] ?? [])]])) as Record<Situation, string[]>
  for (const j of inside) if (out[j.situation] && j.text.trim()) out[j.situation].push(j.text.trim())
  return out
}
