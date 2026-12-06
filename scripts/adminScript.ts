import { createInterface } from 'node:readline/promises'

/** An expected stop with a plain message; scripts print it without a stack trace. */
export class SetupError extends Error {}

export const fail = (message: string): never => {
  throw new SetupError(message)
}

// Rehearsals run against emulators with a demo- project; real runs must never use either.
export const checkTarget = (projectId: string): boolean => {
  const authEmulator = process.env.FIREBASE_AUTH_EMULATOR_HOST
  const firestoreEmulator = process.env.FIRESTORE_EMULATOR_HOST
  if (Boolean(authEmulator) !== Boolean(firestoreEmulator)) {
    fail('Set both FIREBASE_AUTH_EMULATOR_HOST and FIRESTORE_EMULATOR_HOST, or neither.')
  }
  const isRehearsal = Boolean(authEmulator)
  if (isRehearsal && !projectId.startsWith('demo-')) fail('Emulator rehearsals must use a demo- project ID.')
  if (!isRehearsal && projectId.startsWith('demo-'))
    fail('demo- projects are local only. Use the real project ID.')
  return isRehearsal
}

export const confirm = async (question: string): Promise<string> => {
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return await prompt.question(question)
  } finally {
    prompt.close()
  }
}

export const checkHouseholdId = (householdId: string): string =>
  /^[A-Za-z0-9_-]{1,100}$/.test(householdId)
    ? householdId
    : fail('Use letters, numbers, - or _ for --household.')

// A readable, stable store ID, e.g. "Trader Joe's" -> "trader-joes".
export const toStoreId = (name: string): string =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100) || fail('Use a store name with at least one letter or number.')
