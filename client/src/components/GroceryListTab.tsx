import { Check, PartyPopper, RotateCcw, ShoppingBasket, X } from 'lucide-react'
import { useState } from 'react'

import { describeAmount, formatAmount, getAmount } from '../lib/amounts'
import { groupGroceries } from '../lib/groceries'
import { formatPrice, getEstimatedTotal } from '../lib/prices'
import { describeTripDuration } from '../lib/tripTiming'
import type { TripTiming } from '../lib/tripTiming'
import type { StoreData } from '../schemas/models'
import { ConfettiBurst } from './ConfettiBurst'
import { ConfirmDialog } from './ConfirmDialog'

interface GroceryListTabProps {
  data: StoreData
  isBusy: boolean
  isResetDisabled: boolean
  isTripTimingProvisional: boolean
  storeName?: string
  tripTiming: TripTiming | null
  onComplete: (id: string, completed: boolean) => Promise<boolean>
  onRemove: (id: string) => Promise<boolean>
  onReset: () => Promise<boolean>
  onChoose: () => void
}

export const GroceryListTab = ({
  data,
  isBusy,
  isResetDisabled,
  isTripTimingProvisional,
  storeName,
  tripTiming,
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
  const estimate = getEstimatedTotal(data.catalog, data.list)
  const hasStartedTrip = data.list.tripEvents?.some((event) => event.before === false && event.after === true)
  const showWrapped = tripTiming && selected.length > 0 && completed === selected.length
  const tripPhrase = showWrapped ? describeTripDuration(tripTiming) : null
  const [isWrappedDismissed, setIsWrappedDismissed] = useState(false)
  // Unchecking an item re-arms the overlay for the next finish.
  if (!showWrapped && isWrappedDismissed) setIsWrappedDismissed(false)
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
      {(items.length > 0 || hasStartedTrip) && (
        <div className="list-footer">
          <div>
            <p>
              {completed} of {selected.length} in cart
            </p>
            {estimate.pricedCount > 0 && (
              <p className="list-estimate">
                <span aria-hidden="true">Est. </span>
                <span className="sr-only">Estimated total </span>
                <span className="list-estimate-total">{formatPrice(estimate.totalCents)}</span>
                {estimate.unpricedCount > 0 && ` · ${estimate.unpricedCount} without a price`}
              </p>
            )}
          </div>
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
      {/* Outside the card's transformed container so the fixed layer covers the viewport. */}
      {showWrapped && !isWrappedDismissed && (
        <>
          <div
            className="trip-wrapped-backdrop"
            aria-hidden="true"
            onClick={() => setIsWrappedDismissed(true)}
          />
          <ConfettiBurst />
        </>
      )}
      <div className="trip-wrapped" role="status" aria-atomic="true">
        {tripPhrase && !isWrappedDismissed && (
          <div className="trip-wrapped-card">
            <button
              className="icon-button trip-wrapped-close"
              onClick={() => setIsWrappedDismissed(true)}
              aria-label="Close Wrapped"
            >
              <X size={18} />
            </button>
            <PartyPopper size={40} className="trip-wrapped-icon mx-auto" aria-hidden="true" />
            <h3 className="trip-wrapped-title">{storeName || 'Fearless'} Wrapped</h3>
            <p className="trip-wrapped-encouragement">{tripPhrase.encouragement}</p>
            <p className="trip-wrapped-recap">
              You checked off your list in {tripPhrase.lead}{' '}
              <strong className="trip-wrapped-time">{tripPhrase.duration}</strong>.
            </p>
            {isTripTimingProvisional && <p className="trip-wrapped-note">Your time may update after sync.</p>}
          </div>
        )}
      </div>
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
