(function () {
  const test = require('node:test');
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const http = require('node:http');
  const path = require('node:path');
  const vm = require('node:vm');
  const { createApp } = require('../server');

  const ROOT = path.resolve(__dirname, '..');

  function makeClassList() {
    const set = new Set();
    return {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c)
    };
  }

  function makeElement(tag = 'div') {
    const listeners = new Map();
    const el = {
      tagName: String(tag).toUpperCase(),
      style: {},
      dataset: {},
      attributes: {},
      children: [],
      childNodes: [],
      textContent: '',
      innerHTML: '',
      className: '',
      classList: makeClassList(),
      scrollHeight: 120,
      offsetHeight: 120,
      clientWidth: 800,
      isConnected: true,
      hidden: false,
      src: '',
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      append(...nodes) {
        for (const n of nodes) {
          this.children.push(n);
          this.childNodes.push(n);
        }
      },
      appendChild(n) {
        this.children.push(n);
        this.childNodes.push(n);
        return n;
      },
      replaceChildren(...nodes) {
        this.children = [...nodes];
        this.childNodes = [...nodes];
      },
      querySelectorAll() { return []; },
      remove() { this.isConnected = false; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, evt = {}) {
        for (const fn of listeners.get(type) || []) fn(evt);
      },
      get contentWindow() { return this._cw; }
    };
    return el;
  }

  test('TD-05 3PSTEM: sandbox-runner uses sandbox=allow-scripts without allow-same-origin and server serves hardened CSP', async () => {
    const runnerSrc = fs.readFileSync(path.join(ROOT, 'public/js/sandbox-runner.js'), 'utf8');
    assert.match(runnerSrc, /setAttribute\(['"]sandbox['"],\s*['"]allow-scripts['"]\)/);
    assert.doesNotMatch(runnerSrc, /allow-same-origin/);

    const app = createApp({ env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' } });
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    try {
      const res = await fetch(`${baseUrl}/widget-sandbox.html`);
      assert.equal(res.status, 200);
      const csp = res.headers.get('content-security-policy') || '';
      assert.match(csp, /connect-src 'none'/);
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /base-uri 'none'/);
      assert.match(csp, /frame-ancestors 'self'/);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test('TD-05 3PSTEM: widget-sandbox.html validates source, token, html size (<=256KB), libs allowlist, height clamp [48..2400], and ping/pong', async () => {
    const html = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'inline sandbox script must exist');

    const rootEl = makeElement('div');
    const errEl = makeElement('div');
    const posted = [];
    const loadedSrcs = [];
    const winListeners = new Map();
    const docHead = makeElement('head');
    const docBody = makeElement('body');
    const parentObj = {
      postMessage(msg) { posted.push(msg); }
    };
    const fakeWindow = {
      parent: parentObj,
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      },
      dispatchEvent() {}
    };
    const fakeDocument = {
      documentElement: { dataset: { theme: 'dark' } },
      head: {
        ...docHead,
        appendChild(el) {
          if (el.src) loadedSrcs.push(el.src);
          if (el.href) loadedSrcs.push(el.href);
          if (typeof el.onload === 'function') el.onload();
          return el;
        }
      },
      body: docBody,
      getElementById(id) { return id === 'root' ? rootEl : errEl; },
      querySelectorAll() { return []; },
      createElement(tag) { return makeElement(tag); },
      createDocumentFragment() { return { appendChild() {}, children: [] }; },
      importNode(n) { return n; }
    };
    class FakeDOMParser {
      parseFromString() {
        return {
          head: { children: [] },
          body: { childNodes: [] },
          querySelectorAll() { return []; }
        };
      }
    }
    class FakeResizeObserver {
      observe() {}
      disconnect() {}
    }
    const ctx = {
      window: fakeWindow,
      document: fakeDocument,
      DOMParser: FakeDOMParser,
      ResizeObserver: FakeResizeObserver,
      Event: class Event { constructor(t) { this.type = t; } },
      setTimeout, clearTimeout, console
    };
    vm.runInNewContext(scriptMatch[1], ctx);

    const sendMsg = (source, data) => {
      for (const fn of winListeners.get('message') || []) fn({ source, data });
    };

    const validToken = 'tok_valid_1234567890';
    // Initial ready message
    assert.equal(posted[0]?.type, '3pstem:sandbox:ready');
    posted.length = 0;

    // 1. Reject message from wrong source
    sendMsg({}, { type: '3pstem:sandbox:render', token: validToken, html: '<p>hi</p>', libs: [], theme: 'dark' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(posted.length, 0, 'wrong event.source must be ignored');

    // 2. Reject invalid/missing token
    sendMsg(parentObj, { type: '3pstem:sandbox:render', token: 'short', html: '<p>hi</p>', libs: [], theme: 'dark' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(posted.filter((m) => m.type === '3pstem:sandbox:height').length, 0, 'short/invalid token must be rejected');

    // 3. Reject HTML > 256 KB
    sendMsg(parentObj, { type: '3pstem:sandbox:render', token: validToken, html: 'a'.repeat(256 * 1024 + 1), libs: [], theme: 'dark' });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(posted.filter((m) => m.type === '3pstem:sandbox:height').length, 0, 'oversized HTML must be rejected');

    // 4. Valid render with very small height -> clamped to 48
    rootEl.scrollHeight = 10;
    rootEl.offsetHeight = 10;
    sendMsg(parentObj, { type: '3pstem:sandbox:render', token: validToken, html: '<p>ok</p>', libs: ['katex', 'evil-lib'], theme: 'cream' });
    await new Promise((r) => setTimeout(r, 20));
    const hMsg = posted.find((m) => m.type === '3pstem:sandbox:height');
    assert.ok(hMsg, 'valid render must emit height');
    assert.equal(hMsg.token, validToken);
    assert.equal(hMsg.height, 48, 'small height must clamp to 48');
    assert.ok(loadedSrcs.some((s) => s.includes('katex')), 'allowlisted lib should load');
    assert.ok(!loadedSrcs.some((s) => s.includes('evil-lib')), 'non-allowlisted lib must not load');

    // 5. Large height -> clamped to 2400
    posted.length = 0;
    rootEl.scrollHeight = 9999;
    rootEl.offsetHeight = 9999;
    sendMsg(parentObj, { type: '3pstem:sandbox:render', token: validToken, html: '<p>tall</p>', libs: [], theme: 'dark' });
    await new Promise((r) => setTimeout(r, 20));
    const hTall = posted.find((m) => m.type === '3pstem:sandbox:height');
    assert.equal(hTall?.height, 2400, 'large height must clamp to 2400');

    // 6. Ping/pong with token check
    posted.length = 0;
    sendMsg(parentObj, { type: '3pstem:sandbox:ping', token: 'wrong_token_999999', seq: 7 });
    assert.equal(posted.filter((m) => m.type === '3pstem:sandbox:pong').length, 0, 'ping with wrong token must be ignored');
    sendMsg(parentObj, { type: '3pstem:sandbox:ping', token: validToken, seq: 8 });
    const pong = posted.find((m) => m.type === '3pstem:sandbox:pong');
    assert.ok(pong, 'ping with valid token must reply pong');
    assert.equal(pong.token, validToken);
    assert.equal(pong.seq, 8);
  });

  test('TD-05 3PSTEM: sandbox-runner watchdog terminates frozen iframe and renders recovery UI with reload button', async () => {
    const runnerSrc = fs.readFileSync(path.join(ROOT, 'public/js/sandbox-runner.js'), 'utf8');
    const winListeners = new Map();
    const sentToFrame = [];

    const makeWin = () => ({
      StemIcons: { svg: () => '' },
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      }
    });
    const fakeWin = makeWin();
    const fakeDoc = {
      hidden: false,
      documentElement: { dataset: { theme: 'dark' } },
      body: makeElement('body'),
      createElement(tag) {
        const el = makeElement(tag);
        if (tag === 'iframe') {
          el._cw = {
            postMessage(msg) { sentToFrame.push({ frame: el, msg }); }
          };
        }
        return el;
      }
    };
    const ctx = {
      window: fakeWin,
      document: fakeDoc,
      StemMath: { escape: (s) => String(s || '') },
      ResizeObserver: class { observe() {} disconnect() {} },
      AbortController,
      crypto: { randomUUID: () => 'uuid-test-token-12345' },
      setTimeout, clearTimeout, setInterval, clearInterval, console
    };
    vm.runInNewContext(runnerSrc, ctx);

    const container = makeElement('div');
    const instance = fakeWin.StemSandbox.mount(container, { html: '<p>demo</p>', libs: [] }, {
      pingIntervalMs: 25,
      pongTimeoutMs: 35
    });

    const wrap = container.children[0];
    const stage = wrap.children[1];
    const viewport = stage.children[0];
    const layout = viewport.children[0];
    const firstFrame = layout.children[0];

    // Simulate iframe ready
    for (const fn of winListeners.get('message') || []) {
      fn({ source: firstFrame.contentWindow, data: { type: '3pstem:sandbox:ready' } });
    }
    assert.ok(sentToFrame.some((x) => x.msg.type === '3pstem:sandbox:render'));

    // Wrong token height must be ignored
    for (const fn of winListeners.get('message') || []) {
      fn({ source: firstFrame.contentWindow, data: { type: '3pstem:sandbox:height', token: 'bad-token', height: 600 } });
    }
    assert.notEqual(firstFrame.style.height, '600px');

    // Valid height clamps at 48
    for (const fn of winListeners.get('message') || []) {
      fn({ source: firstFrame.contentWindow, data: { type: '3pstem:sandbox:height', token: 'uuid-test-token-12345', height: 10 } });
    }
    assert.equal(firstFrame.style.height, '48px');

    // Wait for watchdog timeout (no pong sent)
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(firstFrame.src, 'about:blank', 'frozen iframe must be terminated with about:blank');
    const recovery = layout.children[0];
    assert.ok(recovery && recovery.tagName === 'DIV', 'recovery UI must replace frozen iframe');
    const reloadBtn = recovery.children.find((c) => c.tagName === 'BUTTON');
    assert.ok(reloadBtn, 'recovery UI must include a reload button');

    // Click reload button -> remounts a new iframe
    reloadBtn.dispatch('click');
    assert.equal(layout.children[0]?.tagName, 'IFRAME', 'clicking reload must mount a fresh iframe');
    instance.dispose();
  });
})();
