'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { createApp } = require('../server');

const ROOT = path.resolve(__dirname, '..');

function makeElement(tag = 'div') {
  const listeners = new Map();
  const classes = new Set();
  return {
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
    append(...nodes) { for (const n of nodes) { if (n) { this.children.push(n); this.childNodes.push(n); } } },
    appendChild(n) { if (n) { this.children.push(n); this.childNodes.push(n); } return n; },
    replaceChildren(...nodes) { this.children = nodes.filter(Boolean); this.childNodes = [...this.children]; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    remove() { this.isConnected = false; },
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
      for (const fn of listeners.get(type) || []) fn(evt);
    },
    get contentWindow() { return this._cw; }
  };
}

test('Test 4A-3 (3PSTEM): server mounts offline 3D/Draco/3Dmol/Stem3D sandbox libs, preserves hardened CSP, and proxies /bff/registry & /bff/assets/*', async t => {
  const upstreamCalls = [];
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
        if (auth === 'Bearer valid-sso') {
          return Response.json({ authenticated: true, id: 1, username: 'admin', role: 'admin' });
        }
        return Response.json({ authenticated: false }, { status: 401 });
      }
      upstreamCalls.push({
        method: init.method,
        path: url.pathname + url.search,
        ifNoneMatch: new Headers(init.headers || {}).get('if-none-match')
      });
      if (url.pathname.includes('/assets/models3d/')) {
        if (new Headers(init.headers || {}).get('if-none-match') === '"abc"') {
          return new Response(null, { status: 304, headers: { etag: '"abc"' } });
        }
        return new Response(Buffer.from('glTF\x02\x00\x00\x00'), {
          status: 200,
          headers: {
            'content-type': 'model/gltf-binary',
            'etag': '"abc"',
            'cache-control': 'private, max-age=86400, immutable',
            'x-content-type-options': 'nosniff'
          }
        });
      }
      return Response.json({ ok: true, proxied: url.pathname });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // 1. All offline /sandbox-libs/* routes return 200 with CORS/CORP/nosniff
  for (const libPath of [
    '/sandbox-libs/three/jsm/controls/OrbitControls.js',
    '/sandbox-libs/three/jsm/loaders/GLTFLoader.js',
    '/sandbox-libs/three/jsm/loaders/DRACOLoader.js',
    '/sandbox-libs/three/jsm/utils/BufferGeometryUtils.js',
    '/sandbox-libs/three/draco/gltf/draco_wasm_wrapper.js',
    '/sandbox-libs/three/draco/gltf/draco_decoder.wasm',
    '/sandbox-libs/function-plot/function-plot.js',
    '/sandbox-libs/3dmol/3Dmol-min.js',
    '/sandbox-libs/stem3d/stem3d-helper.js'
  ]) {
    const res = await fetch(`${baseUrl}${libPath}`);
    assert.equal(res.status, 200, `${libPath} must serve 200`);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  }

  // Verify 3Dmol-min.js supports in-memory addModel
  const molRes = await fetch(`${baseUrl}/sandbox-libs/3dmol/3Dmol-min.js`);
  const molText = await molRes.text();
  assert.match(molText, /addModel/, '3Dmol-min.js must expose addModel for offline PDB/CIF loading');

  // 2. Hardened widget-sandbox.html CSP & importmap
  const sandboxRes = await fetch(`${baseUrl}/widget-sandbox.html`);
  assert.equal(sandboxRes.status, 200);
  const csp = sandboxRes.headers.get('content-security-policy') || '';
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'none'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.match(csp, /form-action 'none'/);
  assert.match(csp, /worker-src blob:/);
  assert.match(csp, /'wasm-unsafe-eval'/);
  assert.doesNotMatch(csp, /'unsafe-eval'/);
  const sandboxHtml = await sandboxRes.text();
  assert.match(sandboxHtml, /"three":"\/sandbox-libs\/three\/three\.module\.min\.js"/);
  assert.match(sandboxHtml, /"three\/addons\/":"\/sandbox-libs\/three\/jsm\/"/);
  assert.match(sandboxHtml, /"stem3d":"\/sandbox-libs\/stem3d\/stem3d-helper\.js(?:\?v=phase52)?"/);

  // 3. BFF proxy routes behind SSO
  const anonReg = await fetch(`${baseUrl}/bff/registry`);
  assert.equal(anonReg.status, 401);
  const anonAsset = await fetch(`${baseUrl}/bff/assets/models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb`);
  assert.equal(anonAsset.status, 401);

  const auth = { authorization: 'Bearer valid-sso' };
  const uuid = '11111111-1111-4111-8111-111111111111';
  for (const [method, p, body] of [
    ['GET', '/bff/registry', undefined],
    ['GET', '/bff/registry/facets', undefined],
    ['POST', '/bff/registry', { resource_kind: 'external_link', title: 'X' }],
    ['GET', `/bff/registry/${uuid}`, undefined],
    ['PATCH', `/bff/registry/${uuid}`, { title: 'Y' }],
    ['POST', `/bff/registry/${uuid}/bind`, { chapter_id: 'math.geometry' }],
    ['DELETE', `/bff/registry/${uuid}/bind/5`, undefined],
    ['DELETE', `/bff/registry/${uuid}`, undefined]
  ]) {
    const res = await fetch(`${baseUrl}${p}`, {
      method,
      headers: body ? { ...auth, 'content-type': 'application/json' } : auth,
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(res.status, 200, `${method} ${p} should proxy cleanly (got ${res.status})`);
  }

  // Binary upload passthrough
  const upRes = await fetch(`${baseUrl}/bff/assets/upload?filename=test.glb`, {
    method: 'POST',
    headers: { ...auth, 'content-type': 'application/octet-stream' },
    body: Buffer.from('glTF\x02\x00\x00\x00')
  });
  assert.equal(upRes.status, 200);

  // Asset GET + ETag / 304 passthrough
  const assetGet = await fetch(`${baseUrl}/bff/assets/models3d/${uuid}-abcdef123456.glb`, { headers: auth });
  assert.equal(assetGet.status, 200);
  assert.equal(assetGet.headers.get('etag'), '"abc"');
  const asset304 = await fetch(`${baseUrl}/bff/assets/models3d/${uuid}-abcdef123456.glb`, {
    headers: { ...auth, 'if-none-match': '"abc"' }
  });
  assert.equal(asset304.status, 304);
});

test('Test 4A-3 (3PSTEM): sandbox-runner clones cached dracoWasm/asset ArrayBuffers via .slice(0) so repeated GLB opens never detach cache', async () => {
  const runnerSrc = fs.readFileSync(path.join(ROOT, 'public/js/sandbox-runner.js'), 'utf8');
  const winListeners = new Map();
  const posted = [];
  const fetchedUrls = [];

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
        el._cw = {
          postMessage(msg, _origin, transfer) {
            // Simulate structured clone transfer detaching transferred ArrayBuffers
            posted.push({ msg, transferCount: Array.isArray(transfer) ? transfer.length : 0, bytes: msg.buffer?.byteLength, wasmBytes: msg.dracoWasm?.byteLength });
            if (Array.isArray(transfer)) {
              for (const ab of transfer) {
                if (ab instanceof ArrayBuffer && typeof structuredClone === 'function') {
                  structuredClone(ab, { transfer: [ab] });
                }
              }
            }
          }
        };
      }
      return el;
    }
  };
  const fakeFetch = async url => {
    fetchedUrls.push(String(url));
    if (String(url).includes('draco_wasm_wrapper.js')) {
      return new Response('/* draco wrapper */', { status: 200 });
    }
    if (String(url).includes('draco_decoder.wasm')) {
      return new Response(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]).buffer, { status: 200 });
    }
    return new Response(new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]).buffer, { status: 200 });
  };

  let tokenSeq = 0;
  const ctx = {
    window: fakeWin,
    document: fakeDoc,
    fetch: fakeFetch,
    StemMath: { escape: s => String(s || '') },
    ResizeObserver: class { observe() {} disconnect() {} },
    AbortController,
    ArrayBuffer,
    Uint8Array,
    crypto: { randomUUID: () => `uuid-asset-token-${++tokenSeq}-123456` },
    setTimeout, clearTimeout, setInterval, clearInterval, console
  };
  vm.runInNewContext(runnerSrc, ctx);

  const c1 = makeElement('div');
  const inst1 = fakeWin.StemSandbox.mount(c1, {
    title: 'Atlas 1',
    html: '<div>atlas</div>',
    libs: ['three'],
    asset_url: '/bff/assets/models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb',
    asset_kind: 'glb'
  });
  const frame1 = c1.children[0].children[1].children[0].children[0].children[0];
  for (const fn of winListeners.get('message') || []) {
    fn({ source: frame1.contentWindow, data: { type: '3pstem:sandbox:ready' } });
  }
  await new Promise(r => setTimeout(r, 40));

  // Open a SECOND GLB using same cached draco decoder
  const c2 = makeElement('div');
  const inst2 = fakeWin.StemSandbox.mount(c2, {
    title: 'Atlas 2',
    html: '<div>atlas</div>',
    libs: ['three'],
    asset_url: '/bff/assets/models3d/11111111-1111-4111-8111-111111111111-abcdef123456.glb',
    asset_kind: 'glb'
  });
  const frame2 = c2.children[0].children[1].children[0].children[0].children[0];
  for (const fn of winListeners.get('message') || []) {
    fn({ source: frame2.contentWindow, data: { type: '3pstem:sandbox:ready' } });
  }
  await new Promise(r => setTimeout(r, 40));

  const assetPosts = posted.filter(p => p.msg.type === '3pstem:sandbox:asset');
  assert.equal(assetPosts.length, 2, 'both GLB mounts must post asset messages');
  assert.ok(assetPosts[0].bytes === 12 && assetPosts[0].wasmBytes === 8, 'first transfer must carry non-empty buffers');
  assert.ok(assetPosts[1].bytes === 12 && assetPosts[1].wasmBytes === 8, 'second transfer must NOT have detached cached buffers');
  assert.equal(assetPosts[0].transferCount, 2, 'must pass Transferable list');
  assert.equal(fetchedUrls.filter(u => u.includes('draco_decoder.wasm')).length, 1, 'draco WASM must be fetched once & cached');
  inst1.dispose();
  inst2.dispose();
});

