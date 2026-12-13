import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { REPEAT_DELAY_MS, REPEAT_INTERVAL_MS } from '../hooks/useRepeatPress'
import { AmountEditor } from './AmountEditor'

describe('AmountEditor', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  it('repeats while + or − is held, without an extra step when released', () => {
    vi.useFakeTimers()
    const onSave = vi.fn()
    render(
      <AmountEditor
        itemName="Lemons"
        initialAmount={{ quantity: 1, unit: 'count' }}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    )
    const increase = screen.getByRole('button', { name: 'Increase amount' })
    fireEvent.pointerDown(increase)
    act(() => {
      vi.advanceTimersByTime(REPEAT_DELAY_MS + 3 * REPEAT_INTERVAL_MS)
    })
    fireEvent.pointerUp(increase)
    fireEvent.click(increase)
    act(() => {
      vi.advanceTimersByTime(REPEAT_DELAY_MS)
    })
    fireEvent.click(increase)
    const decrease = screen.getByRole('button', { name: 'Decrease amount' })
    fireEvent.pointerDown(decrease)
    act(() => {
      vi.advanceTimersByTime(REPEAT_DELAY_MS + 10 * REPEAT_INTERVAL_MS)
    })
    expect(decrease).toBeDisabled()
    fireEvent.pointerUp(window)
    fireEvent.click(increase)
    fireEvent.click(screen.getByRole('button', { name: 'Save amount for Lemons' }))
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ quantity: 2, unit: 'count' })
  })
})
