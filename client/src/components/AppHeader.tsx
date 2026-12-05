import { ChevronDown, Plus, Settings2 } from 'lucide-react'

interface AppHeaderProps {
  isOnline: boolean
  connectionMessage: string
  storeName?: string
  isAddDisabled: boolean
  isManageDisabled: boolean
  onAdd: () => void
  onManage: () => void
  onSwitchStore: () => void
}

/**
 * The title bar: app name (or the offline state), the current store (tap to switch), and the
 * Add item and Manage store buttons.
 */
export const AppHeader = ({
  isOnline,
  connectionMessage,
  storeName,
  isAddDisabled,
  isManageDisabled,
  onAdd,
  onManage,
  onSwitchStore,
}: AppHeaderProps) => (
  <header className="app-header">
    <div className="brand-copy min-w-0">
      <h1 className="app-title">{isOnline ? 'Fearless Buyer' : 'Offline Buyer'}</h1>
      <button
        type="button"
        className="store-switch"
        aria-haspopup="dialog"
        aria-label={storeName ? `Switch store. Current store: ${storeName}` : 'Choose a store'}
        onClick={onSwitchStore}
      >
        <span className="truncate">{storeName ?? 'Choose a store'}</span>
        <ChevronDown size={20} className="shrink-0" aria-hidden="true" />
      </button>
      {connectionMessage && <p className="app-subtitle">{connectionMessage}</p>}
    </div>
    <div className="flex shrink-0 gap-1">
      <button
        className="header-button"
        disabled={isAddDisabled}
        onClick={onAdd}
        aria-label="Add item"
        title="Add item"
      >
        <Plus size={22} />
      </button>
      <button
        className="header-button"
        disabled={isManageDisabled}
        onClick={onManage}
        aria-label="Manage store and catalog"
        title="Manage store and catalog"
      >
        <Settings2 size={21} />
      </button>
    </div>
  </header>
)
