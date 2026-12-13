import { Plus, SlidersHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useLongPress } from '../hooks/useLongPress'
import { describeAmount, formatAmount, getAmount } from '../lib/amounts'
import { groupGroceries, sortItemsByName } from '../lib/groceries'
import type { Amount, CatalogItem, StoreData } from '../schemas/models'
import { AmountEditor } from './AmountEditor'

const SAVED_HIGHLIGHT_MS = 400

interface CatalogTabProps {
  data: StoreData
  isBusy: boolean
  /** Sort A–Z instead of store order; set per store in the Stores dialog. */
  isAlphabetical: boolean
  exitingItems: CatalogItem[]
  onSelect: (item: CatalogItem) => Promise<boolean>
  onSaveAmount: (item: CatalogItem, amount: Amount) => Promise<boolean>
  onManage: () => void
}

export const CatalogTab = ({
  data,
  isBusy,
  isAlphabetical,
  exitingItems,
  onSelect,
  onSaveAmount,
  onManage,
}: CatalogTabProps) => {
  const sectionRef = useRef<HTMLElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const focusAfterEditId = useRef<string | null>(null)
  const longPress = useLongPress(setEditingId)
  const [saved, setSaved] = useState<{ id: string; message: string } | null>(null)
  const exitingIds = new Set(exitingItems.map((item) => item.id))
  const visibleList = { items: { ...data.list.items } }
  for (const id of exitingIds) delete visibleList.items[id]
  const catalogIds = new Set(data.catalog.map((item) => item.id))
  const catalog = [...data.catalog, ...exitingItems.filter((item) => !catalogIds.has(item.id))]
  // Store order follows sections, then item order; sections themselves are not shown.
  const routeItems = groupGroceries(data.sections, catalog, visibleList, 'catalog').flatMap(
    (group) => group.items,
  )
  const items = isAlphabetical ? sortItemsByName(routeItems) : routeItems
  const handleSelect = async (item: CatalogItem, button: HTMLButtonElement) => {
    const hadFocus = document.activeElement === button
    const rowButtons = () => [
      ...(sectionRef.current?.querySelectorAll<HTMLButtonElement>('li:not(.row-exiting) .select-item') ?? []),
    ]
    const index = rowButtons().indexOf(button)
    const success = await onSelect(item)
    if (!success) button.focus()
    else if (hadFocus && (!document.activeElement || document.activeElement === document.body)) {
      // Keep keyboard users in place: focus the row that took the selected row's spot.
      const remaining = rowButtons()
      const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)]
      if (next) next.focus()
      else sectionRef.current?.focus()
    }
  }
  useEffect(() => {
    if (editingId !== null || focusAfterEditId.current === null) return
    const id = focusAfterEditId.current
    focusAfterEditId.current = null
    const rows = [...(sectionRef.current?.querySelectorAll<HTMLLIElement>('li[data-item-id]') ?? [])]
    rows
      .find((row) => row.dataset.itemId === id)
      ?.querySelector<HTMLButtonElement>('.select-item')
      ?.focus()
  }, [editingId])
  useEffect(() => {
    if (!saved) return
    const timeout = window.setTimeout(() => setSaved(null), SAVED_HIGHLIGHT_MS)
    return () => window.clearTimeout(timeout)
  }, [saved])
  const handleSaveAmount = (item: CatalogItem, amount: Amount) => {
    closeEditor(item.id, true)
    const spoken = describeAmount(amount)
    setSaved({
      id: item.id,
      message: spoken
        ? `${item.name} usual amount set to ${spoken}.`
        : `${item.name} usual amount reset to 1.`,
    })
    void onSaveAmount(item, amount)
  }
  const closeEditor = (id: string, shouldRestoreFocus: boolean) => {
    if (shouldRestoreFocus) focusAfterEditId.current = id
    setEditingId(null)
  }
  return (
    <section ref={sectionRef} tabIndex={-1} className="outline-none" aria-label="Item catalog">
      <div className="sr-only" role="status" aria-live="polite">
        {saved?.message}
      </div>
      {items.length > 0 && (
        <ul className="rows item-list">
          {items.map((item) => {
            const amount = getAmount(item)
            const spokenAmount = describeAmount(amount)
            return (
              <li
                key={item.id}
                data-item-id={item.id}
                className={[
                  'catalog-row',
                  exitingIds.has(item.id) && 'row-exiting',
                  longPress.pressingId === item.id && 'is-pressing',
                  saved?.id === item.id && 'is-highlighted',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <div className="catalog-row-clip">
                  <div className="catalog-row-body">
                    {editingId === item.id ? (
                      <AmountEditor
                        itemName={item.name}
                        initialAmount={amount}
                        onSave={(next) => handleSaveAmount(item, next)}
                        onCancel={(shouldRestoreFocus) => closeEditor(item.id, shouldRestoreFocus)}
                      />
                    ) : (
                      <>
                        <button
                          className="select-item"
                          disabled={isBusy}
                          {...longPress.bind(item.id)}
                          onClick={(event) => {
                            void handleSelect(item, event.currentTarget)
                          }}
                          aria-label={`Add ${item.name}${spokenAmount ? `, ${spokenAmount},` : ''} to List`}
                        >
                          <span className="add-circle">
                            <Plus size={18} aria-hidden="true" />
                          </span>
                          <span className="item-name">{item.name}</span>
                          {spokenAmount && (
                            <span className="amount-label" aria-hidden="true">
                              {formatAmount(amount)}
                            </span>
                          )}
                        </button>
                        {/* Long-press has no keyboard or screen reader equivalent, so this shows only on focus. */}
                        <button
                          className="amount-trigger"
                          disabled={isBusy}
                          onClick={() => setEditingId(item.id)}
                          aria-label={`Set usual amount for ${item.name}`}
                        >
                          <SlidersHorizontal size={18} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {items.length === 0 && (
        <div className="empty-state">
          <h3 className="font-semibold">
            {data.catalog.length ? "You're all set. Happy shopping!" : 'Make this your store'}
          </h3>
          {data.catalog.length === 0 && (
            <>
              <p className="text-muted mt-2">
                Create your first section, then add your usual items. Aisle numbers are optional.
              </p>
              <button className="button-primary mt-5" onClick={onManage}>
                Set up store sections
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
