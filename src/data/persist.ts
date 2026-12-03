import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'

/** The last data each phone saw, kept for offline opens. Bump BUSTER when cached shapes change. */
export const PERSIST_KEY = 'istiraha.cache'
export const PERSIST_BUSTER = '1'
export const PERSIST_MAX_AGE = 1000 * 60 * 60 * 24 * 7

export function makePersister(storage: Storage = window.localStorage) {
  return createSyncStoragePersister({ storage, key: PERSIST_KEY, throttleTime: 250 })
}

export function clearPersisted(storage: Storage = window.localStorage) {
  storage.removeItem(PERSIST_KEY)
}
