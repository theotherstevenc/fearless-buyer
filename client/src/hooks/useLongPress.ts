import { useCallback, useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

export const LONG_PRESS_MS = 500
// Movement beyond this means the user is scrolling, not pressing.
const MOVE_TOLERANCE_PX = 10
// How long after the finger lifts to keep blocking the click the browser sends for that press.
const CLICK_GUARD_MS = 400
const HAPTIC_MS = 10

export interface LongPressHandlers {
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  onPointerUp: () => void
  onPointerCancel: () => void
  onContextMenu: (event: MouseEvent) => void
}

export interface LongPress {
  bind: (id: string) => LongPressHandlers
  /** The element being held down, for visual feedback; null once the press ends or succeeds. */
  pressingId: string | null
}

/**
 * Calls `onLongPress(id)` after a steady press. The context menu (right-click, Android long-press,
 * the keyboard Menu key) opens it too. The click that follows a long press is swallowed, so the
 * press never also triggers the element's normal action.
 */
export const useLongPress = (onLongPress: (id: string) => void): LongPress => {
  const [pressingId, setPressingId] = useState<string | null>(null)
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
    setPressingId(null)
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

  const bind = (id: string): LongPressHandlers => ({
    onPointerDown: (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      cancel()
      start.current = { x: event.clientX, y: event.clientY }
      setPressingId(id)
      timer.current = window.setTimeout(() => {
        timer.current = null
        setPressingId(null)
        guardNextClick()
        // Android only; iOS Safari doesn't let web pages vibrate.
        if ('vibrate' in navigator) navigator.vibrate(HAPTIC_MS)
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
  return { bind, pressingId }
}
