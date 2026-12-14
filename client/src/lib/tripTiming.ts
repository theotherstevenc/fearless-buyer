import type { ActiveList } from '../schemas/models'

export interface TripTiming {
  startedAt: number
  finishedAt: number
}

export const getTripId = (list: ActiveList): string => list.tripId ?? 'legacy'

export const getTripTiming = (list: ActiveList): TripTiming | null => {
  const events = list.tripEvents
  if (!events?.length) return null

  // Walk back from the current unchecked count. Each event carries the state it replaced,
  // so this also works for lists that already had checkmarks before timing was introduced.
  let unchecked = Object.values(list.items).filter((entry) => !entry.completed).length
  let finishIndex = -1
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const { before, after } = events[index]
    if (unchecked === 0 && before === false && after === true) finishIndex = index
    unchecked += Number(before === false) - Number(after === false)
  }
  if (finishIndex === -1) return null

  // Offline checkmarks can sync out of wall-clock order. Use the first and last
  // recorded check times through the first finish, not the time the writes synced.
  let startedAt = events[finishIndex].at
  let finishedAt = startedAt
  for (let index = 0; index < finishIndex; index += 1) {
    const { before, after, at } = events[index]
    if (before === false && after === true) {
      startedAt = Math.min(startedAt, at)
      finishedAt = Math.max(finishedAt, at)
    }
  }
  return { startedAt, finishedAt }
}

export interface TripDurationPhrase {
  lead: string
  duration: string
  encouragement: string
}

const JUST_UNDER_SECONDS = 90
const pluralize = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`

const describePace = (minutes: number): string => {
  if (minutes < 10) return 'a lightning-fast'
  if (minutes < 25) return 'a speedy'
  if (minutes < 45) return 'a fearless'
  return 'a bold'
}

// Longer trips are often the harder ones, so they get the warmest words.
const describeEncouragement = (minutes: number): string => {
  if (minutes < 1) return 'Fast and fearless. Nicely done.'
  if (minutes < 10) return 'In and out like a pro.'
  if (minutes < 25) return 'Smooth moves. Enjoy the rest of your day.'
  if (minutes < 45) return 'Every item, handled. Be proud of that.'
  if (minutes < 60) return 'That was a lot, and you saw it through.'
  return 'Big trips are tough. You did it, so take a breather.'
}

// Celebrates the trip with a playful lead and a short, rounded duration rather than an exact
// stopwatch time. The duration stays brief because it is shown in large type.
export const describeTripDuration = ({ startedAt, finishedAt }: TripTiming): TripDurationPhrase => {
  const seconds = Math.floor((finishedAt - startedAt) / 1000)
  const minutes = Math.floor(seconds / 60)
  const encouragement = describeEncouragement(minutes)
  if (seconds < 60) return { lead: 'a fearless flash, under', duration: '1 min', encouragement }

  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const remainder = minutes % 60
    const duration = [pluralize(hours, 'hr'), remainder && pluralize(remainder, 'min')]
      .filter(Boolean)
      .join(' ')
    return { lead: 'an epic', duration, encouragement }
  }

  const nextMark = Math.ceil((seconds + 1) / 300) * 300
  if (minutes >= 9 && nextMark - seconds <= JUST_UNDER_SECONDS) {
    return {
      lead: 'just under',
      duration: nextMark === 3600 ? '1 hr' : `${nextMark / 60} mins`,
      encouragement,
    }
  }
  return { lead: describePace(minutes), duration: pluralize(minutes, 'min'), encouragement }
}
