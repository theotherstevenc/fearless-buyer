import { useRegisterSW } from 'virtual:pwa-register/react'

import { reportError } from '../lib/reportError'

// Installed home-screen apps can stay open for days without a navigation, so check periodically too.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

export const UpdatePrompt = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)
    },
    onRegisterError: (error) => reportError('Service worker registration failed', error),
  })
  if (!needRefresh) return null
  return (
    <div className="update-banner" role="status">
      <p className="flex-1">A new version of Fearless Buyer is ready.</p>
      <button className="button-quiet" onClick={() => setNeedRefresh(false)}>
        Later
      </button>
      <button className="button-primary" onClick={() => void updateServiceWorker(true)}>
        Reload
      </button>
    </div>
  )
}
