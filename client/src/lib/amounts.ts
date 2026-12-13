import type { Amount, Unit } from '../schemas/models'

export const DEFAULT_AMOUNT: Amount = { quantity: 1, unit: 'count' }

export const UNIT_LABELS: Record<Unit, string> = { count: 'ct', lb: 'lb', oz: 'oz' }
export const UNIT_NAMES: Record<Unit, string> = { count: 'count', lb: 'pounds', oz: 'ounces' }

const SPOKEN_UNITS: Record<Exclude<Unit, 'count'>, [string, string]> = {
  lb: ['pound', 'pounds'],
  oz: ['ounce', 'ounces'],
}

/** Reads the amount from a catalog item or list entry; missing fields mean 1 (count). */
export const getAmount = (source: { quantity?: number; unit?: Unit }): Amount => ({
  quantity: source.quantity ?? DEFAULT_AMOUNT.quantity,
  unit: source.unit ?? DEFAULT_AMOUNT.unit,
})

export const isDefaultAmount = ({ quantity, unit }: Amount): boolean =>
  quantity === DEFAULT_AMOUNT.quantity && unit === DEFAULT_AMOUNT.unit

/** Short visible label: "×2", "3 lb". Empty for the default amount, so most rows show nothing. */
export const formatAmount = (amount: Amount): string => {
  if (isDefaultAmount(amount)) return ''
  return amount.unit === 'count' ? `×${amount.quantity}` : `${amount.quantity} ${UNIT_LABELS[amount.unit]}`
}

/** Screen reader wording: "quantity 2", "1 pound". Empty for the default amount. */
export const describeAmount = (amount: Amount): string => {
  if (isDefaultAmount(amount)) return ''
  if (amount.unit === 'count') return `quantity ${amount.quantity}`
  const [singular, plural] = SPOKEN_UNITS[amount.unit]
  return `${amount.quantity} ${amount.quantity === 1 ? singular : plural}`
}
