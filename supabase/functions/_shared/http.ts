// Deno only (Edge Functions): CORS, JSON replies, and "who is calling" for functions that check the caller themselves.
import { createClient } from 'npm:@supabase/supabase-js@2'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

export const preflight = () => new Response(null, { status: 204, headers: cors })

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** The calling member's id, asked of the database with the caller's own token; null for anyone else. */
export async function callerMemberId(req: Request): Promise<string | null> {
  const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data, error } = await caller.rpc('current_member_id')
  return error || !data ? null : (data as string)
}
