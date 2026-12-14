import { useCallback, useRef, useState } from 'react'

import { getErrorMessage } from '../lib/groceries'
import { reportError } from '../lib/reportError'

type ToMessage = (error: unknown) => string

interface Operation {
  isBusy: boolean
  error: string
  /** Runs one async operation at a time. Resolves `true` on success; on failure, logs and sets `error`. */
  run: (operation: () => Promise<void>, logLabel: string, toMessage?: ToMessage) => Promise<boolean>
  /** Reports a failure from work that doesn't go through `run`, such as background list writes. */
  fail: (error: unknown, logLabel: string, toMessage?: ToMessage) => void
  clearError: () => void
}

/** Shared busy, error, and logging handling for user-triggered saves. */
export const useOperation = (): Operation => {
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')
  // A ref, not state, so a second tap in the same render can't start a duplicate operation.
  const isRunningRef = useRef(false)
  const fail = useCallback((failure: unknown, logLabel: string, toMessage: ToMessage = getErrorMessage) => {
    reportError(logLabel, failure)
    setError(toMessage(failure))
  }, [])
  const run = useCallback(
    async (operation: () => Promise<void>, logLabel: string, toMessage?: ToMessage): Promise<boolean> => {
      if (isRunningRef.current) return false
      isRunningRef.current = true
      setIsBusy(true)
      setError('')
      try {
        await operation()
        return true
      } catch (failure) {
        fail(failure, logLabel, toMessage)
        return false
      } finally {
        isRunningRef.current = false
        setIsBusy(false)
      }
    },
    [fail],
  )
  const clearError = useCallback(() => setError(''), [])
  return { isBusy, error, run, fail, clearError }
}
