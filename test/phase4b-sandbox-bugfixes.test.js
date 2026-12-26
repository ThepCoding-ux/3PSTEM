'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function makeElement(tag = 'div') {
  const listeners = new Map();
  const classes = new Set();
  const el = {
    nodeType: 1,
    parentNode: null,
    tagName: String(tag).toUpperCase(),
    style: {},
    dataset: {},
    attributes: {},
    children: [],
    childNodes: [],
    textContent: '',
    innerHTML: '',
    className: '',
    classList: {
      add: c => classes.add(c),
      remove: c => classes.delete(c),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : f ? classes.add(c) : classes.delete(c)),
      contains: c => classes.has(c)
    },
    scrollHeight: 320,
    offsetHeight: 320,
    clientWidth: 800,
    clientHeight: 480,
    isConnected: true,
    hidden: false,
    src: '',
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] ?? null; },
    append(...nodes) { for (const n of nodes) if (n) { n.parentNode = this; this.children.push(n); this.childNodes.push(n); } },
    appendChild(n) { if (n) { n.parentNode = this; this.children.push(n); this.childNodes.push(n); } return n; },
    replaceChildren(...nodes) {
      this.children = nodes.filter(Boolean);
      this.childNodes = [...this.children];
      for (const n of this.children) n.parentNode = this;
    },
    querySelectorAll(sel) {
      if (sel === '[data-stem3d-toolbar="1"]') return this.children.filter(c => c.dataset?.stem3dToolbar === '1');
      if (sel === '[data-stem3d-canvas="1"]') return this.children.filter(c => c.dataset?.stem3dCanvas === '1');
      return [];
    },
    querySelector() { return null; },
    remove() {
      this.isConnected = false;
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter(c => c !== this);
        this.parentNode.childNodes = this.parentNode.childNodes.filter(c => c !== this);
        this.parentNode = null;
      }
    },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 480 }; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type) || [];
      listeners.set(type, arr.filter(x => x !== fn));
    },
    dispatch(type, evt = {}) {
      for (const fn of [...(listeners.get(type) || [])]) fn(evt);
    },
    get contentWindow() { return this._cw; }
  };
  return el;
}

