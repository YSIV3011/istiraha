// Deno only (Edge Functions). Sends Web Push messages with the VAPID keys stored as Supabase secrets.
// Uses npm:web-push; if it can't load in the edge runtime, falls back to jsr:@negrel/webpush (WebCrypto).
import { vapidToJwk, type PushMessage } from './recipients.ts'

export type Subscription = { endpoint: string; p256dh: string; auth: string }
export type SendResult = 'ok' | 'gone' | 'error'
type Sender = (sub: Subscription, msg: PushMessage) => Promise<SendResult>

const statusOf = (e: unknown): number | undefined => {
  const x = e as { statusCode?: number; status?: number; response?: { status?: number } }
  return x?.statusCode ?? x?.status ?? x?.response?.status
}
const verdict = (e: unknown): SendResult => {
  const s = statusOf(e)
  return s === 404 || s === 410 ? 'gone' : 'error'
}

let sender: Promise<Sender> | null = null

async function makeSender(publicKey: string, privateKey: string, subject: string): Promise<Sender> {
  try {
    const webpush = (await import('npm:web-push@3.6.7')).default
    webpush.setVapidDetails(subject, publicKey, privateKey)
    return async (sub, msg) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(msg),
          { TTL: 86_400, urgency: 'high', topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) })
        return 'ok'
      } catch (e) {
        console.error('web-push send failed', statusOf(e))
        return verdict(e)
      }
    }
  } catch (e) {
    console.warn('npm:web-push unavailable, using jsr:@negrel/webpush', String(e))
  }
  const wp = await import('jsr:@negrel/webpush')
  const vapidKeys = await wp.importVapidKeys(vapidToJwk(publicKey, privateKey), { extractable: false })
  const server = await wp.ApplicationServer.new({ contactInformation: subject, vapidKeys })
  return async (sub, msg) => {
    try {
      await server.subscribe({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } })
        .pushTextMessage(JSON.stringify(msg), { ttl: 86_400, urgency: wp.Urgency?.High ?? 'high' })
      return 'ok'
    } catch (e) {
      const gone = (e as { isGone?: () => boolean })?.isGone?.()
      console.error('negrel send failed', statusOf(e))
      return gone ? 'gone' : verdict(e)
    }
  }
}

/** Reads VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT once. Returns null when push isn't set up yet. */
export function getSender(): Promise<Sender> | null {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT')
  if (!pub || !priv || !subject) return null
  sender ??= makeSender(pub, priv, subject).catch(e => { sender = null; throw e })
  return sender
}

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

export const preflight = () => new Response(null, { status: 204, headers: cors })

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