test('Test 4A-3 (3PSTEM): Stem3D Atlas, Playback auto-pause, Primitives & StemMol offline in-memory contract', async () => {
  const helperPath = path.join(ROOT, 'sandbox/libs/stem3d-helper.js');
  assert.ok(fs.existsSync(helperPath), 'sandbox/libs/stem3d-helper.js must exist');
  const helperSrc = fs.readFileSync(helperPath, 'utf8');
  assert.match(helperSrc, /createAtlasViewer/);
  assert.match(helperSrc, /createPlaybackController/);
  assert.match(helperSrc, /createClippingPlane/);
  assert.match(helperSrc, /createVectorArrow/);
  assert.match(helperSrc, /createAxes/);
  assert.match(helperSrc, /createGrid/);
  assert.match(helperSrc, /visibilitychange/);
  assert.match(helperSrc, /document\.hidden/);
  assert.match(helperSrc, /StemMol/);
  assert.match(helperSrc, /addModel/);
  assert.match(helperSrc, /3pstem:dispose/);

  // Dynamically import module helper via factory by evaluating stripped imports
  const body = helperSrc.replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*/gm, '').replace(/export\s*\{[\s\S]*?\};?\s*$/gm, '').replace(/\bexport\s+(?=(?:const|let|function|class))/g, '');
  let cleared = 0;
  let lost = 0;
  const addedModels = [];
  let postedAtlasResult = null;
  let visibilityListeners = [];
  let disposedListeners = [];

  class FakeVec3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    sub(v) { return new FakeVec3(this.x - v.x, this.y - v.y, this.z - v.z); }
    add(v) { return new FakeVec3(this.x + v.x, this.y + v.y, this.z + v.z); }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    clone() { return new FakeVec3(this.x, this.y, this.z); }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
    length() { return Math.hypot(this.x, this.y, this.z); }
    lerp(v, a) { this.x += (v.x - this.x) * a; this.y += (v.y - this.y) * a; this.z += (v.z - this.z) * a; return this; }
  }
  class FakeObj {
    constructor(name = '') { this.name = name; this.children = []; this.position = new FakeVec3(); this.scale = new FakeVec3(1, 1, 1); this.visible = true; this.userData = {}; }
    add(...objs) { this.children.push(...objs); }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn); }
  }
  class FakeMesh extends FakeObj {
    constructor(name) {
      super(name);
      this.isMesh = true;
      this.material = { color: { set() {}, setHex() {} }, opacity: 1, transparent: false, dispose() {} };
      this.geometry = { dispose() {}, clone() { return this; } };
    }
  }
  const fakeTHREE = {
    Vector3: FakeVec3,
    Vector2: class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } },
    Color: class { constructor(c) { this.c = c; } set(v) { this.c = v; } setHex(v) { this.c = v; } },
    Scene: class extends FakeObj {},
    Group: class extends FakeObj {},
    Mesh: FakeMesh,
    Plane: class { constructor(n, c) { this.normal = n; this.constant = c; } set(n, c) { this.normal = n; this.constant = c; } },
    PlaneGeometry: class { dispose() {} },
    Box3: class {
      setFromObject() { return this; }
      getCenter(v) { v.set(0, 0, 0); return v; }
      getSize(v) { v.set(2, 2, 2); return v; }
      isEmpty() { return false; }
    },
    MeshStandardMaterial: class { constructor(opts = {}) { Object.assign(this, opts); } dispose() {} },
    MeshBasicMaterial: class { constructor(opts = {}) { Object.assign(this, opts); } dispose() {} },
    LineBasicMaterial: class { constructor(opts = {}) { Object.assign(this, opts); } dispose() {} },
    BufferGeometry: class { setFromPoints() { return this; } dispose() {} },
    Line: class extends FakeObj {},
    Sprite: class extends FakeObj { constructor(m) { super(); this.material = m; } },
    SpriteMaterial: class { constructor(o) { Object.assign(this, o); } dispose() {} },
    CanvasTexture: class { dispose() {} },
    GridHelper: class extends FakeObj { constructor() { super('grid'); } },
    ArrowHelper: class extends FakeObj { constructor() { super('arrow'); this.line = new FakeMesh('line'); this.cone = new FakeMesh('cone'); } },
    PerspectiveCamera: class { constructor() { this.position = new FakeVec3(5, 4, 6); this.aspect = 1; } updateProjectionMatrix() {} lookAt() {} },
    HemisphereLight: class extends FakeObj {},
    DirectionalLight: class extends FakeObj {},
    AmbientLight: class extends FakeObj {},
    Raycaster: class { setFromCamera() {} intersectObjects() { return []; } },
    DoubleSide: 2,
    WebGLRenderer: class {
      constructor() {
        this.domElement = makeElement('canvas');
        this.domElement.getContext = () => ({ getExtension: () => ({ loseContext() { lost++; } }) });
        this.localClippingEnabled = false;
      }
      setPixelRatio() {}
      setSize() {}
      render() {}
      dispose() {}
    }
  };
  class FakeOrbit {
    constructor(cam) { this.object = cam; this.target = new FakeVec3(); }
    update() {}
    dispose() {}
  }
  class FakeGLTF {
    setDRACOLoader() {}
    parse(_buf, _path, onLoad) {
      const root = new FakeObj('Root');
      root.add(new FakeMesh('Skull_Outer'), new FakeMesh('Brain_Inner'));
      onLoad({ scene: root });
    }
  }
  class FakeDRACO {
    setDecoderPath() { return this; }
    dispose() {}
  }
  const fake3Dmol = {
    createViewer() {
      return {
        addModel(text, format) { addedModels.push({ text, format }); return {}; },
        setStyle() {},
        addSurface() {},
        removeAllSurfaces() {},
        setBackgroundColor() {},
        zoomTo() {},
        render() {},
        resize() {},
        clear() { cleared++; },
        getCanvas() { return { getContext: () => ({ getExtension: () => ({ loseContext() { lost++; } }) }) }; }
      };
    },
    download() { throw new Error('NETWORK_FORBIDDEN'); }
  };

  let nextRaf = 1;
  const fakeDocument = {
    hidden: false,
    documentElement: { dataset: { theme: 'dark' } },
    createElement: tag => {
      const el = makeElement(tag);
      if (tag === 'canvas') el.getContext = () => ({ clearRect() {}, fillRect() {}, fillText() {}, font: '', fillStyle: '', textAlign: '', textBaseline: '' });
      return el;
    },
    addEventListener(type, fn) { if (type === 'visibilitychange') visibilityListeners.push(fn); },
    removeEventListener(type, fn) { visibilityListeners = visibilityListeners.filter(x => x !== fn); }
  };
  const fakeWindow = {
    matchMedia: () => ({ matches: false }),
    __stemPostAtlasResult: r => { postedAtlasResult = r; },
    addEventListener(type, fn) { if (type === '3pstem:dispose') disposedListeners.push(fn); },
    removeEventListener(type, fn) { disposedListeners = disposedListeners.filter(x => x !== fn); },
    dispatchEvent() {}
  };
  const sandboxCtx = {
    window: fakeWindow,
    document: fakeDocument,
    THREE: fakeTHREE,
    OrbitControls: FakeOrbit,
    GLTFLoader: FakeGLTF,
    DRACOLoader: FakeDRACO,
    $3Dmol: fake3Dmol,
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: () => nextRaf++,
    cancelAnimationFrame() {},
    performance: { now: () => 0 },
    console,
    ArrayBuffer, Uint8Array, Map, Set, Math, Object, Number, String, Promise, Error, Blob, URL
  };
  sandboxCtx.globalThis = sandboxCtx;
  vm.runInNewContext(body, sandboxCtx);

  const runtime = fakeWindow.Stem3D.createStem3DRuntime({
    THREE: fakeTHREE,
    OrbitControls: FakeOrbit,
    GLTFLoader: FakeGLTF,
    DRACOLoader: FakeDRACO,
    get3Dmol: () => fake3Dmol
  });

  // Playback auto-pause on document.hidden
  const pb = runtime.Stem3D.createPlaybackController(() => {});
  pb.setSpeed(2);
  assert.equal(pb.getState().speed, 2);
  pb.play();
  assert.equal(pb.getState().playing, true);
  fakeDocument.hidden = true;
  for (const fn of visibilityListeners) fn();
  assert.equal(pb.getState().pausedByHidden, true, 'must auto-pause when document.hidden=true');
  pb.dispose();

  // Atlas Viewer: loadGlbFromBuffer, X-Ray, Peel, Explore/Learn/Test
  const atlas = runtime.Stem3D.createAtlasViewer(makeElement('div'), {
    annotations: {
      parts: [
        { mesh: 'Skull_Outer', label_th: 'กะโหลก', layer: 'outer' },
        { mesh: 'Brain_Inner', label_th: 'สมอง', layer: 'inner' }
      ]
    }
  });
  const loaded = await atlas.loadGlbFromBuffer(new ArrayBuffer(16), { dracoJs: '//js', dracoWasm: new ArrayBuffer(8) });
  assert.deepEqual(Array.from(loaded.meshes).sort(), ['Brain_Inner', 'Skull_Outer']);
  atlas.setXRay(true);
  atlas.setXRay(false);
  atlas.setPeelMode(true);
  atlas.hideMesh('Skull_Outer');
  assert.ok(atlas.getHiddenMeshes().includes('Skull_Outer'));
  atlas.restoreAll();
  assert.equal(atlas.getHiddenMeshes().length, 0);
  atlas.focusPart('Brain_Inner');

  atlas.setMode('test_find');
  const q1 = atlas.getCurrentPrompt();
  atlas.submitAnswer(q1.mesh); // right
  const q2 = atlas.getCurrentPrompt();
  if (q2) atlas.submitAnswer('WRONG_MESH');
  const progress = atlas.getProgress();
  assert.equal(progress.total, 2);
  assert.equal(progress.correct, 1);
  assert.equal(progress.accuracy, 50);
  assert.ok(progress.missed_parts.length === 1);
  assert.ok(postedAtlasResult && postedAtlasResult.accuracy === 50, 'atlas test result must post back to host');
  atlas.dispose();

  // StemMol: offline addModel, styles, highlight, dispose clears viewer & WebGL context
  const mol = runtime.StemMol.createViewer(makeElement('div'));
  mol.loadStructure('HEADER TEST\nATOM 1', 'pdb', { activeSite: { resi: [1] } });
  assert.equal(addedModels.length, 1);
  assert.equal(addedModels[0].format, 'pdb');
  mol.setStyle('cartoon');
  mol.setStyle('stick');
  mol.setStyle('sphere');
  mol.setStyle('surface');
  mol.highlightSelection({ resi: [1] }, '#2dd4bf');
  for (const fn of [...disposedListeners]) fn();
  assert.ok(cleared >= 1, 'StemMol must call viewer.clear() on 3pstem:dispose');
  assert.ok(lost >= 1, 'StemMol must release WebGL context on 3pstem:dispose');
});
