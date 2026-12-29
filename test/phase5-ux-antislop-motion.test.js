'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const { createApp } = require('../server');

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

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

test('Test 5-2 (3PSTEM): Anti-Slop Design System, Offline Fonts, Zero-Emoji/CDN/Inline, Slim Deps & impeccable detect gate', async t => {
  // Guardrail (b): never add impeccable to package.json dependencies
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(Boolean(pkg.dependencies?.impeccable || pkg.devDependencies?.impeccable), false, 'package.json must stay slim without impeccable dependency');

  // DESIGN.md + .impeccable/design.json sidecar
  const designMd = fs.readFileSync(path.join(ROOT, 'DESIGN.md'), 'utf8');
  assert.match(designMd, /^---\n[\s\S]*?\n---/, 'DESIGN.md must start with YAML frontmatter');
  assert.doesNotMatch(designMd, /Plus Jakarta Sans/i, 'DESIGN.md must replace overused Plus Jakarta Sans');
  for (const heading of ['## Overview', '## Colors', '## Typography', '## Layout', '## Elevation & Depth', '## Shapes', '## Components', "## Do's and Don'ts"]) {
    assert.ok(designMd.includes(heading), `DESIGN.md missing canonical heading ${heading}`);
  }
  const sidecarPath = path.join(ROOT, '.impeccable/design.json');
  assert.ok(fs.existsSync(sidecarPath), '.impeccable/design.json sidecar must exist');
  const sidecar = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
  assert.equal(sidecar.schemaVersion, 2);

  // Core UI files: Zero-Emoji, Zero CDN (including Google Fonts), Zero inline script/on*=, prefers-reduced-motion
  const uiFiles = [
    'public/index.html',
    'public/app.css',
    'public/js/motion-ux.js',
    'public/js/study-home.js',
    'public/js/resource-studio.js',
    'public/js/focus-runner.js',
    'public/js/mastery-ui.js',
    'sandbox/tools/periodic-table-app.js'
  ];
  for (const rel of uiFiles) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `missing file ${rel}`);
    const src = fs.readFileSync(full, 'utf8');
    assert.doesNotMatch(src, EMOJI_RX, `Emoji disallowed in ${rel}`);
    assert.doesNotMatch(src, CDN_RX, `External CDN / Google Fonts disallowed in ${rel}`);
    if (rel === 'public/index.html') {
      assert.doesNotMatch(src, /<script(?![^>]*\bsrc=)[^>]*>/i, 'Zero inline <script> in index.html');
      assert.doesNotMatch(src, /\son[a-z]+\s*=/i, 'Zero inline on*= handlers in index.html');
      assert.doesNotMatch(src, /Plus Jakarta Sans/i, 'index.html must not load Plus Jakarta Sans');
      assert.match(src, /\/js\/motion-ux\.js\?v=phase5[12]?/, 'index.html must load /js/motion-ux.js?v=phase5, phase51, or phase52');
      assert.match(src, /\/app\.css\?v=phase5[12]?/, 'index.html must bump app.css to ?v=phase5, phase51, or phase52');
    }
  }

  // Zero innerHTML in new motion-ux.js & mastery-ui.js
  for (const safeFile of ['public/js/motion-ux.js', 'public/js/mastery-ui.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, safeFile), 'utf8'), /\.innerHTML\b/, `${safeFile} must not use innerHTML`);
  }

  // CSS invariants: retain Phase 2 required tokens AND eliminate anti-slop side-tab / dark-glow
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  for (const requiredToken of ['#07080d', '#0b0d14', '#11141c', '#2dd4bf', '#f7f4ee', '#0f766e', 'cubic-bezier(0.22, 1, 0.36, 1)']) {
    assert.ok(css.includes(requiredToken), `app.css missing required Phase 2 token ${requiredToken}`);
  }
  assert.match(css, /:root\[data-theme="oneclick"\]/, 'app.css must keep oneclick theme');
  assert.doesNotMatch(css, /Plus Jakarta Sans/i, 'app.css must not reference Plus Jakarta Sans');
  assert.doesNotMatch(css, /border-left:\s*[234]px\s+solid/i, 'app.css must not contain side-tab border-left stripes');
  assert.doesNotMatch(css, /border-inline-start:\s*[234]px\s+solid/i, 'app.css must not contain side-tab border-inline-start stripes');
  assert.doesNotMatch(css, /box-shadow:\s*0\s+0\s+\d+px\s+rgba\(\s*45\s*,\s*212\s*,\s*191/i, 'app.css must not contain dark-glow cyan halo');
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'app.css must support prefers-reduced-motion');
  assert.match(css, /\.ux-tilt-card/, 'app.css must style subtle 3D tilt spotlight cards');
  assert.match(css, /\.ux-sliding-pill/, 'app.css must style sliding spring pill indicator');
  assert.match(css, /\.soc-card/, 'app.css must style OpenUI-inspired Socratic 2.0 response cards');

  // OpenUI-inspired Socratic 2.0 declarative card in focus-runner.js
  const focusSrc = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(focusSrc, /renderSocraticResponseCard/, 'focus-runner.js must implement renderSocraticResponseCard');
  assert.match(focusSrc, /soc-card/, 'focus-runner.js must render structured .soc-card blocks');
  assert.match(focusSrc, /is-concept/, 'Socratic card must separate Concept block');
  assert.match(focusSrc, /is-step/, 'Socratic card must separate Step block');
  assert.match(focusSrc, /triggerCelebrationBurst/, 'focus-runner.js must trigger celebration micro-burst on correct/mastery');

  // Sandbox CSP isolation still holds
  const app = createApp({ env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' } });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const sb = await fetch(`http://127.0.0.1:${server.address().port}/widget-sandbox.html`);
  assert.match(sb.headers.get('content-security-policy') || '', /connect-src 'none'/);

  // Automated Anti-Slop Gate via `npx --no-install impeccable detect --no-advisory`
  const detectOut = runImpeccableDetect(
    [
      'public/index.html', 'public/app.css',
      'public/js/study-home.js', 'public/js/resource-studio.js',
      'public/js/focus-runner.js', 'sandbox/tools/periodic-table-app.js'
    ],
    ROOT
  );
  assert.doesNotMatch(detectOut, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${detectOut}`);
});

test('Test 5-2 (3PSTEM): StemMotionUX listener & ResizeObserver cleanup prevents leaks on re-render (Guardrail a)', () => {
  const motion = require(path.join(ROOT, 'public/js/motion-ux.js'));
  assert.equal(typeof motion.bindTiltCards, 'function');
  assert.equal(typeof motion.bindSlidingIndicator, 'function');
  assert.equal(typeof motion.applyStaggerReveal, 'function');
  assert.equal(typeof motion.triggerCelebrationBurst, 'function');

  // Mock minimal DOM + ResizeObserver to verify disconnect/removeEventListener on rebind and destroy()
  let roCreated = 0;
  let roDisconnected = 0;
  const origRO = globalThis.ResizeObserver;
  const origWindow = globalThis.window;
  globalThis.ResizeObserver = class MockRO {
    constructor(cb) { this.cb = cb; roCreated++; }
    observe() {}
    disconnect() { roDisconnected++; }
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: fn => { fn(); return 1; },
    cancelAnimationFrame: () => {}
  };

  function makeFakeEl(tag = 'div') {
    const listeners = new Map();
    const attrs = new Map();
    const classes = new Set();
    const styleMap = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      children,
      classList: {
        add: (...c) => c.forEach(x => classes.add(x)),
        remove: (...c) => c.forEach(x => classes.delete(x)),
        contains: c => classes.has(c)
      },
      style: {
        setProperty: (k, v) => styleMap.set(k, v),
        removeProperty: k => styleMap.delete(k)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.get(k) ?? null,
      addEventListener: (ev, fn) => {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      removeEventListener: (ev, fn) => listeners.get(ev)?.delete(fn),
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: ch => { children.push(ch); ch.parentNode = el; return ch; },
      remove: () => {},
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 100, height: 36 }),
      _listeners: listeners
    };
    return el;
  }

  try {
    // 1. bindTiltCards cleans up old listeners when rebound on same card
    const card = makeFakeEl('article');
    const root = makeFakeEl('section');
    root.querySelectorAll = () => [card];

    const h1 = motion.bindTiltCards(root, '.study-feature');
    assert.equal(card._listeners.get('pointermove')?.size, 1);
    const h2 = motion.bindTiltCards(root, '.study-feature');
    assert.equal(card._listeners.get('pointermove')?.size, 1, 'rebinding bindTiltCards must remove prior listeners');
    assert.equal(typeof h1.destroy, 'function');
    h2.destroy();
    assert.equal(card._listeners.get('pointermove')?.size || 0, 0, 'destroy() must remove all tilt listeners');

    // 2. bindSlidingIndicator disconnects prior ResizeObserver when rebound on same nav
    const nav = makeFakeEl('nav');
    const item = makeFakeEl('a');
    item.setAttribute('aria-current', 'page');
    nav.querySelectorAll = () => [item];
    const origDoc = globalThis.document;
    globalThis.document = { createElement: tag => makeFakeEl(tag) };
    try {
      const s1 = motion.bindSlidingIndicator(nav, 'a');
      assert.equal(roCreated, 1);
      const s2 = motion.bindSlidingIndicator(nav, 'a');
      assert.equal(roCreated, 2);
      assert.equal(roDisconnected, 1, 'rebinding bindSlidingIndicator must disconnect previous ResizeObserver');
      assert.equal(typeof s1.destroy, 'function');
      s2.destroy();
      assert.equal(roDisconnected, 2, 'destroy() must disconnect active ResizeObserver');
    } finally {
      globalThis.document = origDoc;
    }
  } finally {
    globalThis.ResizeObserver = origRO;
    globalThis.window = origWindow;
  }
});