function loadStem3DRuntime({ reducedMotion = false } = {}) {
  const helperSrc = fs.readFileSync(path.join(ROOT, 'sandbox/libs/stem3d-helper.js'), 'utf8');
  const body = helperSrc
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*/gm, '')
    .replace(/export\s*\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/\bexport\s+(?=(?:const|let|function|class))/g, '');

  let renderCount = 0;
  let orbitUpdateCount = 0;
  let nextRafId = 1;
  let nowMs = 0;
  const rafQueue = new Map();
  const visibilityListeners = [];
  const orbitEvents = new Map();
  const removedOrbitEvents = [];

  class FakeVec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    clone() { return new FakeVec3(this.x, this.y, this.z); }
    lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
    lerpVectors(a, b, t) {
      this.x = a.x + (b.x - a.x) * t;
      this.y = a.y + (b.y - a.y) * t;
      this.z = a.z + (b.z - a.z) * t;
      return this;
    }
    length() { return Math.hypot(this.x, this.y, this.z); }
    sub(v) { return new FakeVec3(this.x - v.x, this.y - v.y, this.z - v.z); }
    add(v) { return new FakeVec3(this.x + v.x, this.y + v.y, this.z + v.z); }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    normalize() { const l = this.length() || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  }
  class FakeObj {
    constructor(name = '') { this.name = name; this.children = []; this.position = new FakeVec3(); this.scale = new FakeVec3(1, 1, 1); }
    add(...objs) { this.children.push(...objs); }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn); }
  }
  const fakeTHREE = {
    Vector3: FakeVec3,
    Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
    Color: class { constructor(c) { this.c = c; } },
    Scene: class extends FakeObj {},
    Group: class extends FakeObj {},
    PerspectiveCamera: class {
      constructor() { this.position = new FakeVec3(6, 5, 6); this.aspect = 1; }
      updateProjectionMatrix() {}
    },
    HemisphereLight: class extends FakeObj {},
    DirectionalLight: class extends FakeObj {},
    WebGLRenderer: class {
      constructor() {
        this.domElement = makeElement('canvas');
        this.domElement.getContext = () => ({ getExtension: () => ({ loseContext() {} }) });
      }
      setPixelRatio() {}
      setSize() {}
      render() { renderCount++; }
      dispose() {}
    }
  };
  let lastOrbit = null;
  class FakeOrbit {
    constructor(cam) {
      this.object = cam;
      this.target = new FakeVec3(0, 0, 0);
      this.enableDamping = true;
      lastOrbit = this;
    }
    addEventListener(type, fn) {
      if (!orbitEvents.has(type)) orbitEvents.set(type, []);
      orbitEvents.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      removedOrbitEvents.push(type);
      const arr = orbitEvents.get(type) || [];
      orbitEvents.set(type, arr.filter(x => x !== fn));
    }
    emit(type) {
      for (const fn of [...(orbitEvents.get(type) || [])]) fn();
    }
    update() { orbitUpdateCount++; }
    dispose() {}
  }

  const fakeDocument = {
    hidden: false,
    documentElement: { dataset: { theme: 'dark' } },
    createElement: tag => makeElement(tag),
    addEventListener(type, fn) { if (type === 'visibilitychange') visibilityListeners.push(fn); },
    removeEventListener(type, fn) {
      if (type === 'visibilitychange') {
        const idx = visibilityListeners.indexOf(fn);
        if (idx >= 0) visibilityListeners.splice(idx, 1);
      }
    }
  };
  const fakeWindow = {
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: reducedMotion }),
    addEventListener() {},
    removeEventListener() {}
  };
  const ctx = {
    window: fakeWindow,
    document: fakeDocument,
    THREE: fakeTHREE,
    OrbitControls: FakeOrbit,
    GLTFLoader: class {},
    DRACOLoader: class {},
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) { rafQueue.delete(id); },
    performance: { now: () => nowMs },
    console,
    Map, Set, Math, Object, Number, String, Promise, Error, ArrayBuffer, Uint8Array
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(body, ctx);

  const flushRaf = (steps = 1, stepMs = 16) => {
    for (let i = 0; i < steps; i++) {
      nowMs += stepMs;
      const pending = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of pending) cb(nowMs);
    }
  };

  return {
    runtime: fakeWindow.Stem3D.createStem3DRuntime({
      THREE: fakeTHREE,
      OrbitControls: FakeOrbit,
      GLTFLoader: class {},
      DRACOLoader: class {},
      get3Dmol: () => null
    }),
    fakeDocument,
    visibilityListeners,
    getOrbit: () => lastOrbit,
    getRemovedOrbitEvents: () => removedOrbitEvents,
    getRenderCount: () => renderCount,
    getOrbitUpdateCount: () => orbitUpdateCount,
    getPendingRafCount: () => rafQueue.size,
    flushRaf
  };
}

