import { useEffect } from 'react'

/**
 * iOS keeps fixed elements and `dvh` sized to the full screen when the keyboard opens, so a
 * fixed dialog ends up behind the keyboard. This writes the visible area's height and offset
 * to `--visual-viewport-height` and `--visual-viewport-top` so CSS can fit dialogs inside it,
 * and keeps the focused field in view as that area shrinks.
 */
export const useVisualViewport = (isActive: boolean): void => {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!isActive || !viewport) return
    const rootStyle = document.documentElement.style
    const updateVariables = () => {
      rootStyle.setProperty('--visual-viewport-height', `${viewport.height}px`)
      rootStyle.setProperty('--visual-viewport-top', `${viewport.offsetTop}px`)
    }
    const handleResize = () => {
      updateVariables()
      const focused = document.activeElement
      if (focused instanceof HTMLInputElement) focused.scrollIntoView({ block: 'nearest' })
    }
    updateVariables()
    viewport.addEventListener('resize', handleResize)
    viewport.addEventListener('scroll', updateVariables)
    // The variables stay set so a dialog still open underneath keeps its size.
    return () => {
      viewport.removeEventListener('resize', handleResize)
      viewport.removeEventListener('scroll', updateVariables)
    }
  }, [isActive])
}
