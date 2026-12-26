'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createApp } = require('../server');

test('Test 3-C (3PSTEM): lab-manager exposes Vibe Coding XML option, shows CDN warnings, and BFF forwards mode=vibe_xml', async () => {
  const labJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'lab-manager.js'), 'utf8');
  assert.match(labJs, /Vibe Coding XML \(One-Screen Vanilla\)/);
  assert.match(labJs, /vibe_xml/);
  assert.match(labJs, /warnings/);

  let seenBody = null;
  const mockUpstream = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    if (req.url === '/api/sso/verify') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ authenticated: true, id: 1, username: 'admin', role: 'admin' }));
      return;
    }
    if (req.url === '/api/v1/stem/diagrams/chapter-prompt' && req.method === 'POST') {
      seenBody = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, prompt: '<educational_tool_builder>[MODE_B_VANILLA]</educational_tool_builder>' }));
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
  try {
    const res = await fetch(`${baseUrl}/bff/diagrams/chapter-prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer admin-sso' },
      body: JSON.stringify({ renderer: 'interactive_html', mode: 'vibe_xml', concept: 'กฎของเลนส์บาง' })
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(seenBody?.mode, 'vibe_xml');
    assert.match(body.prompt, /<educational_tool_builder>/);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => mockUpstream.close(resolve));
  }
});
