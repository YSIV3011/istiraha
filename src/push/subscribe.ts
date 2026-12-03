import type { Repo } from '../data/repo'

/** granted: this phone is subscribed. unavailable: the server has no push keys yet. */
export type PushResult = 'granted' | 'denied' | 'unsupported' | 'unavailable'

/** Base64url VAPID public key → the raw bytes PushManager.subscribe wants. */
export function keyToBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export function pushSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in globalThis && 'Notification' in globalThis
}

/** iPhone only allows push from the app added to the home screen. */
export function isStandalone(): boolean {
  const media = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches
  return media || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function permission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

/**
 * Call from a tap: iPhone only shows the permission prompt in response to one.
 * Asks first, then subscribes this phone and saves the subscription for the signed-in member.
 */
export async function enablePush(repo: Repo): Promise<PushResult> {
  if (!pushSupported()) return 'unsupported'
  const answer = await Notification.requestPermission()
  if (answer !== 'granted') return 'denied'
  const key = await repo.pushPublicKey().catch(() => null)
  if (!key) return 'unavailable'
  // `ready` never settles when no service worker is registered (dev builds), hence the timeout.
  const reg = await withTimeout(navigator.serviceWorker.ready, 10_000)
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key) }))
  await repo.savePushSubscription(sub.toJSON())
  return 'granted'
}

/** Best effort, on sign-out: stop this phone's subscription. The server forgets it in release_device anyway. */
export async function disablePush(): Promise<void> {
  try {
    if (!pushSupported()) return
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    await sub?.unsubscribe()
  } catch {
    // Nothing to do: a stale subscription is deleted by the server the first time a push to it fails.
  }
}

/** A tapped notification asks the open app to go to its screen (see sw.ts). */
export function listenForPushClicks(): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {}
  const onMessage = (e: MessageEvent) => {
    const url = (e.data as { type?: string; url?: unknown } | null)?.url
    if ((e.data as { type?: string } | null)?.type === 'open' && typeof url === 'string' && url.startsWith('#/')) location.hash = url.slice(1)
  }
  navigator.serviceWorker.addEventListener('message', onMessage)
  return () => navigator.serviceWorker.removeEventListener('message', onMessage)
}
