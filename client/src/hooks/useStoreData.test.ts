import { act, renderHook } from '@testing-library/react'
import { onSnapshot } from 'firebase/firestore'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useStoreData } from './useStoreData'

type Listener = (snapshot: unknown) => void

vi.mock('firebase/firestore', () => ({ onSnapshot: vi.fn() }))
vi.mock('../services/groceries', () => ({
  getStoreRefs: () => ({
    sectionsRef: 'sections',
    catalogRef: 'catalog',
    listRef: 'list',
    orderRef: 'order',
  }),
}))

const listeners = new Map<string, Listener>()
const errorListeners = new Map<string, (error: unknown) => void>()
const metadata = { fromCache: false, hasPendingWrites: false }

const docSnapshot = (data: unknown) => ({ exists: () => data !== undefined, data: () => data, metadata })
const querySnapshot = (rows: Record<string, unknown>, path: string) => ({
  docs: Object.entries(rows).map(([id, data]) => ({ id, data: () => data, ref: { path: `${path}/${id}` } })),
  metadata,
})

const emitValidStore = () =>
  act(() => {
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

describe('useStoreData', () => {
  it('waits for every required snapshot before publishing data', () => {
    const { result } = renderHook(() => useStoreData('trader-joes'))
    expect(result.current.isLoading).toBe(true)

    act(() => listeners.get('list')?.(docSnapshot({ items: {} })))
    expect(result.current.data).toBeNull()

    emitValidStore()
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

  it('skips an invalid catalog row and keeps the rest of the store', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useStoreData('trader-joes'))
    emitValidStore()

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

  it('does not subscribe without a store', () => {
    const { result } = renderHook(() => useStoreData(null))

    expect(onSnapshot).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ data: null, isLoading: false, error: null })
  })

  it('resubscribes on retry after a subscription error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useStoreData('trader-joes'))
    act(() => errorListeners.get('list')?.(new Error('Store setup is incomplete.')))
    expect(result.current.error).toBe('Store setup is incomplete.')

    act(() => result.current.retry())
    expect(result.current).toMatchObject({ isLoading: true, error: null })
    emitValidStore()
    expect(result.current.data).not.toBeNull()
    log.mockRestore()
  })
})
