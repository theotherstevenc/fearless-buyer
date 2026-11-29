import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const firebase = vi.hoisted(() => ({ auth: { currentUser: { uid: 'buyer-one' } as { uid: string } | null } }))
const addDoc = vi.hoisted(() => vi.fn())

vi.mock('firebase/firestore', () => ({
  addDoc,
  collection: vi.fn(() => 'errors-collection'),
  serverTimestamp: vi.fn(() => 'server-time'),
}))
vi.mock('../lib/firebase', () => ({ auth: firebase.auth, db: {}, householdId: 'home' }))

type ErrorLogModule = typeof import('./errorLog')
type ReportErrorModule = typeof import('../lib/reportError')

let errorLog: ErrorLogModule
let reporting: ReportErrorModule
let stopCapture: () => void

beforeEach(async () => {
  // Fresh modules so each test starts with an empty dedupe set.
  vi.resetModules()
  addDoc.mockReset().mockResolvedValue({})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  firebase.auth.currentUser = { uid: 'buyer-one' }
  errorLog = await import('./errorLog')
  reporting = await import('../lib/reportError')
  stopCapture = errorLog.startErrorCapture()
})

afterEach(() => {
  stopCapture()
  vi.restoreAllMocks()
})

describe('toErrorReport', () => {
  it('describes errors and non-error values and trims long text to the rule limits', () => {
    const error = new TypeError('x'.repeat(2000))
    const report = errorLog.toErrorReport('  ', error, 'u'.repeat(500))
    expect(report.context).toBe('Unknown error')
    expect(report.message).toHaveLength(1000)
    expect(report.message.startsWith('TypeError: x')).toBe(true)
    expect(report.userAgent).toHaveLength(300)
    expect(errorLog.toErrorReport('Save failed', { code: 7 }, '').message).toBe('{"code":7}')
    expect(errorLog.toErrorReport('Save failed', 'offline', '').stack).toBe('')
  })
})

describe('startErrorCapture', () => {
  it('sends a repeated failure once with the signed-in member as author', () => {
    reporting.reportError('Save failed', new Error('boom'))
    reporting.reportError('Save failed', new Error('boom'))
    expect(addDoc).toHaveBeenCalledTimes(1)
    expect(addDoc.mock.calls[0][1]).toMatchObject({
      context: 'Save failed',
      message: 'Error: boom',
      uid: 'buyer-one',
      createdAt: 'server-time',
    })
  })
  it('keeps signed-out failures in the console only', () => {
    firebase.auth.currentUser = null
    reporting.reportError('Login failed', new Error('wrong password'))
    expect(addDoc).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith('Login failed', expect.any(Error))
  })
  it('stops sending after twenty distinct reports in one page load', () => {
    for (let index = 0; index < 25; index += 1) reporting.reportError('Save failed', `failure ${index}`)
    expect(addDoc).toHaveBeenCalledTimes(20)
  })
  it('forwards uncaught errors and Content Security Policy violations', () => {
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('render loop') }))
    const violation = Object.assign(new Event('securitypolicyviolation'), {
      effectiveDirective: 'connect-src',
      blockedURI: 'https://example.com',
    })
    document.dispatchEvent(violation)
    expect(addDoc.mock.calls.map(([, data]) => (data as { message: string }).message)).toEqual([
      'Error: render loop',
      'connect-src blocked https://example.com',
    ])
  })
})
