import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { fixtureData } from '../test/fixtures'
import { GroceryListTab } from './GroceryListTab'

describe('GroceryListTab', () => {
  const props = () => ({
    data: {
      ...fixtureData,
      list: {
        items: { lemons: { quantity: 1, completed: false }, apples: { quantity: 3, completed: false } },
      },
    },
    isBusy: false,
    isResetDisabled: false,
    isTripTimingProvisional: false,
    tripTiming: null,
    onComplete: vi.fn().mockResolvedValue(true),
    onRemove: vi.fn().mockResolvedValue(true),
    onReset: vi.fn().mockResolvedValue(true),
    onChoose: vi.fn(),
  })
  it('shows no quantity or catalog edit controls', () => {
    render(<GroceryListTab {...props()} />)
    expect(screen.queryByRole('button', { name: /quantity|edit/i })).not.toBeInTheDocument()
  })
  it('shows no estimate until a listed item has a price', () => {
    render(<GroceryListTab {...props()} />)
    expect(screen.queryByText(/Estimated total/)).not.toBeInTheDocument()
  })
  it('estimates the list total from prices and quantities, noting unpriced items', () => {
    const callbacks = props()
    const catalog = callbacks.data.catalog.map((item) =>
      item.id === 'apples' ? { ...item, priceCents: 125 } : item,
    )
    render(<GroceryListTab {...callbacks} data={{ ...callbacks.data, catalog }} />)
    expect(screen.getByText(/Estimated total/).closest('p')).toHaveTextContent(
      'Est. Estimated total $3.75 · 1 without a price',
    )
  })
  it('shows amounts other than 1 next to the item, and counts rows rather than units', () => {
    const callbacks = props()
    const items = {
      ...callbacks.data.list.items,
      peas: { quantity: 2, unit: 'lb' as const, completed: false },
    }
    render(<GroceryListTab {...callbacks} data={{ ...callbacks.data, list: { items } }} />)
    expect(screen.getByRole('checkbox', { name: 'Apples, quantity 3, in cart' })).toHaveTextContent(
      'Apples×3',
    )
    expect(screen.getByRole('checkbox', { name: 'Peas, 2 pounds, in cart' })).toHaveTextContent('Peas2 lb')
    expect(screen.getByRole('checkbox', { name: 'Lemons in cart' })).toHaveTextContent(/^Lemons$/)
    expect(screen.getByText('0 of 3 in cart')).toBeInTheDocument()
  })
  it('checks items without changing their position, and removes separately', async () => {
    const callbacks = props()
    const { rerender } = render(<GroceryListTab {...callbacks} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('checkbox', { name: 'Lemons in cart' }))
    expect(callbacks.onComplete).toHaveBeenCalledWith('lemons', true)
    rerender(
      <GroceryListTab
        {...callbacks}
        data={{
          ...callbacks.data,
          list: { items: { ...callbacks.data.list.items, lemons: { quantity: 1, completed: true } } },
        }}
      />,
    )
    const checks = screen.getAllByRole('checkbox')
    expect(checks[0]).toHaveAccessibleName('Lemons in cart')
    expect(checks[0]).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Remove Lemons from List' }))
    expect(callbacks.onRemove).toHaveBeenCalledWith('lemons')
  })
  it('requires reset confirmation and respects cancel', async () => {
    const callbacks = props()
    render(<GroceryListTab {...callbacks} />)
    const user = userEvent.setup()
    expect(screen.getByText('0 of 2 in cart')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'New list' }))
    await user.click(screen.getByRole('button', { name: 'Keep current list' }))
    expect(callbacks.onReset).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'New list' }))
    await user.click(screen.getByRole('button', { name: 'Start new list' }))
    expect(callbacks.onReset).toHaveBeenCalledOnce()
  })
  it('announces the store Wrapped and labels a time that has not synced', () => {
    const callbacks = props()
    const data = { ...callbacks.data, list: { items: { lemons: { quantity: 1, completed: true } } } }
    const timing = { startedAt: 0, finishedAt: 1_104_000 }
    const { rerender } = render(
      <GroceryListTab
        {...callbacks}
        data={data}
        storeName="Trader Joe's"
        tripTiming={timing}
        isTripTimingProvisional
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent("Trader Joe's Wrapped")
    expect(screen.getByRole('status')).toHaveTextContent('You checked off your list in a speedy 18 mins.')
    expect(screen.getByText('Your time may update after sync.')).toBeInTheDocument()

    rerender(<GroceryListTab {...callbacks} data={data} tripTiming={timing} />)
    expect(screen.getByRole('status')).toHaveTextContent('Fearless Wrapped')
    expect(screen.queryByText('Your time may update after sync.')).not.toBeInTheDocument()
  })
  it('closes the Wrapped overlay until the list is finished again', async () => {
    const callbacks = props()
    const finished = { ...callbacks.data, list: { items: { lemons: { quantity: 1, completed: true } } } }
    const unfinished = { ...callbacks.data, list: { items: { lemons: { quantity: 1, completed: false } } } }
    const timing = { startedAt: 0, finishedAt: 1_000 }
    const { rerender } = render(<GroceryListTab {...callbacks} data={finished} tripTiming={timing} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Close Wrapped' }))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()

    rerender(<GroceryListTab {...callbacks} data={unfinished} tripTiming={null} />)
    rerender(<GroceryListTab {...callbacks} data={finished} tripTiming={timing} />)
    expect(screen.getByRole('status')).toHaveTextContent('Fearless Wrapped')
  })
  it('lets shoppers start over after removing all items from an unfinished trip', () => {
    const callbacks = props()
    render(
      <GroceryListTab
        {...callbacks}
        data={{
          ...callbacks.data,
          list: { items: {}, tripEvents: [{ id: 'check', before: false, after: true, at: 10 }] },
        }}
      />,
    )
    expect(screen.getByRole('button', { name: 'New list' })).toBeEnabled()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})
