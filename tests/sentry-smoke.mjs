import assert from 'node:assert/strict'
import http from 'node:http'
import { gunzipSync } from 'node:zlib'
import { flush } from '@sentry/node'

let envelope = ''
const server = http.createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const data = Buffer.concat(chunks)
  envelope = (req.headers['content-encoding'] === 'gzip' ? gunzipSync(data) : data).toString()
  res.end('{}')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
try {
  process.env.SENTRY_DSN = 'http://abc@127.0.0.1:' + server.address().port + '/1'
  const { reportFailure } = await import('../monitor.js')
  reportFailure(new TypeError('private-player-token'))
  await flush(4000)
  assert.match(envelope, /TypeError/)
  assert.doesNotMatch(envelope, /private-player-token/)
} finally {
  server.close()
}
