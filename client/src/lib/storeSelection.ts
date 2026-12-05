// The chosen store is a per-device preference, so it lives in localStorage rather than Firestore.
const STORE_KEY = 'fearless-buyer:storeId'

// Storage can be unavailable (private browsing, blocked storage); the app then falls back to the
// first store each time.
export const readSelectedStoreId = (): string | null => {
  try {
    return window.localStorage.getItem(STORE_KEY)
  } catch {
    return null
  }
}

export const writeSelectedStoreId = (storeId: string): void => {
  try {
    window.localStorage.setItem(STORE_KEY, storeId)
  } catch {
    // Not remembered on this device; nothing else depends on it.
  }
}

export const clearSelectedStoreId = (): void => {
  try {
    window.localStorage.removeItem(STORE_KEY)
  } catch {
    // Nothing was stored.
  }
}
