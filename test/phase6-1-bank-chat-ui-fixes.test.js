'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { createApp } = require('../server');

const ROOT = path.resolve(__dirname, '..');

function runImpeccableDetect(files, cwd) {
  const args = ['detect', '--no-advisory', ...files];
  try {
    return execFileSync('npx', ['--no-install', 'impeccable', ...args], { cwd, encoding: 'utf8' });
  } catch (err) {
    const npxRoot = path.join(os.homedir(), '.npm', '_npx');
    if (fs.existsSync(npxRoot)) {
      for (const dir of fs.readdirSync(npxRoot)) {
        const bin = path.join(npxRoot, dir, 'node_modules', '.bin', 'impeccable');
        if (fs.existsSync(bin)) {
          return execFileSync(bin, args, { cwd, encoding: 'utf8' });
        }
      }
    }
    throw err;
  }
}

function makeFakeElement(tag) {
  const el = {
    tagName: String(tag).toUpperCase(),
    className: '',
    textContent: '',
    children: [],
    dataset: {},
    attrs: {},
    isConnected: true,
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {}
  };
  return el;
}

test('Test 6.1-A (3PSTEM P0): StemBankView.mountShell returns live subHost so /bank NEVER crashes on bankHost.append across all 5 zones', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/js/bank-view.js'), 'utf8');
  const host = {
    addEventListener() {},
    removeEventListener() {},
    document: { createElement: makeFakeElement },
    StemMotionUX: { bindSlidingIndicator() {}, animateDigitReel(el, n) { el.textContent = String(n); } }
  };
  const ctx = vm.createContext({ globalThis: host, window: host, document: host.document });
  vm.runInContext(src, ctx);

  assert.equal(typeof host.StemBankView?.mountShell, 'function');
  const container = makeFakeElement('section');
  const mounted = host.StemBankView.mountShell(container, {
    activeSubView: 'sets',
    api: async () => ({ ok: true, bank_total: 12, archive_total: 816470, exam_sets_count: 5, lab_queue_ready: 8, error_open_count: 2 }),
    onSelectSubView() {}
  });

  assert.ok(mounted && mounted.subHost, 'mountShell MUST return mounted.subHost Element');
  assert.equal(typeof mounted.subHost.append, 'function', 'mounted.subHost must support .append()');
  for (const zone of ['sets', 'bank', 'archive', 'freehand', 'errors']) {
    const child = makeFakeElement('div');
    child.dataset.zone = zone;
    assert.doesNotThrow(() => mounted.subHost.append(child), `Appending ${zone} into subHost must not throw`);
  }
  assert.equal(mounted.subHost.children.length, 5);
});

