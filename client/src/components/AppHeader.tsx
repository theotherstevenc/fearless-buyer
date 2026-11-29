import { Plus, Settings2 } from 'lucide-react'

interface AppHeaderProps {
  isOnline: boolean
  connectionMessage: string
  isAddDisabled: boolean
  isManageDisabled: boolean
  onAdd: () => void
  onManage: () => void
}

/** The title bar: app name (or the offline state) plus the Add item and Manage store buttons. */
export const AppHeader = ({
  isOnline,
  connectionMessage,
  isAddDisabled,
  isManageDisabled,
  onAdd,
  onManage,
}: AppHeaderProps) => (
  <header className="app-header">
    <div className="brand-copy min-w-0">
      <h1 className="app-title">{isOnline ? 'Fearless Buyer' : 'Offline Buyer'}</h1>
      <p className="app-subtitle">{connectionMessage || 'Your weekly haul, in order.'}</p>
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