test('Test 4B-1 (Bug #1): Stem3D.createStage orbits & runs camera presets smoothly while playback is paused', () => {
  const env = loadStem3DRuntime({ reducedMotion: false });
  const stageContainer = makeElement('div');
  const stage = env.runtime.Stem3D.createStage(stageContainer, { autoPlay: false });
  const orbit = env.getOrbit();
  assert.ok(orbit, 'OrbitControls must be initialized');

  let frameCalls = 0;
  stage.onFrame(() => { frameCalls++; });

  const initialRenders = env.getRenderCount();
  assert.ok(initialRenders >= 1, 'initial resize must render once');
  assert.equal(env.getPendingRafCount(), 0, 'paused idle stage must not spin RAF loop');

  // Simulate user dragging OrbitControls while paused
  orbit.emit('start');
  orbit.object.position.set(2, 4, 8);
  orbit.emit('change');
  assert.ok(env.getPendingRafCount() > 0, 'orbit drag/change must schedule camera render loop even when paused');
  env.flushRaf(3, 16);
  assert.ok(env.getRenderCount() > initialRenders, 'orbit change must trigger renderer.render while paused');
  assert.equal(frameCalls, 0, 'simulation onFrame must NOT run while paused');
  assert.equal(stage.playback.getState().elapsed, 0, 'playback elapsed must remain 0 while paused');

  // Release drag and let damping settle -> RAF stops automatically
  orbit.emit('end');
  env.flushRaf(45, 16);
  assert.equal(env.getPendingRafCount(), 0, 'camera render loop must go idle once damping settles');

  // Trigger camera preset ('top') while paused -> camera smoothly animates to [0, 9.5, 0.01]
  const beforePresetRenders = env.getRenderCount();
  stage.setView('top');
  assert.ok(env.getPendingRafCount() > 0, 'setView preset must schedule render loop even when paused');
  env.flushRaf(30, 20);
  assert.ok(env.getRenderCount() > beforePresetRenders, 'setView must render frames while paused');
  assert.ok(Math.abs(stage.camera.position.x - 0) < 0.05, 'camera x should animate to top preset');
  assert.ok(Math.abs(stage.camera.position.y - 9.5) < 0.05, 'camera y should animate to top preset');
  assert.ok(Math.abs(stage.camera.position.z - 0.01) < 0.05, 'camera z should animate to top preset');
  assert.equal(frameCalls, 0, 'setView while paused must NOT advance simulation playback');

  // Visibility hidden pauses render loop even while playing
  stage.playback.play();
  assert.ok(env.getPendingRafCount() > 0, 'playing must start render loop');
  env.fakeDocument.hidden = true;
  for (const fn of [...env.visibilityListeners]) fn();
  assert.equal(env.getPendingRafCount(), 0, 'document.hidden must cancel RAF render loop');

  stage.dispose();
  assert.ok(env.getRemovedOrbitEvents().length >= 3, 'dispose must detach orbit event listeners');
});

test('Test 4B-1 (Bug #1): Stem3D.disposeObject3D cleans geometry/material/map and mountToolbar avoids duplicate bars', () => {
  const env = loadStem3DRuntime();
  assert.equal(typeof env.runtime.Stem3D.disposeObject3D, 'function', 'Stem3D must export disposeObject3D');

  let gDisp = 0, mDisp = 0, tDisp = 0;
  const fakeObj = {
    traverse(fn) {
      fn({
        geometry: { dispose() { gDisp++; } },
        material: { map: { dispose() { tDisp++; } }, dispose() { mDisp++; } }
      });
    }
  };
  env.runtime.Stem3D.disposeObject3D(fakeObj);
  assert.equal(gDisp, 1);
  assert.equal(mDisp, 1);
  assert.equal(tDisp, 1);

  const stage = env.runtime.Stem3D.createStage(makeElement('div'), { autoPlay: false });
  const toolbarHost = makeElement('div');
  stage.mountToolbar(toolbarHost, { playback: true, presets: true });
  stage.mountToolbar(toolbarHost, { playback: true, presets: true });
  const bars = toolbarHost.children.filter(c => c.dataset?.stem3dToolbar === '1');
  assert.equal(bars.length, 1, 'repeated mountToolbar must not leave duplicate toolbars');
  stage.dispose();

  // Check templates-3d.js fixes
  const tplSrc = fs.readFileSync(path.join(ROOT, 'public/js/templates-3d.js'), 'utf8');
  assert.match(tplSrc, /disposeObject3D/, 'PHYSICS_PROJECTILE_HTML must dispose old arrows');
  assert.match(tplSrc, /readout\.textContent[\s\S]{0,200}stage\.renderNow\(\)/, 'PHYSICS_PROJECTILE_HTML must renderNow when sliders change while paused');
});

