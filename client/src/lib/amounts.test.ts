import { describe, expect, it } from 'vitest'

import { describeAmount, formatAmount, getAmount } from './amounts'

describe('getAmount', () => {
  it('treats missing fields as 1 (count)', () => {
    expect(getAmount({})).toEqual({ quantity: 1, unit: 'count' })
    expect(getAmount({ quantity: 3 })).toEqual({ quantity: 3, unit: 'count' })
  })
})

describe('formatAmount and describeAmount', () => {
  it.each([
    [{ quantity: 1, unit: 'count' as const }, '', ''],
    [{ quantity: 2, unit: 'count' as const }, '×2', 'quantity 2'],
    [{ quantity: 1, unit: 'lb' as const }, '1 lb', '1 pound'],
    [{ quantity: 12, unit: 'oz' as const }, '12 oz', '12 ounces'],
  ])('labels %o as "%s" and says "%s"', (amount, label, spoken) => {
    expect(formatAmount(amount)).toBe(label)
    expect(describeAmount(amount)).toBe(spoken)
  })
})
