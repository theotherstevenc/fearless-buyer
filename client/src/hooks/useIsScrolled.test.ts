import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useIsScrolled } from './useIsScrolled'

const scrollTo = (y: number) =>
  act(() => {
    window.scrollY = y
    window.dispatchEvent(new Event('scroll'))
  })

afterEach(() => {
  window.scrollY = 0
})

describe('useIsScrolled', () => {
  it('turns on as soon as the page scrolls and off at the very top', () => {
    const { result } = renderHook(() => useIsScrolled())
    expect(result.current).toBe(false)

    scrollTo(1)
    expect(result.current).toBe(true)
    scrollTo(0)
    expect(result.current).toBe(false)
  })
})
