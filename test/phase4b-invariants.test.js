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

test('Test 4B-4: Zero-Emoji, Zero external CDN, Zero inline <script>/on*=, Zero-XSS & prefers-reduced-motion', () => {
  const targets = [
    'sandbox/libs/stem3d-helper.js',
    'sandbox/widget-sandbox.html',
    'sandbox/tools/periodic-table-data.js',
    'sandbox/tools/periodic-table-logic.js',
    'sandbox/tools/periodic-table-app.js',
    'sandbox/tools/pathway-engine-logic.js',
    'sandbox/tools/pathway-starters.js',
    'sandbox/tools/pathway-engine-app.js',
    'sandbox/tools/econ-market-logic.js',
    'sandbox/tools/econ-market-app.js',
    'public/js/flagship-tools.js',
    'public/js/resource-studio.js',
    'public/js/sandbox-runner.js',
    'public/js/templates-3d.js',
    'public/index.html',
    'public/app.css'
  ];

  for (const rel of targets) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `missing required file: ${rel}`);
    const src = fs.readFileSync(full, 'utf8');
    assert.doesNotMatch(src, EMOJI_RX, `Emoji disallowed in ${rel}`);
    assert.doesNotMatch(src, CDN_RX, `External CDN disallowed in ${rel}`);
    if (rel === 'public/index.html') {
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, 'public/index.html must have zero inline <script>');
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i, 'public/index.html must have zero inline on*=');
    }
  }

  for (const appRel of [
    'sandbox/tools/periodic-table-app.js',
    'sandbox/tools/pathway-engine-app.js',
    'sandbox/tools/econ-market-app.js'
  ]) {
    const src = fs.readFileSync(path.join(ROOT, appRel), 'utf8');
    assert.match(src, /prefers-reduced-motion/, `${appRel} must respect prefers-reduced-motion`);
  }

  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion/);
});

test('Test 4B-4: server serves /sandbox-libs/tools/* offline and keeps widget-sandbox CSP connect-src none', async t => {
  const app = createApp({ env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' } });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const toolFile of [
    'periodic-table-data.js',
    'periodic-table-logic.js',
    'periodic-table-app.js',
    'pathway-engine-logic.js',
    'pathway-starters.js',
    'pathway-engine-app.js',
    'econ-market-logic.js',
    'econ-market-app.js'
  ]) {
    const res = await fetch(`${baseUrl}/sandbox-libs/tools/${toolFile}`);
    assert.equal(res.status, 200, `/sandbox-libs/tools/${toolFile} must serve 200`);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  }

  const sandboxHtmlSrc = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  assert.match(sandboxHtmlSrc, /crossOrigin\s*=\s*['"]anonymous['"]/);
  assert.match(sandboxHtmlSrc, /!url\.includes\('\.\.'\)/);

  const sbRes = await fetch(`${baseUrl}/widget-sandbox.html`);
  assert.equal(sbRes.status, 200);
  const csp = sbRes.headers.get('content-security-policy') || '';
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
});

test('Test 4B-4: Flagship Tools catalog, Resource Studio Pathway JSON tab & index.html cache-bust wiring', () => {
  const tools = require(path.join(ROOT, 'public/js/flagship-tools.js'));
  assert.ok(tools.TOOLS.length >= 4, 'must export all 4 core flagship interactive tools');
  const ids = new Set(tools.TOOLS.map(t => t.id));
  for (const coreId of [
    'tool-econ-market-lab',
    'tool-pathway-bio-respiration',
    'tool-pathway-civics-checks',
    'tool-periodic-table-3d'
  ]) {
    assert.ok(ids.has(coreId), `missing core tool ${coreId}`);
  }
  for (const item of tools.TOOLS) {
    assert.equal(item.resource_kind, 'interactive_tool');
    if (!item.hostModule) {
      const spec = item.buildSpec();
      assert.ok(spec.html && spec.html.length > 0 && spec.html.length < 4096, `${item.id} HTML wrapper should be compact`);
      assert.doesNotMatch(spec.html, CDN_RX, `${item.id} wrapper must have 0 CDN`);
    }
  }

  const studioSrc = fs.readFileSync(path.join(ROOT, 'public/js/resource-studio.js'), 'utf8');
  assert.match(studioSrc, /Pathway \(JSON\)/, 'resource-studio.js must add Pathway (JSON) tab');
  assert.match(studioSrc, /interactive_tool/, 'resource-studio.js must handle interactive_tool launching');
  assert.match(studioSrc, /StemFlagshipTools/, 'resource-studio.js must integrate StemFlagshipTools');
  assert.match(studioSrc, /โหลดโครงร่างตัวอย่าง/, 'Pathway tab must offer sample JSON loader');

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(indexHtml, /\/app\.css\?v=(?:phase4[bcd]1|phase5[123]?|phase6)/);
  assert.match(indexHtml, /\/js\/templates-3d\.js\?v=(?:phase4[bcd]1|phase5[123]?|phase6)/);
  assert.match(indexHtml, /\/js\/sandbox-runner\.js\?v=(?:phase4[bcd]1|phase5[123]?|phase6)/);
  assert.match(indexHtml, /\/js\/flagship-tools\.js\?v=(?:phase4[bcd]1|phase5[123]?|phase6)/);
  assert.match(indexHtml, /\/js\/resource-studio\.js\?v=(?:phase4[bcd]1|phase5[123]?|phase6)/);
});
