import { useCallback, useEffect, useRef } from 'react'
import type { MouseEvent } from 'react'

export const REPEAT_DELAY_MS = 400
export const REPEAT_INTERVAL_MS = 100

export interface RepeatPressHandlers {
  onPointerDown: () => void
  onClick: () => void
  onContextMenu: (event: MouseEvent) => void
}

/**
 * Runs `action` once per tap or key press, and repeatedly while held, like the iOS stepper.
 * The click that ends a held press is ignored, so the action doesn't run one extra time.
 */
export const useRepeatPress = (action: () => void): RepeatPressHandlers => {
  const delay = useRef<number | undefined>(undefined)
  const interval = useRef<number | undefined>(undefined)
  const hasRepeated = useRef(false)
  const callback = useRef(action)
  useEffect(() => {
    callback.current = action
  }, [action])

  // Ends on the window, because a button disabled mid-hold (− reaching 1) gets no pointerup.
  const stop = useCallback(() => {
    window.clearTimeout(delay.current)
    window.clearInterval(interval.current)
    window.removeEventListener('pointerup', stop)
    window.removeEventListener('pointercancel', stop)
  }, [])
  useEffect(() => stop, [stop])

  return {
    onPointerDown: () => {
      stop()
      hasRepeated.current = false
      window.addEventListener('pointerup', stop)
      window.addEventListener('pointercancel', stop)
      delay.current = window.setTimeout(() => {
        hasRepeated.current = true
        callback.current()
        interval.current = window.setInterval(() => callback.current(), REPEAT_INTERVAL_MS)
      }, REPEAT_DELAY_MS)
    },
    onClick: () => {
      if (hasRepeated.current) hasRepeated.current = false
      else callback.current()
    },
    // Stops Android's long-press menu from interrupting a held press.
    onContextMenu: (event) => event.preventDefault(),
  }
}
