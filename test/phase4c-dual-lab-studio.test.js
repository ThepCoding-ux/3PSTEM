'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { createApp } = require('../server');

const ROOT = path.resolve(__dirname, '..');

function makeEl(tag = 'div') {
  const ls = new Map();
  const classes = new Set();
  return {
    nodeType: 1,
    tagName: String(tag).toUpperCase(),
    style: {},
    dataset: {},
    attributes: {},
    children: [],
    textContent: '',
    innerHTML: '',
    className: '',
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      contains: c => classes.has(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c))
    },
    isConnected: true,
    hidden: false,
    disabled: false,
    value: '',
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] ?? null; },
    append(...nodes) { this.children.push(...nodes.filter(Boolean)); },
    appendChild(n) { if (n) this.children.push(n); return n; },
    replaceChildren(...nodes) { this.children = nodes.filter(Boolean); },
    querySelectorAll() { return []; },
    addEventListener(t, fn) { if (!ls.has(t)) ls.set(t, []); ls.get(t).push(fn); },
    removeEventListener(t, fn) { if (ls.has(t)) ls.set(t, ls.get(t).filter(x => x !== fn)); },
    dispatch(t, ev = {}) { for (const fn of [...(ls.get(t) || [])]) fn(ev); },
    getBoundingClientRect() { return { width: 560, height: 360 }; },
    setPointerCapture() { throw new Error('DOMException: InvalidStateError'); }
  };
}

test('Test 4C-3 (3PSTEM): Econ Demand-Supply Lab handles pointer capture failures safely without Script error.', () => {
  const logicSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/econ-market-logic.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/econ-market-app.js'), 'utf8');
  const win = { matchMedia: () => ({ matches: false }), addEventListener() {}, removeEventListener() {} };
  const doc = { documentElement: { dataset: { theme: 'dark' } }, createElement: makeEl, createElementNS: (_ns, t) => makeEl(t) };
  const ctx = { window: win, document: doc, Option: class { constructor(t, v) { this.text = t; this.value = v; } }, MutationObserver: class { observe() {} disconnect() {} }, console, Math, Object, Number, String, Array };
  ctx.globalThis = ctx;
  vm.runInNewContext(logicSrc, ctx);
  vm.runInNewContext(appSrc, ctx);

  const host = makeEl('div');
  ctx.StemEconApp.mount(host);
  const svg = host.children[0].children[3].children[0].children[0];
  const dLine = svg.children.find(c => c.attributes?.class === 'ec-curve-drag');
  assert.ok(dLine, 'demand drag line must exist');
  assert.doesNotThrow(() => {
    dLine.dispatch('pointerdown', { clientX: 200, pointerId: 1, preventDefault() {} });
    svg.dispatch('pointermove', { clientX: 240, pointerId: 1 });
    svg.dispatch('pointerup', { pointerId: 1 });
  }, 'pointer gestures must NOT throw InvalidStateError');

  // Guardrail (c): widget-sandbox.html ignores benign ResizeObserver loop error but STILL reports real errors
  const sbHtml = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  const scriptMatch = sbHtml.match(/<script>([\s\S]*?)<\/script>/);
  const errEl = makeEl('div');
  const rootEl = makeEl('div');
  const winLs = new Map();
  vm.runInNewContext(scriptMatch[1], {
    window: { parent: { postMessage() {} }, addEventListener(t, f) { if (!winLs.has(t)) winLs.set(t, []); winLs.get(t).push(f); }, dispatchEvent() {} },
    document: { documentElement: { dataset: { theme: 'dark' } }, head: makeEl('head'), body: makeEl('body'), getElementById: id => id === 'root' ? rootEl : errEl, querySelectorAll: () => [], createElement: makeEl },
    ResizeObserver: class { observe() {} disconnect() {} },
    Event: class { constructor(t) { this.type = t; } },
    setTimeout, clearTimeout, console
  });
  for (const fn of winLs.get('error') || []) fn({ message: 'ResizeObserver loop completed with undelivered notifications.' });
  assert.equal(errEl.classList.contains('is-visible'), false, 'benign ResizeObserver noise must NOT trigger red error banner');
  for (const fn of winLs.get('error') || []) fn({ message: 'ReferenceError: realBug is not defined', error: new Error('realBug is not defined') });
  assert.equal(errEl.classList.contains('is-visible'), true, 'real JS errors MUST still be displayed');
  assert.match(errEl.textContent, /realBug is not defined/);
});

