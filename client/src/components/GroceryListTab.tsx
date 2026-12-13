import { Check, RotateCcw, ShoppingBasket, X } from 'lucide-react'
import { useState } from 'react'

import { describeAmount, formatAmount, getAmount } from '../lib/amounts'
import { groupGroceries } from '../lib/groceries'
import type { StoreData } from '../schemas/models'
import { ConfirmDialog } from './ConfirmDialog'

interface GroceryListTabProps {
  data: StoreData
  isBusy: boolean
  isResetDisabled: boolean
  onComplete: (id: string, completed: boolean) => Promise<boolean>
  onRemove: (id: string) => Promise<boolean>
  onReset: () => Promise<boolean>
  onChoose: () => void
}

export const GroceryListTab = ({
  data,
  isBusy,
  isResetDisabled,
  onComplete,
  onRemove,
  onReset,
  onChoose,
}: GroceryListTabProps) => {
  const [isResetOpen, setIsResetOpen] = useState(false)
  // Items follow store-section order; sections themselves are not shown.
  const items = groupGroceries(data.sections, data.catalog, data.list, 'list').flatMap((group) => group.items)
  const selected = Object.values(data.list.items)
  const completed = selected.filter((item) => item.completed).length
  return (
    <section aria-label="List">
      {items.length > 0 && (
        <ul className="rows item-list">
          {items.map((item) => {
            const selection = data.list.items[item.id]
            const amount = getAmount(selection)
            const spokenAmount = describeAmount(amount)
            return (
              <li key={item.id} className={`grocery-row ${selection.completed ? 'row-completed' : ''}`}>
                <button
                  role="checkbox"
                  aria-checked={selection.completed}
                  aria-label={`${item.name}${spokenAmount ? `, ${spokenAmount},` : ''} in cart`}
                  className="check-item"
                  disabled={isBusy}
                  onClick={() => {
                    void onComplete(item.id, !selection.completed)
                  }}
                >
                  <span className="check-box">
                    {selection.completed && <Check size={17} aria-hidden="true" />}
                  </span>
                  <span className="item-name">{item.name}</span>
                  {spokenAmount && (
                    <span className="amount-label" aria-hidden="true">
                      {formatAmount(amount)}
                    </span>
                  )}
                  {selection.completed && <span className="sr-only">Complete</span>}
                </button>
                <button
                  className="icon-button text-muted"
                  disabled={isBusy}
                  onClick={() => {
                    void onRemove(item.id)
                  }}
                  aria-label={`Remove ${item.name} from List`}
                >
                  <X size={18} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {items.length > 0 && (
        <div className="list-footer">
          <p>
            {completed} of {selected.length} in cart
          </p>
          <button className="button-primary" disabled={isResetDisabled} onClick={() => setIsResetOpen(true)}>
            <RotateCcw size={18} aria-hidden="true" />
            New list
          </button>
        </div>
      )}
      {items.length === 0 && (
        <div className="empty-state">
          <ShoppingBasket size={32} className="mx-auto mb-3 text-muted" aria-hidden="true" />
          <h3 className="font-semibold">A fresh list starts here</h3>
          <p className="text-muted mt-2">Choose what you need from your catalog.</p>
          <button className="button-primary mt-5" onClick={onChoose}>
            Choose items
          </button>
        </div>
      )}
      <ConfirmDialog
        isOpen={isResetOpen}
        title="Start a new list?"
        description="This clears every selected item and checkmark for both of you. Your catalog and store order stay unchanged."
        cancelLabel="Keep current list"
        confirmLabel="Start new list"
        isBusy={isBusy}
        isConfirmDisabled={isResetDisabled}
        onCancel={() => setIsResetOpen(false)}
        onConfirm={async () => {
          if (await onReset()) setIsResetOpen(false)
        }}
      />
    </section>
  )
}
