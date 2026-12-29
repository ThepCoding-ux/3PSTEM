'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { createApp } = require('../server');

test('Test 3-B: GET /bff/learning/mastery proxies BKT mastery with graceful fallback', async () => {
  let upstreamOk = true;
  const mockUpstream = http.createServer((req, res) => {
    if (req.url === '/api/sso/verify') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ authenticated: true, id: 7, username: 'student01', role: 'user' }));
      return;
    }
    if (req.url === '/api/v1/learning/mastery') {
      if (!upstreamOk) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, items: [{ topic_id: 'PHY-01', p_know: 0.82, scaffolding_mode: 'WIDE_WALLS_PF_CER' }] }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise(resolve => mockUpstream.listen(0, '127.0.0.1', resolve));
  const upstreamUrl = `http://127.0.0.1:${mockUpstream.address().port}`;

  const app = createApp({
    env: {
      ...process.env,
      CENTRAL_PORTAL_URL: upstreamUrl,
      CENTRAL_PORTAL_INTERNAL_URL: upstreamUrl,
      MOCK_API_INTERNAL_URL: upstreamUrl
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const headers = { Authorization: 'Bearer valid-sso' };

  try {
    const okRes = await fetch(`${baseUrl}/bff/learning/mastery`, { headers });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.items[0].scaffolding_mode, 'WIDE_WALLS_PF_CER');

    upstreamOk = false;
    const fbRes = await fetch(`${baseUrl}/bff/learning/mastery`, { headers });
    assert.equal(fbRes.status, 200);
    const fbJson = await fbRes.json();
    assert.equal(fbJson.fallback, true);
    assert.deepEqual(fbJson.items, []);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => mockUpstream.close(resolve));
  }
});

test('Test 3-B: Focus Runner resolves BKT-driven 5E-QPOCER auto state with manual override and LOW_FLOOR_WORKED fallback', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'focus-runner.js'), 'utf8');
  const ctx = {
    window: {},
    document: { createElement: () => ({}), addEventListener: () => {} },
    console
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(src, ctx);
  const runner = ctx.window.StemFocusRunner || ctx.StemFocusRunner;
  assert.equal(typeof runner?.resolveQpcerAutoState, 'function', 'resolveQpcerAutoState must be exported');
  assert.equal(typeof runner?.resolveQpcerDisplayState, 'function', 'resolveQpcerDisplayState must be exported');

  assert.deepEqual({ ...runner.resolveQpcerAutoState('LOW_FLOOR_WORKED') }, { mode: 'LOW_FLOOR_WORKED', expanded: false });
  assert.deepEqual({ ...runner.resolveQpcerAutoState('HIGH_CEILING_FADED_QPOCER') }, { mode: 'HIGH_CEILING_FADED_QPOCER', expanded: false });
  assert.deepEqual({ ...runner.resolveQpcerAutoState('WIDE_WALLS_PF_CER') }, { mode: 'WIDE_WALLS_PF_CER', expanded: false });
  assert.deepEqual({ ...runner.resolveQpcerAutoState('MASTERED_TRANSFER_FSRS') }, { mode: 'MASTERED_TRANSFER_FSRS', expanded: false });
  assert.deepEqual({ ...runner.resolveQpcerAutoState(null) }, { mode: 'LOW_FLOOR_WORKED', expanded: false });

  // Manual toggle overrides auto state
  assert.equal(runner.resolveQpcerDisplayState('MASTERED_TRANSFER_FSRS', true).expanded, true);
  assert.equal(runner.resolveQpcerDisplayState('LOW_FLOOR_WORKED', false).expanded, false);
});
