import { useEffect, useState } from 'react'

export const useDelayedVisibility = (isVisible: boolean, delayMs: number): boolean => {
  const [hasWaited, setHasWaited] = useState(false)

  useEffect(() => {
    if (!isVisible) {
      setHasWaited(false)
      return
    }
    const timer = setTimeout(() => setHasWaited(true), delayMs)
    return () => clearTimeout(timer)
  }, [isVisible, delayMs])

  return isVisible && hasWaited
}
