type ErrorSink = (context: string, error: unknown) => void

// Set once at startup (see services/errorLog.ts) so callers and their tests don't load Firebase.
let errorSink: ErrorSink | null = null

export const setErrorSink = (sink: ErrorSink | null): void => {
  errorSink = sink
}

/** Logs an error to the console and forwards it to the production error log, if one is installed. */
export const reportError = (context: string, error: unknown): void => {
  console.error(context, error)
  errorSink?.(context, error)
}
