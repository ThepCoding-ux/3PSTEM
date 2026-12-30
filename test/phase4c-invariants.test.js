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

test('Test 4C-4 (3PSTEM): Phase 4C UI/Security invariants (Zero-Emoji, Zero CDN, Zero inline script, prefers-reduced-motion, cache-bust)', async t => {
  const files = [
    'public/js/zoomable-chart.js',
    'public/js/dual-lab-viewer.js',
    'public/js/ai-lab-studio.js',
    'public/js/resource-studio.js',
    'public/js/lab-manager.js',
    'public/js/focus-runner.js',
    'sandbox/tools/econ-market-app.js',
    'sandbox/widget-sandbox.html',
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
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, 'no inline <script> in index.html');
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i, 'no inline on*= in index.html');
    }
  }

  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'public/js/zoomable-chart.js'), 'utf8'), /\.innerHTML\b/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/js/dual-lab-viewer.js'), 'utf8'), /prefers-reduced-motion/);
  assert.match(fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8'), /prefers-reduced-motion/);

  const idx = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(idx, /\/app\.css\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/zoomable-chart\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/dual-lab-viewer\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/ai-lab-studio\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/resource-studio\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/lab-manager\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);
  assert.match(idx, /\/js\/focus-runner\.js\?v=(?:phase4[cd]1|phase5[123]?|phase6)/);

  const app = createApp({ env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' } });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const sb = await fetch(`http://127.0.0.1:${server.address().port}/widget-sandbox.html`);
  assert.match(sb.headers.get('content-security-policy') || '', /connect-src 'none'/);
});