test('Test 4C-3 (3PSTEM): dual-lab-viewer.js enforces locked/unlocked state & step scrubber', () => {
  const viewerPath = path.join(ROOT, 'public/js/dual-lab-viewer.js');
  assert.ok(fs.existsSync(viewerPath), 'public/js/dual-lab-viewer.js must exist');
  const viewer = require(viewerPath);

  const locked = viewer.createDualLabState({
    solution_unlocked: false,
    workbench_spec: { title: 'WB' }
  });
  assert.equal(locked.getMode(), 'workbench');
  assert.equal(locked.setMode('solution'), false, 'cannot switch to solution tab while locked');

  const dual = viewer.createDualLabState({
    solution_unlocked: true,
    workbench_spec: { title: 'WB' },
    solution_spec: {
      title: 'SOL',
      steps: [
        { title: 'Step 1', explanation_th: 'First' },
        { title: 'Step 2', explanation_th: 'Second' },
        { title: 'Step 3', explanation_th: 'Third' }
      ]
    }
  });
  assert.equal(dual.setMode('solution'), true);
  assert.equal(dual.getStepIndex(), 0);
  dual.nextStep();
  assert.equal(dual.getStepIndex(), 1);
  dual.prevStep();
  assert.equal(dual.getStepIndex(), 0);
  dual.goToStep(2);
  assert.equal(dual.getStepIndex(), 2);
});

test('Test 4C-3 (3PSTEM): BFF routes for preferences, questions/:id/labs, studio/*, charts/* & Vary: Origin header', async t => {
  const seen = [];
  const app = createApp({
    env: {
      PUBLIC_BASE_URL: 'https://stem.tpwork.site',
      CENTRAL_PORTAL_URL: 'https://nexus.test',
      MOCK_API_INTERNAL_URL: 'http://mock.test:3090'
    },
    fetchImpl: async (address, init = {}) => {
      const url = new URL(address);
      if (url.hostname === 'nexus.test') {
        const auth = new Headers(init.headers || {}).get('authorization') || '';
        return auth === 'Bearer valid-sso'
          ? Response.json({ authenticated: true, id: 1, username: 'admin', role: 'admin' })
          : Response.json({ authenticated: false }, { status: 401 });
      }
      seen.push({ method: init.method, path: url.pathname });
      if (url.pathname.includes('/assets/charts/')) {
        return new Response(Buffer.from('89504e470d0a1a0a', 'hex'), {
          status: 200,
          headers: { 'content-type': 'image/png', etag: '"c1"', 'x-content-type-options': 'nosniff' }
        });
      }
      return Response.json({ ok: true });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const auth = { authorization: 'Bearer valid-sso' };

  for (const [method, p, body] of [
    ['GET', '/bff/registry/preferences'],
    ['PUT', '/bff/registry/preferences', { hidden_builtin_ids: ['a'] }],
    ['GET', '/bff/questions/42/labs'],
    ['POST', '/bff/studio/build-prompt', { question_id: 42 }],
    ['POST', '/bff/studio/validate-paste', { raw: '{}' }],
    ['POST', '/bff/studio/generate-lab', { question_id: 42 }],
    ['GET', '/bff/assets/charts/11111111-1111-4111-8111-111111111111-abcdef123456.png']
  ]) {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: body ? { ...auth, 'content-type': 'application/json' } : auth,
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(res.status, 200, `${method} ${p} must proxy cleanly (got ${res.status})`);
  }

  const toolRes = await fetch(`${baseUrl}/sandbox-libs/tools/econ-market-app.js`);
  assert.equal(toolRes.status, 200);
  assert.match(toolRes.headers.get('vary') || '', /Origin/i, 'sandboxHeaders must include Vary: Origin');
  assert.equal(toolRes.headers.get('access-control-allow-origin'), '*');
  assert.equal(toolRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
});
