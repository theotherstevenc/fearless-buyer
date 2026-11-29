import { addDoc, collection, serverTimestamp } from 'firebase/firestore'

import { auth, db, householdId } from '../lib/firebase'
import { reportError, setErrorSink } from '../lib/reportError'

// Keep these in step with the `errors` rule in firestore.rules.
const MAX_CONTEXT_LENGTH = 100
const MAX_MESSAGE_LENGTH = 1000
const MAX_STACK_LENGTH = 4000
const MAX_USER_AGENT_LENGTH = 300
// A failure loop on one phone must not flood the collection or the write quota.
const MAX_REPORTS_PER_PAGE_LOAD = 20

export interface ErrorReport {
  context: string
  message: string
  stack: string
  userAgent: string
}

const describe = (error: unknown): string => {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error) ?? String(error)
  } catch {
    return String(error)
  }
}

export const toErrorReport = (context: string, error: unknown, userAgent: string): ErrorReport => ({
  context: (context.trim() || 'Unknown error').slice(0, MAX_CONTEXT_LENGTH),
  message: describe(error).slice(0, MAX_MESSAGE_LENGTH),
  stack: (error instanceof Error ? (error.stack ?? '') : '').slice(0, MAX_STACK_LENGTH),
  userAgent: userAgent.slice(0, MAX_USER_AGENT_LENGTH),
})

/** Adds one report to the household's write-only error log. Members cannot read it back. */
export const writeErrorReport = async (report: ErrorReport, uid: string): Promise<void> => {
  await addDoc(collection(db, 'households', householdId, 'errors'), {
    ...report,
    uid,
    createdAt: serverTimestamp(),
  })
}

const sentKeys = new Set<string>()

const sendToErrorLog = (context: string, error: unknown): void => {
  // The rules only accept reports from household members, so signed-out failures stay in the console.
  const uid = auth.currentUser?.uid
  if (!uid || sentKeys.size >= MAX_REPORTS_PER_PAGE_LOAD) return
  const report = toErrorReport(context, error, navigator.userAgent)
  const key = `${report.context}|${report.message}`
  if (sentKeys.has(key)) return
  sentKeys.add(key)
  // Not awaited: offline, the write waits in the local cache and syncs later.
  // Logged with console.error, not reportError, so a failing report can't trigger another.
  writeErrorReport(report, uid).catch((failure: unknown) =>
    console.error('Could not send error report', failure),
  )
}

const handleWindowError = (event: ErrorEvent): void => {
  reportError('Uncaught error', event.error ?? event.message)
}

const handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
  reportError('Unhandled promise rejection', event.reason)
}

// Fires for report-only violations too, which is how the trial Content-Security-Policy reaches us.
const handleSecurityPolicyViolation = (event: SecurityPolicyViolationEvent): void => {
  reportError('Content Security Policy violation', `${event.effectiveDirective} blocked ${event.blockedURI}`)
}

/** Sends reported and uncaught errors to Firestore. Returns a function that stops capturing. */
export const startErrorCapture = (): (() => void) => {
  setErrorSink(sendToErrorLog)
  window.addEventListener('error', handleWindowError)
  window.addEventListener('unhandledrejection', handleUnhandledRejection)
  document.addEventListener('securitypolicyviolation', handleSecurityPolicyViolation)
  return () => {
    setErrorSink(null)
    window.removeEventListener('error', handleWindowError)
    window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    document.removeEventListener('securitypolicyviolation', handleSecurityPolicyViolation)
  }
}
