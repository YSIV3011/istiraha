/** Deterministic PRNG for property tests (mulberry32). Test-only helper. */
export function seeded(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1))
  const pick = <T,>(xs: T[]) => xs[int(0, xs.length - 1)]
  const subset = <T,>(xs: T[], min = 1) => {
    const out = xs.filter(() => next() < 0.5)
    while (out.length < min) { const x = pick(xs); if (!out.includes(x)) out.push(x) }
    return out
  }
  return { next, int, pick, subset }
}
