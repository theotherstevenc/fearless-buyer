import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useVisualViewport } from './useVisualViewport'

class FakeVisualViewport extends EventTarget {
  height = 800
  offsetTop = 0
}

const readVariable = (name: string) => document.documentElement.style.getPropertyValue(name)

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('style')
})

describe('useVisualViewport', () => {
  it('tracks the visible area and keeps the focused field in view when the keyboard opens', () => {
    const viewport = new FakeVisualViewport()
    vi.stubGlobal('visualViewport', viewport)
    const input = document.createElement('input')
    input.scrollIntoView = vi.fn()
    document.body.append(input)
    input.focus()

    renderHook(() => useVisualViewport(true))
    expect(readVariable('--visual-viewport-height')).toBe('800px')

    viewport.height = 450
    viewport.offsetTop = 120
    viewport.dispatchEvent(new Event('resize'))

    expect(readVariable('--visual-viewport-height')).toBe('450px')
    expect(readVariable('--visual-viewport-top')).toBe('120px')
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    input.remove()
  })

  it('stops tracking when inactive', () => {
    const viewport = new FakeVisualViewport()
    vi.stubGlobal('visualViewport', viewport)
    const { rerender } = renderHook(({ isActive }) => useVisualViewport(isActive), {
      initialProps: { isActive: true },
    })

    rerender({ isActive: false })
    viewport.height = 300
    viewport.dispatchEvent(new Event('resize'))

    expect(readVariable('--visual-viewport-height')).toBe('800px')
  })
})
