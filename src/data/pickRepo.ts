import type { Repo } from './repo'
import { createMemoryRepo } from './memoryRepo'
import { makeSupabase } from './supabaseClient'
import { createSupabaseRepo } from './supabaseRepo'

type Env = { VITE_DATA?: string; VITE_SUPABASE_URL?: string; VITE_SUPABASE_KEY?: string }

/** True when the build talks to a real backend (so its data is worth caching for offline opens). */
export const isLive = (env: Env) => env.VITE_DATA !== 'memory' && !!env.VITE_SUPABASE_URL && !!env.VITE_SUPABASE_KEY

/** Production uses Supabase; tests, e2e and local demo (VITE_DATA=memory or no keys) use the in-memory repo. */
export function pickRepo(env: Env): Repo {
  if (!isLive(env)) {
    if (!import.meta.env.DEV) return createMemoryRepo({ seed: 'demo' })
    // Dev server only (stripped from builds): one shared demo repo, so the e2e tests can act as the other four members.
    // (Strict Mode runs the App's state initializer twice; both calls must get the same repo.)
    const g = globalThis as { __demoRepo?: Repo }
    return (g.__demoRepo ??= createMemoryRepo({ seed: 'demo' }))
  }
  return createSupabaseRepo(makeSupabase(env.VITE_SUPABASE_URL!, env.VITE_SUPABASE_KEY!))
}