test('Test 6.1-B (3PSTEM): 2D Problem Lab has Play/Fullscreen/Admin Delete actions, BFF allows DELETE /bff/registry/:id (Guardrail a), and ai-lab-studio guards double-submit', async t => {
  const rsJs = fs.readFileSync(path.join(ROOT, 'public/js/resource-studio.js'), 'utf8');
  const aiJs = fs.readFileSync(path.join(ROOT, 'public/js/ai-lab-studio.js'), 'utf8');

  assert.match(rsJs, /item\.resource_kind\s*===\s*['"]2d_problem_lab['"]/, 'resource-studio.js must handle 2d_problem_lab viewer');
  assert.match(rsJs, /เปิดเล่น Lab/, '2d_problem_lab card must expose เปิดเล่น Lab button');
  assert.match(rsJs, /StemDualLabViewer/, '2d_problem_lab play button must mount StemDualLabViewer');
  assert.match(rsJs, /DELETE[\s\S]{0,120}\/registry\/|\/registry\/[\s\S]{0,120}DELETE/, 'resource-studio.js must support DELETE /registry/:id');
  assert.match(rsJs, /isAdmin[\s\S]{0,300}ลบ/, 'Delete button must be gated by isAdmin');
  assert.match(rsJs, /opts\.isAdmin[\s\S]{0,80}host\.engineInfo\?\.is_admin/, 'resource-studio.js must resolve isAdmin from opts, window.engineInfo, or /ai');
  const wbJs = fs.readFileSync(path.join(ROOT, 'public/workbench.js'), 'utf8');
  assert.match(wbJs, /window\.engineInfo\s*=\s*engineInfo/, 'workbench.js must mirror engineInfo onto window.engineInfo');
  assert.match(aiJs, /let\s+saving\s*=\s*false/, 'ai-lab-studio.js must lock double-submit with saving flag');

  // Guardrail (a): BFF DELETE /bff/registry/:id forwards cleanly to 3PMock
  const seen = [];
  const sampleUuid = '11111111-2222-4333-8444-555555555555';
  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site', MOCK_API_INTERNAL_URL: 'http://mock.internal:3090' },
    fetchImpl: async (url, opts) => {
      seen.push({ url: String(url), method: opts?.method || 'GET' });
      if (String(url).includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'admin', role: 'admin' }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      if (String(url).endsWith(`/api/v1/stem/registry/${sampleUuid}`) && opts?.method === 'DELETE') {
        return new Response(JSON.stringify({ ok: true, deleted: true }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response('{}', { status: 404 });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const delRes = await fetch(`http://127.0.0.1:${server.address().port}/bff/registry/${sampleUuid}`, {
    method: 'DELETE',
    headers: { Authorization: 'Bearer tok123' }
  });
  assert.equal(delRes.status, 200, 'DELETE /bff/registry/:id must return HTTP 200');
  assert.ok(seen.some(s => s.method === 'DELETE' && s.url.endsWith(`/api/v1/stem/registry/${sampleUuid}`)));
});

test('Test 6.1-C (3PSTEM): /chat CSS alignment & sticky composer, Graph contrast & subject node spacing, Topbar clearance, Hero squircles, ?v=phase61 & impeccable detect = 0 anti-patterns', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  const galaxyJs = fs.readFileSync(path.join(ROOT, 'public/js/galaxy.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');

  // Cache-bust ?v=phase61
  for (const asset of [
    '/app.css?v=phase61',
    '/js/bank-view.js?v=phase61',
    '/js/chat-studio.js?v=phase61',
    '/js/galaxy.js?v=phase61',
    '/js/resource-studio.js?v=phase61',
    '/js/ai-lab-studio.js?v=phase61',
    '/app.js?v=phase61'
  ]) {
    assert.ok(html.includes(asset), `index.html must bump ${asset}`);
  }

  // /chat CSS matches real chat-studio.js classes
  assert.match(css, /\.chat-studio-sidebar[\s\S]{0,40}\{/, 'app.css must style .chat-studio-sidebar');
  assert.match(css, /\.chat-studio-main[\s\S]{0,40}\{/, 'app.css must style .chat-studio-main');
  assert.match(css, /\.chat-main-head\s*\{[\s\S]*?justify-content:\s*space-between/, '.chat-main-head must align mode bar & badge cleanly');
  assert.match(css, /\.chat-bubble\.is-user[\s\S]{0,40}\{[\s\S]*?align-self:\s*flex-end/, 'User chat bubble must align right');
  assert.match(css, /\.chat-composer\s*\{[\s\S]*?position:\s*sticky[\s\S]*?bottom:\s*0/, 'Chat composer must be sticky at bottom');
  assert.match(css, /\.chat-thread-btn\s*\{[\s\S]*?text-align:\s*left[\s\S]*?text-overflow:\s*ellipsis/, 'Sidebar history must left-align with ellipsis');

  // Graph contrast in Cream/Light mode + Neural Net subject spacing
  assert.match(css, /:root\[data-theme="cream"\]\s+\.galaxy-hud-bar[\s\S]*?\.btn-quiet|:root\[data-theme="cream"\]\s+\.galaxy-hud-bar\s*\{[\s\S]*?rgba\(255,\s*250,\s*240/, 'Cream mode galaxy HUD bar must use high-contrast surface');
  assert.match(galaxyJs, /total_labs|ready_labs/, 'galaxy.js must read total_labs / ready_labs so Lab count is never 0');
  assert.match(galaxyJs, /col\.isSubjects|colIdx === 0[\s\S]{0,120}13[0-9]|subjectStepY/, 'galaxy.js must give subject column >= 130px vertical spacing to avoid overlap');

  // Global topbar clearance & hide duplicate .chapter-head on self-headed views
  assert.match(appJs, /is-dashboard-page/, 'app.js must toggle body.is-dashboard-page');
  assert.match(css, /body\.is-overview\s+\.chapter-head[\s\S]*?display:\s*none/, 'Hide duplicate .chapter-head on Hero/Dashboard');
  assert.match(css, /\.hero-quick-card\s+\.pill-tag\s*\{[\s\S]*?align-self:\s*flex-start/, 'Hero quick card badge must be compact inline pill');

  // Anti-Slop Gate = 0 anti-patterns
  const out = runImpeccableDetect([
    'public/index.html',
    'public/app.css',
    'public/css/motion.css',
    'public/js/bank-view.js',
    'public/js/chat-studio.js',
    'public/js/dashboard-view.js',
    'public/js/galaxy.js',
    'public/js/resource-studio.js',
    'public/js/ai-lab-studio.js',
    'public/js/study-home.js'
  ], ROOT);
  assert.doesNotMatch(out, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${out}`);
});
