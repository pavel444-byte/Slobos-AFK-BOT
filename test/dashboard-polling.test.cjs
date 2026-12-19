const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/\\([$`])/g, '$1');
const flush = () => new Promise(resolve => setImmediate(resolve));

function start(hidden) {
  const document = new EventTarget();
  const elements = new Map();
  const timers = new Map();
  const calls = [];
  let seq = 0;
  document.hidden = hidden;
  document.getElementById = id => {
    if (!elements.has(id)) elements.set(id, { style: {} });
    return elements.get(id);
  };
  const timer = (fn, ms, repeats = false) => {
    const id = ++seq;
    timers.set(id, { fn, ms, repeats });
    return id;
  };
  vm.runInNewContext(inline, {
    document, AbortController,
    fetch: (url, options) => new Promise((resolve, reject) => {
      const signal = options?.signal;
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
      calls.push({ url, signal, respond: (data, ok = true) => resolve({ ok, json: async () => data }) });
    }),
    setTimeout: timer,
    clearTimeout: id => timers.delete(id),
    setInterval: (fn, ms) => timer(fn, ms, true),
  });
  return {
    calls, elements, timers,
    visibility(value) {
      document.hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    run(ms) {
      for (const [id, entry] of [...timers]) {
        if (entry.ms !== ms) continue;
        if (!entry.repeats) timers.delete(id);
        entry.fn();
      }
    },
  };
}

test('a hidden dashboard makes no health requests and refreshes once on return', async () => {
  const fixture = start(true);
  assert.equal(fixture.calls.length, 0);
  fixture.visibility(false);
  fixture.visibility(false);
  assert.equal(fixture.calls.length, 1);
  assert.equal(fixture.calls[0].url, '/health');
  fixture.calls[0].respond({ status: 'connected', uptime: 62, coords: { x: 1.5, y: 64, z: -3 } });
  await flush();
  assert.equal(fixture.elements.get('uptime-text').innerText, '0h 1m 2s');
  assert.equal(fixture.elements.get('coords-text').innerText, 'Coords: 1, 64, -3');
  assert.deepEqual([...fixture.timers.values()].map(t => t.ms), [5000]);
});

test('a slow health request cannot overlap and the timeout permits recovery', async () => {
  const fixture = start(false);
  assert.deepEqual([...fixture.timers.values()].map(t => t.ms), [8000]);
  fixture.run(1000);
  fixture.run(5000);
  assert.equal(fixture.calls.length, 1);
  fixture.run(8000);
  await flush();
  assert.equal(fixture.calls[0].signal.aborted, true);
  assert.equal(fixture.elements.get('status-text').innerText, 'System Offline');
  fixture.run(5000);
  assert.equal(fixture.calls.length, 2);
});

test('hiding aborts the pending fetch without writing a false offline state', async () => {
  const fixture = start(false);
  fixture.visibility(true);
  await flush();
  assert.equal(fixture.calls[0].signal?.aborted, true);
  assert.equal(fixture.elements.has('status-text'), false);
  assert.equal(fixture.timers.size, 0);
  fixture.visibility(false);
  assert.equal(fixture.calls.length, 2);
});
