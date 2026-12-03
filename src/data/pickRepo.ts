import type { Repo } from './repo'
import { createMemoryRepo } from './memoryRepo'
import { makeSupabase } from './supabaseClient'
import { createSupabaseRepo } from './supabaseRepo'

/** Production uses Supabase; tests, e2e and local demo (VITE_DATA=memory or no keys) use the in-memory repo. */
export function pickRepo(env: { VITE_DATA?: string; VITE_SUPABASE_URL?: string; VITE_SUPABASE_KEY?: string }): Repo {
  if (env.VITE_DATA === 'memory' || !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_KEY) return createMemoryRepo({ seed: 'demo' })
  return createSupabaseRepo(makeSupabase(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_KEY))
}
