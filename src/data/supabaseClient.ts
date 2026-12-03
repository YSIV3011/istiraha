import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export function makeSupabase(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'istiraha-auth', detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 5 } },
  })
}
