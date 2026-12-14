import { describe, expect, it } from 'vitest'

import type { ActiveList, TripEvent } from '../schemas/models'
import { describeTripDuration, getTripTiming } from './tripTiming'

const event = (before: TripEvent['before'], after: TripEvent['after'], at: number): TripEvent => ({
  id: String(at),
  before,
  after,
  at,
})
const checked = { quantity: 1, completed: true }

describe('getTripTiming', () => {
  it('requires a checkmark to finish, not removing the only unchecked item', () => {
    const list: ActiveList = {
      items: { apples: checked },
      tripEvents: [event(false, true, 100), event(false, null, 200)],
    }
    expect(getTripTiming(list)).toBeNull()
  })

  it('keeps the first finish through reopening and checking again', () => {
    const list: ActiveList = {
      items: { apples: checked, lemons: checked },
      tripEvents: [
        event(false, true, 100),
        event(false, true, 300),
        event(true, false, 400),
        event(false, true, 500),
      ],
    }
    expect(getTripTiming(list)).toEqual({ startedAt: 100, finishedAt: 300 })
  })

  it('uses check timestamps even when the devices sync in a different order', () => {
    const list: ActiveList = {
      items: { apples: checked, lemons: checked },
      tripEvents: [event(false, true, 300), event(false, true, 100)],
    }
    expect(getTripTiming(list)).toEqual({ startedAt: 100, finishedAt: 300 })
  })

  it('does not invent a finish for a list checked off before timing was introduced', () => {
    expect(getTripTiming({ items: { apples: checked } })).toBeNull()
  })
})

describe('describeTripDuration', () => {
  it.each([
    [0, 'a fearless flash, under', '1 min'],
    [59_999, 'a fearless flash, under', '1 min'],
    [60_000, 'a lightning-fast', '1 min'],
    [1_104_000, 'a speedy', '18 mins'],
    [1_270_000, 'a speedy', '21 mins'],
    [1_750_000, 'just under', '30 mins'],
    [1_800_000, 'a fearless', '30 mins'],
    [2_700_000, 'a bold', '45 mins'],
    [3_550_000, 'just under', '1 hr'],
    [4_320_000, 'an epic', '1 hr 12 mins'],
    [90_000_000, 'an epic', '25 hrs'],
  ])('describes %d ms with a playful lead and a short duration', (durationMs, lead, duration) => {
    expect(describeTripDuration({ startedAt: 10, finishedAt: 10 + durationMs })).toMatchObject({
      lead,
      duration,
    })
  })

  it.each([
    [30_000, 'Fast and fearless. Nicely done.'],
    [1_270_000, 'Smooth moves. Enjoy the rest of your day.'],
    [4_320_000, 'Big trips are tough. You did it, so take a breather.'],
  ])('offers warmer encouragement as trips get longer (%d ms)', (durationMs, encouragement) => {
    expect(describeTripDuration({ startedAt: 0, finishedAt: durationMs }).encouragement).toBe(encouragement)
  })
})
