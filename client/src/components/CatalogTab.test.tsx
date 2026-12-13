import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { LONG_PRESS_MS } from '../hooks/useLongPress'

import { fixtureData } from '../test/fixtures'
import { CatalogTab } from './CatalogTab'

const rowNames = (): string[] =>
  screen.getAllByRole('button', { name: /^Add .* to List$/ }).map((button) => button.textContent ?? '')

describe('CatalogTab', () => {
  const props = () => ({
    data: fixtureData,
    isBusy: false,
    isAlphabetical: false,
    exitingItems: [],
    onSelect: vi.fn().mockResolvedValue(true),
    onSaveAmount: vi.fn().mockResolvedValue(true),
    onManage: vi.fn(),
  })
  it('shows a setup path before sections exist', () => {
    const callbacks = props()
    render(<CatalogTab {...callbacks} data={{ ...fixtureData, sections: [], catalog: [] }} />)
    expect(screen.getByRole('button', { name: 'Set up store sections' })).toBeEnabled()
  })
  it('lists items in store order unless sorted A–Z', () => {
    const { rerender } = render(<CatalogTab {...props()} />)
    expect(rowNames()).toEqual(['Lemons', 'Apples', 'Peas'])
    rerender(<CatalogTab {...props()} isAlphabetical />)
    expect(rowNames()).toEqual(['Apples', 'Lemons', 'Peas'])
  })
  it('shows no edit controls on catalog rows', () => {
    render(<CatalogTab {...props()} />)
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
  })
  it('keeps the exiting row during a confirmed live update, then removes it', () => {
    const callbacks = props()
    const data = { ...fixtureData, list: { items: { lemons: { quantity: 1, completed: false } } } }
    const { rerender } = render(
      <CatalogTab {...callbacks} data={data} exitingItems={[fixtureData.catalog[1]]} />,
    )
    expect(screen.getByRole('button', { name: 'Add Lemons to List' }).closest('li')).toHaveClass(
      'row-exiting',
    )
    rerender(<CatalogTab {...callbacks} data={data} />)
    expect(screen.queryByRole('button', { name: 'Add Lemons to List' })).not.toBeInTheDocument()
  })
  it('animates several rows out at once while their selections confirm', () => {
    const callbacks = props()
    const data = {
      ...fixtureData,
      list: {
        items: {
          lemons: { quantity: 1, completed: false },
          peas: { quantity: 1, completed: false },
        },
      },
    }
    render(
      <CatalogTab
        {...callbacks}
        data={data}
        exitingItems={[fixtureData.catalog[1], fixtureData.catalog[2]]}
      />,
    )
    for (const name of ['Lemons', 'Peas']) {
      expect(screen.getByRole('button', { name: `Add ${name} to List` }).closest('li')).toHaveClass(
        'row-exiting',
      )
    }
    expect(screen.getByRole('button', { name: 'Add Apples to List' }).closest('li')).not.toHaveClass(
      'row-exiting',
    )
  })
  it('returns keyboard focus to the selectable row when saving fails', async () => {
    const callbacks = props()
    callbacks.onSelect.mockResolvedValue(false)
    render(<CatalogTab {...callbacks} />)
    const button = screen.getByRole('button', { name: 'Add Lemons to List' })
    await userEvent.click(button)
    expect(button).toHaveFocus()
  })
  it('moves keyboard focus to the next row after a selected row leaves', async () => {
    const callbacks = props()
    const data = { ...fixtureData, list: { items: { lemons: { quantity: 1, completed: false } } } }
    callbacks.onSelect.mockImplementation(async () => {
      rerender(<CatalogTab {...callbacks} data={data} />)
      return true
    })
    const { rerender } = render(<CatalogTab {...callbacks} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add Lemons to List' }))
    expect(screen.getByRole('button', { name: 'Add Apples to List' })).toHaveFocus()
  })
  describe('usual amount', () => {
    afterEach(() => {
      vi.useRealTimers()
    })
    const longPress = (name: string) => {
      fireEvent.pointerDown(screen.getByRole('button', { name }), {
        pointerType: 'touch',
        clientX: 0,
        clientY: 0,
      })
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS)
      })
    }
    it('shows a saved amount on the row and in its name', () => {
      const catalog = fixtureData.catalog.map((item) =>
        item.id === 'lemons' ? { ...item, quantity: 2, unit: 'lb' as const } : item,
      )
      render(<CatalogTab {...props()} data={{ ...fixtureData, catalog }} />)
      expect(screen.getByRole('button', { name: 'Add Lemons, 2 pounds, to List' })).toHaveTextContent(
        'Lemons2 lb',
      )
      expect(screen.getByRole('button', { name: 'Add Apples to List' })).toHaveTextContent(/^Apples$/)
    })
    it('opens the editor on a long press without adding the item, then saves the chosen amount', async () => {
      vi.useFakeTimers()
      const callbacks = props()
      render(<CatalogTab {...callbacks} />)
      longPress('Add Lemons to List')
      const increase = screen.getByRole('button', { name: 'Increase amount' })
      expect(increase).toHaveFocus()
      // The click a browser sends when the finger lifts must not change anything.
      fireEvent.pointerUp(window)
      fireEvent.click(increase)
      expect(screen.getByRole('group', { name: 'Usual amount for Lemons' })).toHaveTextContent('1')
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      vi.useRealTimers()
      const user = userEvent.setup()
      await user.click(increase)
      await user.click(increase)
      await user.selectOptions(screen.getByRole('combobox', { name: 'Unit' }), 'oz')
      await user.click(screen.getByRole('button', { name: 'Save amount for Lemons' }))
      expect(callbacks.onSaveAmount).toHaveBeenCalledExactlyOnceWith(fixtureData.catalog[1], {
        quantity: 3,
        unit: 'oz',
      })
      expect(callbacks.onSelect).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Add Lemons to List' })).toHaveFocus()
    })
    it('marks the row while it is held, and confirms a save visually and to screen readers', async () => {
      vi.useFakeTimers()
      const callbacks = props()
      render(<CatalogTab {...callbacks} />)
      const button = screen.getByRole('button', { name: 'Add Lemons to List' })
      fireEvent.pointerDown(button, { pointerType: 'touch', clientX: 0, clientY: 0 })
      expect(button.closest('li')).toHaveClass('is-pressing')
      fireEvent.pointerUp(button)
      expect(button.closest('li')).not.toHaveClass('is-pressing')
      longPress('Add Lemons to List')
      expect(screen.getByRole('group', { name: 'Usual amount for Lemons' }).closest('li')).not.toHaveClass(
        'is-pressing',
      )
      fireEvent.pointerUp(window)
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      fireEvent.click(screen.getByRole('button', { name: 'Increase amount' }))
      fireEvent.click(screen.getByRole('button', { name: 'Save amount for Lemons' }))
      const row = screen.getByRole('button', { name: 'Add Lemons to List' }).closest('li')
      expect(row).toHaveClass('is-highlighted')
      expect(screen.getByRole('status')).toHaveTextContent('Lemons usual amount set to quantity 2.')
      act(() => {
        vi.advanceTimersByTime(400)
      })
      expect(row).not.toHaveClass('is-highlighted')
    })
    it('does not open the editor when the press turns into a scroll', () => {
      vi.useFakeTimers()
      render(<CatalogTab {...props()} />)
      const button = screen.getByRole('button', { name: 'Add Lemons to List' })
      fireEvent.pointerDown(button, { pointerType: 'touch', clientX: 0, clientY: 0 })
      fireEvent.pointerMove(button, { pointerType: 'touch', clientX: 0, clientY: 30 })
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS)
      })
      expect(screen.queryByRole('group', { name: /Usual amount/ })).not.toBeInTheDocument()
    })
    it('offers a keyboard route, and Escape, tapping elsewhere, or tapping the name cancels without saving', async () => {
      const callbacks = props()
      render(<CatalogTab {...callbacks} />)
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'Set usual amount for Lemons' }))
      await user.click(screen.getByRole('button', { name: 'Increase amount' }))
      await user.keyboard('{Escape}')
      expect(screen.getByRole('button', { name: 'Add Lemons to List' })).toHaveFocus()
      await user.click(screen.getByRole('button', { name: 'Set usual amount for Apples' }))
      fireEvent.pointerDown(document.body)
      expect(screen.queryByRole('group', { name: /Usual amount/ })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Set usual amount for Peas' }))
      await user.click(screen.getByRole('button', { name: 'Cancel, keep the usual amount for Peas' }))
      expect(screen.getByRole('button', { name: 'Add Peas to List' })).toHaveFocus()
      expect(callbacks.onSaveAmount).not.toHaveBeenCalled()
    })
  })
})
