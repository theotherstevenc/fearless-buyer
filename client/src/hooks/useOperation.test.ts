import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useOperation } from './useOperation'

describe('useOperation', () => {
  afterEach(() => vi.restoreAllMocks())

  it('reports busy while running and resolves true on success', async () => {
    const { result } = renderHook(() => useOperation())
    let finish = () => {}
    const pending = new Promise<void>((resolve) => (finish = resolve))

    let outcome: Promise<boolean> = Promise.resolve(false)
    act(() => {
      outcome = result.current.run(() => pending, 'Test failed')
    })
    expect(result.current.isBusy).toBe(true)
    await act(async () => {
      finish()
      await outcome
    })

    await expect(outcome).resolves.toBe(true)
    expect(result.current.isBusy).toBe(false)
    expect(result.current.error).toBe('')
  })

  it('logs the failure, shows a message, and resolves false', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useOperation())
    const failure = new Error('Choose an existing store section.')

    let outcome = true
    await act(async () => {
      outcome = await result.current.run(() => Promise.reject(failure), 'Test failed')
    })

    expect(outcome).toBe(false)
    expect(result.current.error).toBe('Choose an existing store section.')
    expect(log).toHaveBeenCalledWith('Test failed', failure)
  })

  it('ignores a second run while the first is still in progress', async () => {
    const { result } = renderHook(() => useOperation())
    const second = vi.fn(() => Promise.resolve())
    let finish = () => {}

    let secondOutcome = true
    await act(async () => {
      void result.current.run(() => new Promise<void>((resolve) => (finish = resolve)), 'First failed')
      secondOutcome = await result.current.run(second, 'Second failed')
      finish()
    })

    expect(secondOutcome).toBe(false)
    expect(second).not.toHaveBeenCalled()
  })

  it('uses a custom message when one is given', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useOperation())

    await act(async () => {
      await result.current.run(
        () => Promise.reject(new Error('internal')),
        'Test failed',
        () => 'Could not sign out. Please try again.',
      )
    })

    expect(result.current.error).toBe('Could not sign out. Please try again.')
  })
})
