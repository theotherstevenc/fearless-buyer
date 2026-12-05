import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDelayedVisibility } from './useDelayedVisibility'

describe('useDelayedVisibility', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('delays showing and hides immediately when no longer needed', () => {
    const { result, rerender } = renderHook(({ isVisible }) => useDelayedVisibility(isVisible, 500), {
      initialProps: { isVisible: true },
    })
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(499))
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)

    rerender({ isVisible: false })
    expect(result.current).toBe(false)
    rerender({ isVisible: true })
    expect(result.current).toBe(false)
  })

  it('cancels a brief wait and starts a fresh delay next time', () => {
    const { result, rerender } = renderHook(({ isVisible }) => useDelayedVisibility(isVisible, 500), {
      initialProps: { isVisible: true },
    })
    act(() => vi.advanceTimersByTime(250))
    rerender({ isVisible: false })
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current).toBe(false)

    rerender({ isVisible: true })
    act(() => vi.advanceTimersByTime(250))
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(250))
    expect(result.current).toBe(true)
  })
})
