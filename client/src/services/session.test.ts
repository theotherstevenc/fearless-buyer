import { signOut } from 'firebase/auth'
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { signOutOfDevice } from './session'

vi.mock('firebase/auth', () => ({ signOut: vi.fn() }))
vi.mock('firebase/firestore', () => ({
  clearIndexedDbPersistence: vi.fn(),
  terminate: vi.fn(),
  waitForPendingWrites: vi.fn(),
}))
vi.mock('../lib/firebase', () => ({ auth: {}, db: {} }))

const reload = vi.fn()

beforeEach(() => {
  vi.stubGlobal('location', { reload })
  vi.mocked(signOut).mockResolvedValue(undefined)
  vi.mocked(terminate).mockResolvedValue(undefined)
  vi.mocked(clearIndexedDbPersistence).mockResolvedValue(undefined)
  vi.mocked(waitForPendingWrites).mockResolvedValue(undefined)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('signOutOfDevice', () => {
  it('clears the on-device cache once changes have synced', async () => {
    await signOutOfDevice(true)

    expect(signOut).toHaveBeenCalledOnce()
    expect(terminate).toHaveBeenCalledOnce()
    expect(clearIndexedDbPersistence).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
  })

  it('keeps the cache while offline so unsynced changes are not lost', async () => {
    await signOutOfDevice(false)

    expect(waitForPendingWrites).not.toHaveBeenCalled()
    expect(signOut).toHaveBeenCalledOnce()
    expect(clearIndexedDbPersistence).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('keeps the cache when changes do not sync in time', async () => {
    vi.useFakeTimers()
    vi.mocked(waitForPendingWrites).mockReturnValue(new Promise(() => {}))
    const result = signOutOfDevice(true)
    await vi.runAllTimersAsync()
    await result

    expect(signOut).toHaveBeenCalledOnce()
    expect(clearIndexedDbPersistence).not.toHaveBeenCalled()
  })

  it('still signs out and reloads when another tab keeps the cache in use', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(clearIndexedDbPersistence).mockRejectedValue(new Error('failed-precondition'))
    await signOutOfDevice(true)

    expect(signOut).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})
