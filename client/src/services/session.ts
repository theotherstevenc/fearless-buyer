import { signOut } from 'firebase/auth'
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore'

import { auth, db } from '../lib/firebase'
import { reportError } from '../lib/reportError'
import { clearSelectedStoreId } from '../lib/storeSelection'

const PENDING_WRITES_TIMEOUT_MS = 5000

const syncsWithin = (timeoutMs: number): Promise<boolean> =>
  Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ])

/**
 * Signs out and, when every change from this device has reached the server, clears the
 * on-device Firestore cache so the next person on a shared device cannot read it.
 * Offline, or if changes have not synced in time, the cache is kept so no change is lost.
 */
export const signOutOfDevice = async (isOnline: boolean): Promise<void> => {
  // Pending writes must sync while still signed in; afterwards the server would reject them.
  const isSynced = isOnline && (await syncsWithin(PENDING_WRITES_TIMEOUT_MS))
  await signOut(auth)
  if (!isSynced) return
  clearSelectedStoreId()
  try {
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch (error) {
    // Another open tab keeps the cache in use; it is cleared on a later sign-out instead.
    reportError('Could not clear the on-device cache', error)
  }
  // The terminated Firestore instance cannot be reused, so start fresh.
  window.location.reload()
}