test('Test 4B-1 (Bug #2): sandbox-runner posts render strictly once per ready+load cycle and supports inline_asset JSON', () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, 'public/js/sandbox-runner.js'), 'utf8');
  const winListeners = new Map();
  const sentToFrame = [];

  const fakeWin = {
    StemIcons: { svg: () => '' },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    }
  };
  const fakeDoc = {
    hidden: false,
    documentElement: { dataset: { theme: 'dark' } },
    body: makeElement('body'),
    createElement(tag) {
      const el = makeElement(tag);
      if (tag === 'iframe') {
        el._cw = { postMessage(msg) { sentToFrame.push({ frame: el, msg }); } };
      }
      return el;
    }
  };
  let tokSeq = 0;
  const ctx = {
    window: fakeWin,
    document: fakeDoc,
    StemMath: { escape: s => String(s || '') },
    ResizeObserver: class { observe() {} disconnect() {} },
    AbortController,
    crypto: { randomUUID: () => `uuid-bug2-token-${++tokSeq}-123456` },
    setTimeout, clearTimeout, setInterval, clearInterval, console
  };
  vm.runInNewContext(runnerSrc, ctx);

  const container = makeElement('div');
  const inst = fakeWin.StemSandbox.mount(container, {
    title: 'Single Mount Test',
    html: '<div id="x">hello</div>',
    libs: ['three'],
    inline_asset: { assetKind: 'json', data: { title: 'Custom Pathway' } }
  });

  const frame1 = container.children[0].children[1].children[0].children[0].children[0];
  // Simulate typical browser race: ready fires BEFORE iframe load
  for (const fn of winListeners.get('message') || []) {
    fn({ source: frame1.contentWindow, data: { type: '3pstem:sandbox:ready' } });
  }
  frame1.dispatch('load');

  const renders1 = sentToFrame.filter(x => x.frame === frame1 && x.msg.type === '3pstem:sandbox:render');
  assert.equal(renders1.length, 1, 'ready + load must emit 3pstem:sandbox:render strictly ONCE');

  const assets1 = sentToFrame.filter(x => x.frame === frame1 && x.msg.type === '3pstem:sandbox:asset');
  assert.equal(assets1.length, 1, 'inline_asset must be posted on ready');
  assert.equal(assets1[0].msg.assetKind, 'json');
  assert.deepEqual(JSON.parse(assets1[0].msg.text), { title: 'Custom Pathway' });

  // Reload resets renderSent guard and emits once on new ready+load
  inst.reload();
  const frame2 = container.children[0].children[1].children[0].children[0].children[0];
  for (const fn of winListeners.get('message') || []) {
    fn({ source: frame2.contentWindow, data: { type: '3pstem:sandbox:ready' } });
  }
  frame2.dispatch('load');
  const renders2 = sentToFrame.filter(x => x.frame === frame2 && x.msg.type === '3pstem:sandbox:render');
  assert.equal(renders2.length, 1, 'reloaded frame must emit render strictly ONCE');
  inst.dispose();
});

test('Test 4B-1 (Bug #2): widget-sandbox.html deduplicates concurrent renders during async ensureLibs and mounts DOM/script once', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'widget-sandbox.html inline script must exist');

  const rootEl = makeElement('div');
  const errEl = makeElement('div');
  const docBody = makeElement('body');
  const winListeners = new Map();
  const pendingLoads = [];
  let userScriptExecutions = 0;

  const parentObj = { postMessage() {} };
  const fakeWindow = {
    parent: parentObj,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent() {}
  };
  const docHead = {
    appendChild(el) {
      if (el.src) {
        pendingLoads.push(() => el.onload?.());
      }
      return el;
    }
  };
  const fakeDocument = {
    documentElement: { dataset: { theme: 'dark' } },
    head: docHead,
    body: {
      ...docBody,
      appendChild(el) {
        if (el.tagName === 'SCRIPT' && el.dataset?.sandboxUser === '1') {
          userScriptExecutions++;
        }
        return el;
      }
    },
    getElementById(id) { return id === 'root' ? rootEl : errEl; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeElement(tag); },
    createDocumentFragment() {
      const frag = {
        children: [],
        appendChild(n) { frag.children.push(n); }
      };
      return frag;
    },
    importNode(n) { return n; }
  };
  class FakeDOMParser {
    parseFromString() {
      const widgetNode = makeElement('section');
      const userScript = makeElement('script');
      userScript.textContent = 'console.log("mount");';
      return {
        head: { children: [] },
        body: { childNodes: [widgetNode, userScript] },
        querySelectorAll() { return []; }
      };
    }
  }
  const origAppend = rootEl.appendChild.bind(rootEl);
  rootEl.appendChild = node => {
    if (node && Array.isArray(node.children)) {
      for (const c of node.children) origAppend(c);
    } else {
      origAppend(node);
    }
  };

  vm.runInNewContext(scriptMatch[1], {
    window: fakeWindow,
    document: fakeDocument,
    DOMParser: FakeDOMParser,
    ResizeObserver: class { observe() {} disconnect() {} },
    Event: class { constructor(t) { this.type = t; } },
    setTimeout, clearTimeout, console
  });

  const sendMsg = data => {
    for (const fn of winListeners.get('message') || []) fn({ source: parentObj, data });
  };

  const tok = 'tok_concurrent_123456789';
  const payload = { type: '3pstem:sandbox:render', token: tok, renderId: 1, html: '<section>widget</section>', libs: ['three'], theme: 'dark' };
  // Fire TWO back-to-back renders before ensureLibs finishes
  sendMsg(payload);
  sendMsg({ ...payload, renderId: 2 });

  // Now resolve the deferred lib script load
  while (pendingLoads.length) pendingLoads.shift()();
  await new Promise(r => setTimeout(r, 30));

  assert.equal(rootEl.children.length, 1, 'concurrent renderWidget calls must mount strictly 1 widget DOM node');
  assert.equal(userScriptExecutions, 1, 'concurrent renderWidget calls must execute user script strictly 1 time');
});

