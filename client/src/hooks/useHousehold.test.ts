import { act, renderHook } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useHousehold } from './useHousehold'

type Listener = (snapshot: unknown) => void

vi.mock('firebase/firestore', () => ({ onSnapshot: vi.fn() }))
vi.mock('../services/groceries', () => ({
  householdRef: 'household',
  sectionsRef: 'sections',
  catalogRef: 'catalog',
  listRef: 'list',
  orderRef: 'order',
}))

const listeners = new Map<string, Listener>()
const errorListeners = new Map<string, (error: unknown) => void>()
const metadata = { fromCache: false, hasPendingWrites: false }

const docSnapshot = (data: unknown) => ({ exists: () => data !== undefined, data: () => data, metadata })
const querySnapshot = (rows: Record<string, unknown>, path: string) => ({
  docs: Object.entries(rows).map(([id, data]) => ({ id, data: () => data, ref: { path: `${path}/${id}` } })),
  metadata,
})

const emitValidHousehold = () =>
  act(() => {
    listeners.get('household')?.(docSnapshot({ memberUids: ['buyer-one', 'buyer-two', 'buyer-three'] }))
    listeners.get('sections')?.(
      querySnapshot({ produce: { name: 'Produce', sortOrder: 0, itemCount: 1 } }, 'sections'),
    )
    listeners.get('catalog')?.(
      querySnapshot({ lemons: { name: 'Lemons', sectionId: 'produce', sortOrder: 0 } }, 'catalog'),
    )
    listeners.get('list')?.(docSnapshot({ items: {} }))
    listeners.get('order')?.(docSnapshot({ revision: 3 }))
  })

beforeEach(() => {
  listeners.clear()
  errorListeners.clear()
  vi.mocked(onSnapshot).mockReset()
  // The hook always calls onSnapshot(ref, options, next, error); the mocked refs are plain strings.
  vi.mocked(onSnapshot).mockImplementation(((
    ref: string,
    _options: unknown,
    next: Listener,
    error: () => void,
  ) => {
    listeners.set(ref, next)
    errorListeners.set(ref, error)
    return vi.fn()
  }) as unknown as typeof onSnapshot)
})

describe('useHousehold', () => {
  it('waits for every required snapshot before publishing data', () => {
    const { result } = renderHook(() => useHousehold('buyer-one'))
    expect(result.current.isLoading).toBe(true)

    act(() => listeners.get('household')?.(docSnapshot({ memberUids: ['buyer-one'] })))
    expect(result.current.data).toBeNull()

    emitValidHousehold()
    expect(result.current).toMatchObject({
      isLoading: false,
      isFromCache: false,
      invalidCount: 0,
      error: null,
    })
    expect(result.current.data?.catalog).toEqual([
      { id: 'lemons', name: 'Lemons', sectionId: 'produce', sortOrder: 0 },
    ])
    expect(result.current.data?.revision).toBe(3)
  })

  it('skips an invalid catalog row and keeps the rest of the household', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useHousehold('buyer-one'))
    emitValidHousehold()

    act(() =>
      listeners.get('catalog')?.(
        querySnapshot(
          {
            lemons: { name: 'Lemons', sectionId: 'produce', sortOrder: 0 },
            broken: { name: '', sectionId: 'produce', sortOrder: -1 },
          },
          'catalog',
        ),
      ),
    )

    expect(result.current.error).toBeNull()
    expect(result.current.invalidCount).toBe(1)
    expect(result.current.data?.catalog.map((item) => item.id)).toEqual(['lemons'])
    expect(log).toHaveBeenCalledWith('Skipped invalid document catalog/broken', expect.anything())
    log.mockRestore()
  })

  it('fails when the user is not a household member', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useHousehold('outsider'))
    emitValidHousehold()

    expect(result.current.data).toBeNull()
    expect(result.current.error).toBe('Your account is not a household member.')
    log.mockRestore()
  })

  it('resubscribes on retry after a subscription error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useHousehold('buyer-one'))
    act(() => errorListeners.get('list')?.(new Error('Household setup is incomplete.')))
    expect(result.current.error).toBe('Household setup is incomplete.')

    act(() => result.current.retry())
    expect(result.current).toMatchObject({ isLoading: true, error: null })
    emitValidHousehold()
    expect(result.current.data).not.toBeNull()
    log.mockRestore()
  })
})
