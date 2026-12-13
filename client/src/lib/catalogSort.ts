import { z } from 'zod'

// How each store's catalog is sorted is a per-device preference, so it lives in localStorage
// rather than Firestore. Only stores sorted A–Z are listed; every other store uses store order.
const SORT_KEY = 'fearless-buyer:alphabeticalCatalogs'
const storedIdsSchema = z.array(z.string())

// Storage can be unavailable (private browsing, blocked storage) or hold unreadable data; every
// catalog then uses store order.
export const readAlphabeticalStoreIds = (): Set<string> => {
  try {
    const parsed = storedIdsSchema.safeParse(JSON.parse(window.localStorage.getItem(SORT_KEY) ?? '[]'))
    return new Set(parsed.success ? parsed.data : [])
  } catch {
    return new Set()
  }
}

export const writeAlphabeticalStoreIds = (storeIds: Set<string>): void => {
  try {
    window.localStorage.setItem(SORT_KEY, JSON.stringify([...storeIds]))
  } catch {
    // Not remembered on this device; the choice still applies until the app reloads.
  }
}
