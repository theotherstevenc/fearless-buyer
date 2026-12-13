import { useEffect, useState } from 'react'

/** True once the page has scrolled at all, so content is passing beneath the sticky app bar. */
export const useIsScrolled = (): boolean => {
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 0)
  useEffect(() => {
    const update = () => setIsScrolled(window.scrollY > 0)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  return isScrolled
}
