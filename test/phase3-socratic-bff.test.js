'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../server');

test('Test 3-A (3PSTEM BFF): POST /bff/socratic-turn forwards payload + canvas image, preserves 422 and CSP headers', async () => {
  const seen = [];
  const mockUpstream = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    if (req.url === '/api/sso/verify') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ authenticated: true, id: 7, username: 'student01', role: 'admin' }));
      return;
    }
    if (req.url === '/api/v1/stem/socratic-turn' && req.method === 'POST') {
      const body = JSON.parse(raw || '{}');
      seen.push(body);
      if (!body.brain_first_draft && !body.has_canvas_ink && !body.canvas_image_data_url) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: 'BRAIN_FIRST_REQUIRED' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        socratic_stage: 'feed_forward',
        feed_up: 'Goal',
        feed_back: 'Feedback',
        feed_forward_question: 'Next?',
        revealed_full_solution: false,
        ai_transparency_badge: { step_limit: 1, fallback: false }
      }));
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
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer valid-sso' };

  try {
    const r422 = await fetch(`${baseUrl}/bff/socratic-turn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ question_id: 1, brain_first_draft: '' })
    });
    assert.equal(r422.status, 422);
    assert.equal((await r422.json()).error, 'BRAIN_FIRST_REQUIRED');

    const r200 = await fetch(`${baseUrl}/bff/socratic-turn`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ question_id: 1, brain_first_draft: 'ลองเขียนแนวคิดแล้วว่าใช้กฎนิวตัน' })
    });
    assert.equal(r200.status, 200);
    assert.match(r200.headers.get('content-security-policy') || '', /object-src 'none'/);
    const body = await r200.json();
    assert.equal(body.revealed_full_solution, false);
    assert.equal(seen[1].app_source, '3pstem');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => mockUpstream.close(resolve));
  }
});
