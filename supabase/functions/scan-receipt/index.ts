// POST { image: base64, mime } with the member's session token → the receipt's items, read by a free-tier Gemini model.
// The Gemini key stays here as a Supabase secret; the phone never sees it.
import { callerMemberId, json, preflight } from '../_shared/http.ts'
import { normalizeAiReceipt, RAW_RECEIPT_SCHEMA, RECEIPT_PROMPT } from '../_shared/receiptSchema.ts'

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MIMES = ['image/jpeg', 'image/png', 'image/webp']

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  if (!(await callerMemberId(req))) return json({ error: 'not_member' }, 403)

  let body: { image?: unknown; mime?: unknown }
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  const image = typeof body.image === 'string' ? body.image : ''
  const mime = typeof body.mime === 'string' && MIMES.includes(body.mime) ? body.mime : 'image/jpeg'
  if (!image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image) || image.length * 0.75 > MAX_IMAGE_BYTES) return json({ error: 'bad_request' }, 400)

  const key = Deno.env.get('GEMINI_API_KEY')
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-lite-latest'
  if (!key) return json({ error: 'failed', reason: 'not_configured' })

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: RECEIPT_PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: RAW_RECEIPT_SCHEMA, temperature: 0 },
      }),
      signal: AbortSignal.timeout(45_000),
    })
    if (res.status === 429) return json({ error: 'quota' })
    if (!res.ok) {
      console.error('gemini failed', res.status)
      return json({ error: 'failed' })
    }
    const out = await res.json()
    const text = out?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => typeof p.text === 'string')?.text
    const receipt = normalizeAiReceipt(text ? JSON.parse(text) : null)
    return receipt ? json(receipt) : json({ error: 'failed' })
  } catch (e) {
    console.error('gemini error', String(e))
    return json({ error: 'failed' })
  }
})
