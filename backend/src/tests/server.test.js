const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../server');

let server;
let base;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});

after(() => server.close());

test('health returns JSON and allows the configured frontend', async () => {
  const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  const response = await fetch(base + '/api/health', { headers: { origin } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('home route still works and unrelated origins get no CORS grant', async () => {
  const response = await fetch(base, { headers: { origin: 'https://example.org' } });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(await response.json(), { message: 'Business Automation Agent is running' });
});

test('missing routes return JSON', async () => {
  const response = await fetch(base + '/missing');
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Route not found' });
});

for (const [body, status, error] of [
  ['{', 400, 'Invalid JSON'],
  [JSON.stringify({ data: 'x'.repeat(102400) }), 413, 'Request body too large'],
]) {
  test(error, async () => {
    const response = await fetch(base, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
  });
}
