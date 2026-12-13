import { FirebaseError } from 'firebase/app'
import { describe, expect, it } from 'vitest'

import { activeListSchema } from '../schemas/models'
import { fixtureData } from '../test/fixtures'
import { changeSelection, getErrorMessage, groupGroceries, sortItemsByName, sortSections } from './groceries'

describe('sortItemsByName', () => {
  it('orders by name ignoring case and reading numbers naturally, breaking ties by ID, without changing the input', () => {
    const items = [
      { id: 'c', name: 'eggs 12', sectionId: 's', sortOrder: 0 },
      { id: 'b', name: 'Apples', sectionId: 's', sortOrder: 1 },
      { id: 'a', name: 'apples', sectionId: 's', sortOrder: 2 },
      { id: 'd', name: 'Eggs 6', sectionId: 's', sortOrder: 3 },
    ]

    expect(sortItemsByName(items).map((item) => item.id)).toEqual(['a', 'b', 'd', 'c'])
    expect(items.map((item) => item.id)).toEqual(['c', 'b', 'a', 'd'])
  })
})

describe('sortSections', () => {
  it('orders by route position, breaking ties by ID, without changing the input', () => {
    const sections = [
      { id: 'b', name: 'Bakery', sortOrder: 1, itemCount: 0 },
      { id: 'z', name: 'Frozen', sortOrder: 0, itemCount: 0 },
      { id: 'a', name: 'Produce', sortOrder: 1, itemCount: 0 },
    ]

    expect(sortSections(sections).map((section) => section.id)).toEqual(['z', 'a', 'b'])
    expect(sections.map((section) => section.id)).toEqual(['b', 'z', 'a'])
  })
})

describe('groupGroceries', () => {
  it('uses store route and custom item order rather than alphabetical order', () => {
    const groups = groupGroceries(fixtureData.sections, fixtureData.catalog, fixtureData.list, 'catalog')
    expect(groups.map((group) => group.section.name)).toEqual(['Produce', 'Frozen'])
    expect(groups[0].items.map((item) => item.name)).toEqual(['Lemons', 'Apples'])
  })
  it('hides selected groceries from catalog even when completed and preserves search order', () => {
    const list = { items: { lemons: { quantity: 3, completed: true } } }
    const catalog = groupGroceries(fixtureData.sections, fixtureData.catalog, list, 'catalog', '  a ')
    expect(catalog.flatMap((group) => group.items.map((item) => item.name))).toEqual(['Apples', 'Peas'])
    const selected = groupGroceries(fixtureData.sections, fixtureData.catalog, list, 'list')
    expect(selected[0].items[0].name).toBe('Lemons')
  })
  it('management includes selected groceries and empty sections', () => {
    const list = changeSelection(fixtureData.list, 'lemons', { type: 'select' })
    const groups = groupGroceries(fixtureData.sections, fixtureData.catalog, list, 'manage')
    expect(groups).toHaveLength(3)
    expect(groups[0].items).toHaveLength(2)
    expect(groups[2].items).toHaveLength(0)
  })
})

describe('changeSelection', () => {
  it('selects once, preserves quantity on repeat selection, and does not mutate input', () => {
    const first = changeSelection(fixtureData.list, 'lemons', { type: 'select' })
    const multiple = changeSelection(first, 'lemons', { type: 'quantity', quantity: 3 })
    expect(changeSelection(multiple, 'lemons', { type: 'select' })).toEqual(multiple)
    expect(fixtureData.list.items).toEqual({})
  })
  it('copies the usual amount when selecting, leaving the unit out for counts', () => {
    const weighed = changeSelection(fixtureData.list, 'lemons', {
      type: 'select',
      amount: { quantity: 2, unit: 'lb' },
    })
    expect(weighed.items.lemons).toEqual({ quantity: 2, unit: 'lb', completed: false })
    const counted = changeSelection(fixtureData.list, 'lemons', {
      type: 'select',
      amount: { quantity: 3, unit: 'count' },
    })
    expect(counted.items.lemons).toEqual({ quantity: 3, completed: false })
  })
  it('sets completion without affecting quantity or other selections', () => {
    const list = {
      items: { lemons: { quantity: 3, completed: false }, apples: { quantity: 1, completed: false } },
    }
    const updated = changeSelection(list, 'lemons', { type: 'complete', completed: true })
    expect(updated.items.lemons).toEqual({ quantity: 3, completed: true })
    expect(updated.items.apples).toEqual(list.items.apples)
    expect(changeSelection(updated, 'lemons', { type: 'remove' }).items).toEqual({
      apples: list.items.apples,
    })
  })
  it('rejects editing a removed item rather than resurrecting it', () => {
    expect(() => changeSelection(fixtureData.list, 'lemons', { type: 'quantity', quantity: 2 })).toThrow(
      'removed',
    )
  })
})

describe('activeListSchema', () => {
  it.each([0, -1, 1.5, NaN])('rejects invalid quantity %s', (quantity) => {
    expect(activeListSchema.safeParse({ items: { lemons: { quantity, completed: false } } }).success).toBe(
      false,
    )
  })
})

describe('getErrorMessage', () => {
  it('describes Firebase errors by code with load or save wording', () => {
    const offline = new FirebaseError('unavailable', 'Failed to get document because the client is offline.')
    expect(getErrorMessage(offline, 'load')).toBe(
      'Could not load your household. Check your connection and try again.',
    )
    expect(getErrorMessage(offline)).toBe('Could not save. Check your connection and try again.')
    expect(
      getErrorMessage(new FirebaseError('permission-denied', 'Missing or insufficient permissions.')),
    ).toBe('Your account does not have access to this household.')
    expect(getErrorMessage(new FirebaseError('internal', 'INTERNAL ASSERTION FAILED'))).toBe(
      'Could not save. Please try again.',
    )
  })

  it('hides schema details and keeps app-written messages', () => {
    const invalid = activeListSchema.safeParse({ items: 'none' })
    expect(invalid.success).toBe(false)
    expect(getErrorMessage(invalid.error, 'load')).toBe(
      'Could not load your household. Some household data is invalid.',
    )
    expect(getErrorMessage(new Error('This item was removed from the list.'))).toBe(
      'This item was removed from the list.',
    )
  })
})