test('Test 4B-1 (Pre-commit Audit): widget-sandbox.html stashes & replays early 3pstem:sandbox:asset after scripts finish loading', async () => {
  const html = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  const rootEl = makeElement('div');
  const errEl = makeElement('div');
  const winListeners = new Map();
  const dispatchedAssets = [];
  const posted = [];
  const pendingLoads = [];
  const parentObj = { postMessage(msg) { posted.push(msg); } };
  const fakeWindow = {
    parent: parentObj,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      if (ev.type === '3pstem:asset') dispatchedAssets.push(ev.detail);
    }
  };
  const fakeDocument = {
    documentElement: { dataset: { theme: 'dark' } },
    head: { appendChild(el) { if (el.src) pendingLoads.push(() => el.onload?.()); return el; } },
    body: { appendChild(el) { if (el.src) pendingLoads.push(() => el.onload?.()); return el; } },
    getElementById(id) { return id === 'root' ? rootEl : errEl; },
    querySelectorAll() { return []; },
    createElement(tag) { return makeElement(tag); },
    createDocumentFragment() {
      const frag = { children: [], appendChild(n) { frag.children.push(n); } };
      return frag;
    },
    importNode(n) { return n; }
  };
  class FakeDOMParser {
    parseFromString() {
      const s = makeElement('script');
      s.setAttribute('src', '/sandbox-libs/tools/pathway-engine-app.js');
      return { head: { children: [] }, body: { childNodes: [makeElement('div'), s] }, querySelectorAll() { return []; } };
    }
  }
  class FakeCustomEvent {
    constructor(type, opts) { this.type = type; this.detail = opts?.detail; }
  }
  vm.runInNewContext(scriptMatch[1], {
    window: fakeWindow,
    document: fakeDocument,
    DOMParser: FakeDOMParser,
    CustomEvent: FakeCustomEvent,
    ResizeObserver: class { observe() {} disconnect() {} },
    Event: class { constructor(t) { this.type = t; } },
    setTimeout, clearTimeout, console
  });

  const tok = 'tok_early_asset_123456789';
  const send = data => { for (const fn of winListeners.get('message') || []) fn({ source: parentObj, data }); };
  // Send asset BEFORE renderWidget finishes loading external script
  send({ type: '3pstem:sandbox:asset', token: tok, assetKind: 'json', text: '{"title":"Early"}' });
  assert.equal(fakeWindow.__stemPendingAsset?.text, '{"title":"Early"}');
  assert.equal(fakeWindow.__stemLastAsset?.text, '{"title":"Early"}');
  send({ type: '3pstem:sandbox:render', token: tok, renderId: 1, html: '<div>pw</div>', libs: [], theme: 'dark' });
  await new Promise(r => setTimeout(r, 10));
  const beforeReplay = dispatchedAssets.length;
  while (pendingLoads.length) pendingLoads.shift()();
  await new Promise(r => setTimeout(r, 25));
  assert.ok(dispatchedAssets.length > beforeReplay, 'stashed asset must be replayed after scripts finish loading');
  assert.equal(dispatchedAssets.at(-1)?.text, '{"title":"Early"}');
  // Height messages should be emitted cleanly
  assert.equal(posted.filter(m => m.type === '3pstem:sandbox:height').length, 1);
});
