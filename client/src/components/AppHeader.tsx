import { Plus, Store } from 'lucide-react'
import type { Ref } from 'react'

interface AppHeaderProps {
  isOnline: boolean
  storeName?: string
  isAddDisabled: boolean
  storeSwitchRef: Ref<HTMLButtonElement>
  onAdd: () => void
  onSwitchStore: () => void
}

/**
 * The title bar: app name (or the offline state), the current store (tap to switch), and the
 * Add item shortcut.
 */
export const AppHeader = ({
  isOnline,
  storeName,
  isAddDisabled,
  storeSwitchRef,
  onAdd,
  onSwitchStore,
}: AppHeaderProps) => (
  <header className="app-header">
    <h1 className="min-w-0" aria-label={isOnline ? 'Fearless Buyer' : 'Offline Buyer'}>
      <button
        ref={storeSwitchRef}
        type="button"
        className="store-switch"
        aria-haspopup="dialog"
        aria-label={storeName ? `Switch store. Current store: ${storeName}` : 'Choose a store'}
        onClick={onSwitchStore}
      >
        <span className="store-switch-indicator" aria-hidden="true">
          <Store size={20} />
        </span>
        <span className="brand-copy min-w-0 flex-1 text-left">
          <span className="app-title block">{isOnline ? 'Fearless Buyer' : 'Offline Buyer'}</span>
          <span className="store-name">{storeName ?? 'Choose a store'}</span>
        </span>
      </button>
    </h1>
    <button
      className="header-button"
      disabled={isAddDisabled}
      onClick={onAdd}
      aria-label="Add item"
      title="Add item"
    >
      <Plus size={22} />
    </button>
  </header>
)
