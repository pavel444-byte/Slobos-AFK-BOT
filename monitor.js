const Sentry = require('@sentry/node')

const dsn = process.env.SENTRY_DSN
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    release: process.env.SENTRY_RELEASE || process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT,
    defaultIntegrations: false,
    beforeSend: scrub
  })
}

function scrub(event) {
  if (!event.exception?.values?.length) return null
  // Keep the error class and code locations, never player input or URLs.
  for (const error of event.exception.values) {
    delete error.value
    for (const frame of error.stacktrace?.frames || []) {
      if (frame.filename) frame.filename = frame.filename.split(/[?#]/)[0]
      delete frame.vars
      delete frame.context_line
      delete frame.pre_context
      delete frame.post_context
    }
  }
  return {
    event_id: event.event_id, timestamp: event.timestamp, level: event.level,
    release: event.release, environment: event.environment, platform: event.platform,
    exception: event.exception
  }
}

function reportFailure(error) {
  if (dsn && error instanceof Error) return Sentry.captureException(error)
}
module.exports = { reportFailure }
