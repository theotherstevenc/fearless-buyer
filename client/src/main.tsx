import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { UpdatePrompt } from './components/UpdatePrompt'
import { AuthProvider } from './context/AuthProvider'
import { startErrorCapture } from './services/errorLog'
import './index.css'

startErrorCapture()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
      <UpdatePrompt />
    </ErrorBoundary>
  </StrictMode>,
)
