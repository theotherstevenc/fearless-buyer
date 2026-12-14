import { MAX_PRICE_CENTS } from '../schemas/models'
import type { ActiveList, CatalogItem, Unit } from '../schemas/models'
import { getAmount } from './amounts'

export type PriceParseResult =
  { isValid: true; priceCents: number | undefined } | { isValid: false; error: string }

export interface EstimatedTotal {
  totalCents: number
  pricedCount: number
  unpricedCount: number
}

// Dollars with an optional "$", thousands commas, and up to two decimal places: "3", "$3.5", ".99", "1,250.00".
const PRICE_PATTERN = /^\$?\s*((?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d{0,2})?)$/

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

const SPOKEN_UNIT_SUFFIXES: Record<Unit, string> = { count: '', lb: ' per pound', oz: ' per ounce' }
/** What one price covers, for the price field's label: "each", "per pound", "per ounce". */
export const PRICE_UNIT_NAMES: Record<Unit, string> = { count: 'each', lb: 'per pound', oz: 'per ounce' }

/** Reads a typed price. Blank means "no price"; anything else must be a dollar amount up to the cap. */
export const parsePrice = (input: string): PriceParseResult => {
  const text = input.trim()
  if (!text) return { isValid: true, priceCents: undefined }
  const match = PRICE_PATTERN.exec(text)
  const digits = match?.[1].replaceAll(',', '') ?? ''
  if (!/\d/.test(digits)) return { isValid: false, error: 'Enter a price like 3.99.' }
  const [dollars, cents = ''] = digits.split('.')
  const priceCents = Number(dollars || '0') * 100 + Number(cents.padEnd(2, '0'))
  if (priceCents > MAX_PRICE_CENTS)
    return { isValid: false, error: `Use ${formatPrice(MAX_PRICE_CENTS)} or less.` }
  return { isValid: true, priceCents }
}

/** "$3.99", "$1,250.00". */
export const formatPrice = (priceCents: number): string => USD.format(priceCents / 100)

/** The editable form of a saved price: "3.99", or empty when there is none. */
export const formatPriceInput = (priceCents: number | undefined): string =>
  priceCents === undefined ? '' : (priceCents / 100).toFixed(2)

/** Screen reader wording: "$3.99", "$3.99 per pound". */
export const describeUnitPrice = (priceCents: number, unit: Unit): string =>
  `${formatPrice(priceCents)}${SPOKEN_UNIT_SUFFIXES[unit]}`

/** Sums price × chosen quantity for every list item with a price, checked or not. */
export const getEstimatedTotal = (catalog: CatalogItem[], list: ActiveList): EstimatedTotal => {
  const prices = new Map(catalog.map((item) => [item.id, item.priceCents]))
  let totalCents = 0
  let pricedCount = 0
  let unpricedCount = 0
  for (const [itemId, selection] of Object.entries(list.items)) {
    const priceCents = prices.get(itemId)
    if (priceCents === undefined) {
      unpricedCount += 1
      continue
    }
    totalCents += priceCents * getAmount(selection).quantity
    pricedCount += 1
  }
  return { totalCents, pricedCount, unpricedCount }
}
