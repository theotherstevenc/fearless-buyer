import { act, renderHook } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useStores } from './useStores'

type Listener = (snapshot: unknown) => void

vi.mock('firebase/firestore', () => ({ onSnapshot: vi.fn() }))
vi.mock('../services/groceries', () => ({ householdRef: 'household', storesRef: 'stores' }))

const listeners = new Map<string, Listener>()
const metadata = { fromCache: false, hasPendingWrites: false }
const docSnapshot = (data: unknown) => ({ exists: () => data !== undefined, data: () => data, metadata })
const storesSnapshot = (rows: Record<string, unknown>) => ({
  docs: Object.entries(rows).map(([id, data]) => ({ id, data: () => data, ref: { path: `stores/${id}` } })),
  metadata,
})

beforeEach(() => {
  listeners.clear()
  vi.mocked(onSnapshot).mockReset()
  vi.mocked(onSnapshot).mockImplementation(((ref: string, _options: unknown, next: Listener) => {
    listeners.set(ref, next)
    return vi.fn()
  }) as unknown as typeof onSnapshot)
})

describe('useStores', () => {
  it('lists valid stores in store order once membership is confirmed', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useStores('buyer-one'))
    act(() =>
      listeners.get('stores')?.(
        storesSnapshot({
          target: { name: 'Target', sortOrder: 1, sectionCount: 0 },
          'trader-joes': { name: "Trader Joe's", sortOrder: 0, sectionCount: 12 },
          broken: { name: '', sortOrder: 2, sectionCount: 0 },
        }),
      ),
    )
    expect(result.current.stores).toBeNull()

    act(() => listeners.get('household')?.(docSnapshot({ memberUids: ['buyer-one'] })))

    expect(result.current).toMatchObject({ isLoading: false, isFromCache: false, error: null })
    expect(result.current.stores?.map((store) => store.id)).toEqual(['trader-joes', 'target'])
    log.mockRestore()
  })

  it('fails when the user is not a household member', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useStores('outsider'))
    act(() => {
      listeners.get('household')?.(docSnapshot({ memberUids: ['buyer-one'] }))
      listeners.get('stores')?.(storesSnapshot({}))
    })

    expect(result.current.stores).toBeNull()
    expect(result.current.error).toBe('Your account is not a household member.')
    log.mockRestore()
  })
})
