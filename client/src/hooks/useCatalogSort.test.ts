import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { useCatalogSort } from './useCatalogSort'

describe('useCatalogSort', () => {
  beforeEach(() => window.localStorage.clear())

  it('toggles A–Z per store and remembers it on this device', () => {
    const { result, unmount } = renderHook(() => useCatalogSort())
    expect(result.current.alphabeticalStoreIds.size).toBe(0)

    act(() => result.current.toggleAlphabetical('target'))
    act(() => result.current.toggleAlphabetical('costco'))
    act(() => result.current.toggleAlphabetical('costco'))
    unmount()

    const { result: reloaded } = renderHook(() => useCatalogSort())
    expect([...reloaded.current.alphabeticalStoreIds]).toEqual(['target'])
  })

  it('falls back to store order when the saved value is unreadable', () => {
    window.localStorage.setItem('fearless-buyer:alphabeticalCatalogs', '{"not":"a list"')
    const { result } = renderHook(() => useCatalogSort())
    expect(result.current.alphabeticalStoreIds.size).toBe(0)
  })
})
