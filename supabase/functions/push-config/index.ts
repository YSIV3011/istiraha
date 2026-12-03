// GET → { publicKey }: the VAPID public key the app subscribes with. Public by design.
import { json, preflight } from '../_shared/webpush.ts'

Deno.serve(req => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'GET') return json({ error: 'method' }, 405)
  return json({ publicKey: Deno.env.get('VAPID_PUBLIC_KEY') ?? null })
})
