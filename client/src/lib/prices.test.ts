import { describe, expect, it } from 'vitest'

import { fixtureData } from '../test/fixtures'
import { describeUnitPrice, formatPriceInput, getEstimatedTotal, parsePrice } from './prices'

describe('parsePrice', () => {
  it.each([
    ['', undefined],
    ['  ', undefined],
    ['3', 300],
    ['3.5', 350],
    ['$3.99', 399],
    ['.99', 99],
    ['3.', 300],
    ['0', 0],
    ['1,250.00', 125000],
    ['9999.99', 999999],
  ])('reads "%s" as %s cents', (input, priceCents) => {
    expect(parsePrice(input)).toEqual({ isValid: true, priceCents })
  })

  it.each(['abc', '.', '$', '-1', '3.999', '1,25', '3 99'])('rejects "%s"', (input) => {
    expect(parsePrice(input)).toEqual({ isValid: false, error: 'Enter a price like 3.99.' })
  })

  it('rejects prices over the cap', () => {
    expect(parsePrice('10000')).toEqual({ isValid: false, error: 'Use $9,999.99 or less.' })
  })
})

describe('formatPriceInput and describeUnitPrice', () => {
  it('formats saved cents for editing and display', () => {
    expect(formatPriceInput(undefined)).toBe('')
    expect(formatPriceInput(350)).toBe('3.50')
    expect(describeUnitPrice(399, 'count')).toBe('$3.99')
    expect(describeUnitPrice(125000, 'lb')).toBe('$1,250.00 per pound')
  })
})

describe('getEstimatedTotal', () => {
  it('multiplies each listed price by its quantity and counts unpriced items', () => {
    const catalog = fixtureData.catalog.map((item) =>
      item.id === 'apples'
        ? { ...item, priceCents: 125 }
        : item.id === 'peas'
          ? { ...item, priceCents: 299 }
          : item,
    )
    const list = {
      items: {
        apples: { quantity: 3, completed: true },
        peas: { quantity: 2, unit: 'lb' as const, completed: false },
        lemons: { quantity: 1, completed: false },
      },
    }

    expect(getEstimatedTotal(catalog, list)).toEqual({ totalCents: 973, pricedCount: 2, unpricedCount: 1 })
  })
})
