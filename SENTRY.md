# Sentry error reporting

This integration reports bot errors, uncaught exceptions and rejected promises. Configure SENTRY_DSN from the matching MineGeo project. Leave the variable unset to disable reporting. Keep credentials and DSNs out of version control.

Reports retain exception types and stack frames. Exception messages are removed to protect player data. Tracing and log forwarding are off.

Run `node tests/sentry-smoke.mjs` from the project root after npm ci. The test uses a local receiver.
