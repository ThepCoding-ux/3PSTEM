'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createApp } = require('../server');

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org)/i;

test('Test 4D-4: UI/Security invariants, Sandbox CSP isolation, Host media-src blob: & BFF audio route', async t => {
  const files = [
    'public/js/mastery-ui.js',
    'public/js/english-audio-logic.js',
    'public/js/english-audio-lab.js',
    'sandbox/tools/geo-earth-logic.js',
    'sandbox/tools/geo-earth-app.js',
    'sandbox/tools/astro-sky-logic.js',
    'sandbox/tools/astro-sky-app.js',
    'public/js/flagship-tools.js',
    'public/js/resource-studio.js',
    'public/js/focus-runner.js',
    'public/js/study-home.js',
    'public/app.js',
    'public/index.html',
    'public/app.css'
  ];

  for (const rel of files) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `missing file: ${rel}`);
    const src = fs.readFileSync(full, 'utf8');
    assert.doesNotMatch(src, EMOJI_RX, `Emoji disallowed in ${rel}`);
    assert.doesNotMatch(src, CDN_RX, `External CDN disallowed in ${rel}`);
    if (rel === 'public/index.html') {
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i);
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i);
    }
  }

  for (const noInner of ['public/js/mastery-ui.js', 'public/js/english-audio-lab.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, noInner), 'utf8'), /\.innerHTML\b/, `${noInner} must not use innerHTML`);
  }

  for (const motionFile of ['sandbox/tools/geo-earth-app.js', 'sandbox/tools/astro-sky-app.js', 'public/app.css']) {
    assert.match(fs.readFileSync(path.join(ROOT, motionFile), 'utf8'), /prefers-reduced-motion/);
  }

  const idx = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  for (const asset of [
    /\/app\.css\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/mastery-ui\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/english-audio-logic\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/english-audio-lab\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/flagship-tools\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/resource-studio\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/focus-runner\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/js\/study-home\.js\?v=phase(?:4d1|5[123]?|6)/,
    /\/app\.js\?v=phase(?:4d1|5[123]?|6)/
  ]) {
    assert.match(idx, asset, `index.html missing cache-busted asset ${asset}`);
  }

  const sampleAudioHash = 'a'.repeat(64);
  const sampleAudioEtag = '"1e-1890abcd"';
  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' },
    fetchImpl: async (url, init = {}) => {
      const s = String(url);
      if (s.includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'u1', role: 'user' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (s.includes('/api/v1/stem/audio/synthesize')) {
        return new Response(JSON.stringify({ ok: true, mode: 'browser_speech', fallback: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      if (s.includes(`/api/v1/stem/assets/audio_cache/${sampleAudioHash}.opus`)) {
        const ifNoneMatch = init?.headers?.['if-none-match'] || init?.headers?.['If-None-Match'] || '';
        if (ifNoneMatch === sampleAudioEtag) {
          return new Response(null, {
            status: 304,
            headers: {
              'ETag': sampleAudioEtag,
              'Cache-Control': 'private, max-age=86400, immutable'
            }
          });
        }
        return new Response(Buffer.from('OggS-mock-opus'), {
          status: 200,
          headers: {
            'Content-Type': 'audio/opus',
            'ETag': sampleAudioEtag,
            'Cache-Control': 'private, max-age=86400, immutable',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
      return new Response('{}', { status: 404 });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const toolFile of ['geo-earth-logic.js', 'geo-earth-app.js', 'astro-sky-logic.js', 'astro-sky-app.js']) {
    const res = await fetch(`${baseUrl}/sandbox-libs/tools/${toolFile}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
  }

  const sb = await fetch(`${baseUrl}/widget-sandbox.html`);
  const sbCsp = sb.headers.get('content-security-policy') || '';
  assert.match(sbCsp, /connect-src 'none'/);
  assert.match(sbCsp, /object-src 'none'/);
  assert.match(sbCsp, /base-uri 'none'/);

  const rootRes = await fetch(`${baseUrl}/`, { headers: { Authorization: 'Bearer tok123' } });
  const hostCsp = rootRes.headers.get('content-security-policy') || '';
  assert.match(hostCsp, /media-src 'self' blob:/);
  assert.doesNotMatch(rootRes.headers.get('permissions-policy') || '', /microphone=\(\)/i);

  const audioBff = await fetch(`${baseUrl}/bff/audio/synthesize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok123' },
    body: JSON.stringify({ text: 'Hello', accent: 'en-US', speed: 1 })
  });
  assert.equal(audioBff.status, 200);
  assert.equal((await audioBff.json()).mode, 'browser_speech');

  const cachedAudioRes = await fetch(`${baseUrl}/bff/assets/audio_cache/${sampleAudioHash}.opus`, {
    headers: { Authorization: 'Bearer tok123' }
  });
  assert.equal(cachedAudioRes.status, 200);
  assert.equal(cachedAudioRes.headers.get('content-type'), 'audio/opus');
  assert.equal(cachedAudioRes.headers.get('etag'), sampleAudioEtag);
  assert.equal(cachedAudioRes.headers.get('cache-control'), 'private, max-age=86400, immutable');
  assert.equal(cachedAudioRes.headers.get('x-content-type-options'), 'nosniff');

  const cachedAudio304 = await fetch(`${baseUrl}/bff/assets/audio_cache/${sampleAudioHash}.opus`, {
    headers: { Authorization: 'Bearer tok123', 'If-None-Match': sampleAudioEtag }
  });
  assert.equal(cachedAudio304.status, 304);
});
