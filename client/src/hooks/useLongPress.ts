import { useCallback, useEffect, useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

export const LONG_PRESS_MS = 500
// Movement beyond this means the user is scrolling, not pressing.
const MOVE_TOLERANCE_PX = 10
// How long after the finger lifts to keep blocking the click the browser sends for that press.
const CLICK_GUARD_MS = 400

export interface LongPressHandlers {
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: () => void
  onPointerCancel: () => void
  onContextMenu: (event: MouseEvent) => void
}

/**
 * Calls `onLongPress(id)` after a steady press. The context menu (right-click, Android long-press,
 * the keyboard Menu key) opens it too. The click that follows a long press is swallowed, so the
 * press never also triggers the element's normal action.
 */
export const useLongPress = (onLongPress: (id: string) => void): ((id: string) => LongPressHandlers) => {
  const timer = useRef<number | null>(null)
  const start = useRef({ x: 0, y: 0 })
  const removeGuard = useRef<(() => void) | null>(null)
  const callback = useRef(onLongPress)
  useEffect(() => {
    callback.current = onLongPress
  }, [onLongPress])

  const cancel = useCallback(() => {
    if (timer.current === null) return
    window.clearTimeout(timer.current)
    timer.current = null
  }, [])

  // The pressed row is replaced by the editor, so these listeners live on the window, not the row.
  const guardNextClick = useCallback(() => {
    removeGuard.current?.()
    const swallow = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    let delay: number | undefined
    const release = () => {
      delay = window.setTimeout(remove, CLICK_GUARD_MS)
    }
    const remove = () => {
      window.clearTimeout(delay)
      window.removeEventListener('click', swallow, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('pointercancel', release, true)
      removeGuard.current = null
    }
    window.addEventListener('click', swallow, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('pointercancel', release, true)
    removeGuard.current = remove
  }, [])

  useEffect(
    () => () => {
      cancel()
      removeGuard.current?.()
    },
    [cancel],
  )

  return (id: string): LongPressHandlers => ({
    onPointerDown: (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      cancel()
      start.current = { x: event.clientX, y: event.clientY }
      timer.current = window.setTimeout(() => {
        timer.current = null
        guardNextClick()
        callback.current(id)
      }, LONG_PRESS_MS)
    },
    onPointerMove: (event) => {
      const distance = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y)
      if (distance > MOVE_TOLERANCE_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu: (event) => {
      event.preventDefault()
      cancel()
      callback.current(id)
    },
  })
}
