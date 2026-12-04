import builtIn from '../content/jokes.json'
import { FALLBACK, mergePools, pickJoke, SITUATIONS, type Situation } from './jokes'

const pool = builtIn as Record<Situation, string[]>
const empty = Object.fromEntries(SITUATIONS.map(s => [s, []])) as unknown as Record<Situation, string[]>

it('pickJoke skips lines that need a variable it was not given', () => {
  const p = { ...empty, big_debt: ['{name} عليه {amount}', 'بدون أسماء'] }
  for (let i = 0; i < 10; i++) expect(pickJoke('big_debt', { amount: '50 ر.س' }, p, () => i / 10)).toBe('بدون أسماء')
  expect(pickJoke('big_debt', { name: 'س', amount: '5' }, p, () => 0)).toBe('س عليه 5')
})

it('pickJoke never returns a raw placeholder, even when every line needs one', () => {
  const p = { ...empty, stock_out: ['{item} خلص', '{name} خلّص {item}', 'غلط {foo}'] }
  const out = pickJoke('stock_out', {}, p, () => 0.5)
  expect(out).toBe(FALLBACK.stock_out)
  expect(out).not.toMatch(/\{\w*\}/)
  for (const s of SITUATIONS) expect(pickJoke(s, {}, pool, () => 0.99)).not.toMatch(/\{\w*\}/)
})

it('pickJoke treats replacement text literally', () => {
  const p = { ...empty, settled: ['سددت {name}'] }
  expect(pickJoke('settled', { name: '$& و {amount}' }, p, () => 0)).toBe('سددت $& و {amount}')
})

it('mergePools adds the inside jokes to their situation and ignores unknown ones', () => {
  const merged = mergePools(pool, [{ situation: 'dashboard', text: 'نكتة داخلية' }, { situation: 'nope' as Situation, text: 'x' }])
  expect(merged.dashboard).toContain('نكتة داخلية')
  expect(merged.dashboard).toHaveLength(pool.dashboard.length + 1)
  expect(pool.dashboard).not.toContain('نكتة داخلية')
})

describe('the built-in library', () => {
  const lines = SITUATIONS.flatMap(s => pool[s] ?? [])

  it('has at least 6 lines for every situation and 200 in all', () => {
    for (const s of SITUATIONS) expect(pool[s]?.length ?? 0, s).toBeGreaterThanOrEqual(6)
    expect(Object.keys(pool).sort()).toEqual([...SITUATIONS].sort())
    expect(lines.length).toBeGreaterThanOrEqual(200)
    expect(new Set(lines).size).toBe(lines.length)
  })

  it('uses only the {name}, {amount} and {item} placeholders', () => {
    for (const l of lines) for (const m of l.matchAll(/\{([^}]*)\}/g)) expect(['name', 'amount', 'item'], l).toContain(m[1])
    for (const l of lines) expect(l.replace(/\{(name|amount|item)\}/g, ''), l).not.toMatch(/[{}]/)
  })

  it('stays away from the banned topics', () => {
    const banned = ['أمك', 'أبوك', 'أهلك', 'قبيلة', 'قبيلتك', 'دين', 'صلاة', 'شكلك', 'وجهك', 'راتبك', 'وظيفتك']
    // Whole words, with the common prefixes (ال، و، ب، ل، ف): "بعدين" (later) is fine, "الدين" is not.
    const prefixes = ['', 'ال', 'و', 'وال', 'ب', 'بال', 'ل', 'لل', 'ف', 'فال']
    const hit = (l: string) => l.split(/[^\p{L}]+/u).find(t => banned.some(w => prefixes.some(p => t === p + w)))
    for (const l of lines) expect(hit(l), l).toBeUndefined()
    expect(hit('ما عليك الا الدين')).toBe('الدين')
    expect(hit('أحاسبك بعدين')).toBeUndefined()
  })
})
