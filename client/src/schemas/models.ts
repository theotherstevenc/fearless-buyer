import { z } from 'zod'

export const nameSchema = z.string().trim().min(1, 'Enter a name.').max(100, 'Use 100 characters or fewer.')
export const sectionSchema = z.object({
  name: nameSchema,
  sortOrder: z.number().int().nonnegative(),
  itemCount: z.number().int().nonnegative(),
})
export const quantitySchema = z.number().int().positive('Quantity must be a whole number greater than zero.')
export const UNITS = ['count', 'lb', 'oz'] as const
export const unitSchema = z.enum(UNITS)
export const amountSchema = z.object({ quantity: quantitySchema, unit: unitSchema })
// Whole cents avoid floating-point rounding. The cap matches the security rules.
export const MAX_PRICE_CENTS = 999_999
export const priceCentsSchema = z.number().int().nonnegative().max(MAX_PRICE_CENTS)
// `quantity` and `unit` are the item's usual amount; both are omitted for the default of 1 (count).
// `priceCents` is an optional price per unit (each, per lb, or per oz), used only for list estimates.
export const catalogItemSchema = sectionSchema.omit({ itemCount: true }).extend({
  sectionId: z.string().min(1),
  quantity: quantitySchema.optional(),
  unit: unitSchema.optional(),
  priceCents: priceCentsSchema.optional(),
})
export const storeSchema = z.object({
  name: nameSchema,
  sortOrder: z.number().int().nonnegative(),
  sectionCount: z.number().int().nonnegative(),
})
// `unit` is omitted for counts.
export const selectionSchema = z.object({
  quantity: quantitySchema,
  unit: unitSchema.optional(),
  completed: z.boolean(),
})
export const tripEventSchema = z.object({
  id: z.string().min(1),
  before: z.boolean().nullable(),
  after: z.boolean().nullable(),
  at: z.number().int().nonnegative(),
})
export const activeListSchema = z.object({
  items: z.record(z.string(), selectionSchema),
  tripId: z.string().min(1).optional(),
  tripEvents: z.array(tripEventSchema).optional(),
})
export const orderingSchema = z.object({ revision: z.number().int().nonnegative() })
// The two-member policy is enforced by the provisioning script, not by clients.
export const householdSchema = z.object({ memberUids: z.array(z.string()).min(1) })

export interface Section extends z.infer<typeof sectionSchema> {
  id: string
}
export interface Store extends z.infer<typeof storeSchema> {
  id: string
}
export interface CatalogItem extends z.infer<typeof catalogItemSchema> {
  id: string
}
export type Unit = z.infer<typeof unitSchema>
export type Amount = z.infer<typeof amountSchema>
export type Selection = z.infer<typeof selectionSchema>
export type ActiveList = z.infer<typeof activeListSchema>
export type TripEvent = z.infer<typeof tripEventSchema>
export interface StoreData {
  storeId: string
  sections: Section[]
  catalog: CatalogItem[]
  list: ActiveList
  revision: number
}
export interface GroceryGroup {
  section: Section
  items: CatalogItem[]
}
