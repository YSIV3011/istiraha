/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] }

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

/** The payload send-push builds (supabase/functions/_shared/recipients.ts → messageFor). */
type PushMessage = { title?: string; body?: string; url?: string; tag?: string }

/** Only in-app screens: '#/…'. Anything else opens the home screen. */
const safeHash = (url: unknown) => (typeof url === 'string' && url.startsWith('#/') ? url : '#/')

self.addEventListener('push', event => {
  let msg: PushMessage = {}
  try {
    msg = event.data?.json() ?? {}
  } catch {
    msg = { body: event.data?.text() }
  }
  event.waitUntil(self.registration.showNotification(msg.title || 'استراحة', {
    body: msg.body ?? '',
    tag: msg.tag,
    data: { url: safeHash(msg.url) },
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const hash = safeHash((event.notification.data as { url?: unknown } | null)?.url)
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const client = open.find(c => c.url.startsWith(self.registration.scope))
    if (client) {
      // The app moves to the screen itself (listenForPushClicks): a hash change, no reload.
      client.postMessage({ type: 'open', url: hash })
      await client.focus()
      return
    }
    await self.clients.openWindow(new URL(hash, self.registration.scope).href)
  })())
})
