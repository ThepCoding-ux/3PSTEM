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
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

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

test('Test 5.2-1 (3PSTEM): First-Class /study, /lab, /bank routes (including trailing slash), Top Nav & Button Diet', async t => {
  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' },
    fetchImpl: async (url) => {
      if (String(url).includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'u1', role: 'user' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response('{}', { status: 404 });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const authHeaders = { Authorization: 'Bearer tok123' };

  // Check #1: Unauthenticated /study, /lab, /bank must be gated by SSO; authenticated ones must carry Host CSP matching /
  const rootAuthRes = await fetch(`${baseUrl}/`, { headers: authHeaders, redirect: 'manual' });
  const rootCsp = rootAuthRes.headers.get('content-security-policy') || '';
  assert.match(rootCsp, /default-src 'self'/);
  assert.match(rootCsp, /font-src 'self' data:/);

  for (const route of ['/study', '/study/', '/lab', '/lab/', '/bank', '/bank/']) {
    const unauth = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
    assert.notEqual(unauth.status, 200, `Unauthenticated ${route} must be gated by SSO`);
  }

  // Guardrail (b): clean routes + trailing slashes return index.html HTTP 200 with private, no-store & identical Host CSP
  for (const route of ['/', '/study', '/study/', '/lab', '/lab/', '/bank', '/bank/']) {
    const res = await fetch(`${baseUrl}${route}`, { headers: authHeaders, redirect: 'manual' });
    assert.equal(res.status, 200, `${route} must return HTTP 200`);
    assert.equal(res.headers.get('content-security-policy'), rootCsp, `${route} must attach identical Host CSP as /`);
    assert.match(res.headers.get('cache-control') || '', /private,\s*no-store/i, `${route} must set private, no-store`);
    const body = await res.text();
    assert.match(body, /<nav id="sections"/, `${route} must serve index.html SPA shell`);
  }

  // Serve new static assets /css/motion.css?v=phase52 and /js/command-palette.js?v=phase52 cleanly
  for (const [assetUrl, typeRx] of [
    ['/css/motion.css?v=phase52', /text\/css/i],
    ['/js/command-palette.js?v=phase52', /javascript/i]
  ]) {
    const aRes = await fetch(`${baseUrl}${assetUrl}`, { headers: authHeaders, redirect: 'manual' });
    assert.equal(aRes.status, 200, `${assetUrl} must return HTTP 200`);
    assert.match(aRes.headers.get('content-type') || '', typeRx, `${assetUrl} must return proper Content-Type`);
  }

  // Check #2: Unauthenticated sandbox ?v=phase52 loader assets return HTTP 200 with CORS & pass widget-sandbox isLocalAsset()
  const sandboxHtml = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  const isLocalAssetMatch = sandboxHtml.match(/function\s+isLocalAsset\s*\(url\)\s*\{[\s\S]*?\}/);
  assert.ok(isLocalAssetMatch, 'widget-sandbox.html must define isLocalAsset(url)');
  const isLocalAsset = new Function('url', isLocalAssetMatch[0] + '\nreturn isLocalAsset(url);');
  for (const sbScript of [
    '/sandbox-libs/stem3d/stem3d-helper.js?v=phase52',
    '/sandbox-libs/tools/geo-earth-logic.js?v=phase52',
    '/sandbox-libs/tools/geo-earth-app.js?v=phase52',
    '/sandbox-libs/tools/astro-sky-logic.js?v=phase52',
    '/sandbox-libs/tools/astro-sky-app.js?v=phase52'
  ]) {
    assert.equal(isLocalAsset(sbScript), true, `widget-sandbox isLocalAsset must allow ${sbScript}`);
    const sRes = await fetch(`${baseUrl}${sbScript}`, { redirect: 'manual' });
    assert.equal(sRes.status, 200, `${sbScript} must return HTTP 200 without auth cookies`);
    assert.equal(sRes.headers.get('access-control-allow-origin'), '*');
    assert.equal(sRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
  }

  // index.html structure: Six workspaces with crystallization in the ecosystem menu, root-relative paths, ?v=phase52+, Command Palette trigger
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const nav = html.match(/<nav id="sections"[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = Array.from(nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g), m => m[1]);
  assert.deepEqual(links, ['/?workspace=learn', '/?workspace=lab-questions', '/?workspace=practice', '/?workspace=labs', '/?workspace=chat', '/?workspace=graph']);
  assert.ok(html.includes('id="cmd-palette-trigger"'), 'index.html must include topbar Command Palette trigger');
  assert.match(html, /\/css\/motion\.css\?v=phase(?:5[23]|6)/, 'index.html must load /css/motion.css?v=phase52+');
  assert.match(html, /\/js\/command-palette\.js\?v=phase(?:5[23]|6)/, 'index.html must load /js/command-palette.js?v=phase52+');
  assert.match(html, /\/app\.css\?v=phase(?:5[23]|6)/, 'index.html must bump app.css to ?v=phase52+');
  assert.match(html, /\/js\/motion-ux\.js\?v=phase(?:5[23]|6)/, 'index.html must bump motion-ux.js to ?v=phase52+');

  // Verify every stylesheet/script src in index.html is either root-relative '/' or https://tpwork.site
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const u = m[1];
    if (u.startsWith('https://')) continue;
    assert.ok(u.startsWith('/'), `Asset/link "${u}" must be root-relative for /lab /study /bank routes`);
  }

  // Button Diet checks:
  // 1. /study (renderChapters) must NOT mount duplicate Resource Studio or duplicate '+ เพิ่ม Resource' button
  const studyHomeSrc = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  assert.doesNotMatch(studyHomeSrc, /StemResourceStudio\.mount/, 'study-home.js must not duplicate Resource Studio on /study');
  assert.doesNotMatch(studyHomeSrc, /\+ เพิ่ม Resource/, 'study-home.js must not render duplicate + เพิ่ม Resource button on /study');

  // 2. Lab Queue cards reduced to 2 primary actions: 'สร้าง / วางโค้ด Lab' + 'ฝึกคู่กับ Lab'
  const labQueueSrc = fs.readFileSync(path.join(ROOT, 'public/js/lab-queue.js'), 'utf8');
  assert.match(labQueueSrc, /สร้าง \/ วางโค้ด Lab/, 'lab-queue.js must consolidate creation into สร้าง / วางโค้ด Lab');
  assert.match(labQueueSrc, /ฝึกคู่กับ Lab/, 'lab-queue.js must provide compact ฝึกคู่กับ Lab action');
  assert.doesNotMatch(labQueueSrc, /เปิด หน้าจอฝึกโจทย์คู่กับ Lab/, 'lab-queue.js must remove verbose duplicate button label');

  // 3. Focus Runner 5E-QPOCER collapsed by default (expanded: false across all modes)
  const runner = require(path.join(ROOT, 'public/js/focus-runner.js'));
  for (const mode of ['LOW_FLOOR_WORKED', 'HIGH_CEILING_FADED_QPOCER', 'WIDE_WALLS_PF_CER', 'MASTERED_TRANSFER_FSRS', null]) {
    assert.equal(runner.resolveQpcerAutoState(mode).expanded, false, `5E-QPOCER must default collapsed for mode ${mode}`);
  }
  assert.equal(runner.resolveQpcerDisplayState('LOW_FLOOR_WORKED', true).expanded, true, 'Manual toggle must still expand 5E-QPOCER');

  // 4. Bank Advanced Filters Drawer (<dialog>) & /lab 3-tab hub in app.js / exam-arena.js
  const appSrc = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  const arenaSrc = fs.readFileSync(path.join(ROOT, 'public/js/exam-arena.js'), 'utf8');
  assert.match(appSrc, /kl-filter-drawer|ตัวกรองเพิ่มเติม/, 'app.js must provide Advanced Filters drawer on /bank');
  assert.match(arenaSrc, /kl-filter-drawer|ตัวกรองเพิ่มเติม/, 'exam-arena.js must provide Advanced Filters drawer on Archive');
  assert.match(appSrc, /คลัง 3D & เครื่องมือ/, 'app.js must provide 3-tab /lab hub');
});

test('Test 5.2-2 (3PSTEM): Kinetic Lab Motion Choreography v1.0 (Tokens, FLIP + Cancel Guard, Digit Reel, Dual Reduced-Motion, Command Palette)', async () => {
  const motionCssPath = path.join(ROOT, 'public/css/motion.css');
  const cmdPalettePath = path.join(ROOT, 'public/js/command-palette.js');
  assert.ok(fs.existsSync(motionCssPath), 'public/css/motion.css must exist');
  assert.ok(fs.existsSync(cmdPalettePath), 'public/js/command-palette.js must exist');

  const motionCss = fs.readFileSync(motionCssPath, 'utf8');
  for (const token of [
    '--dur-press: 90ms',
    '--dur-snap: 160ms',
    '--dur-settle: 240ms',
    '--dur-route: 320ms',
    '--dur-expand: 460ms',
    '--dur-hero: 640ms',
    '--dur-stagger: 28ms',
    '--ease-arrive: cubic-bezier(.16, 1, .3, 1)',
    '--ease-depart: cubic-bezier(.4, 0, 1, 1)',
    '--ease-move: cubic-bezier(.22, .68, .2, 1)',
    '--ease-spring: cubic-bezier(.2, .85, .3, 1.12)',
    '--ease-numeric: cubic-bezier(.2, .65, .22, 1)'
  ]) {
    assert.ok(motionCss.includes(token), `motion.css missing required token: ${token}`);
  }
  assert.match(motionCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(motionCss, /transform-origin:\s*0\s+0/, 'FLIP dialog must enforce transform-origin: 0 0');
  assert.doesNotMatch(motionCss, EMOJI_RX);
  assert.doesNotMatch(motionCss, CDN_RX);

  // Zero innerHTML in motion-ux.js & command-palette.js
  const motionSrc = fs.readFileSync(path.join(ROOT, 'public/js/motion-ux.js'), 'utf8');
  const cmdSrc = fs.readFileSync(cmdPalettePath, 'utf8');
  assert.doesNotMatch(motionSrc, /\.innerHTML\b/, 'motion-ux.js must not use innerHTML');
  assert.doesNotMatch(cmdSrc, /\.innerHTML\b/, 'command-palette.js must not use innerHTML');
  assert.doesNotMatch(cmdSrc, EMOJI_RX);
  assert.match(motionSrc, /transformOrigin\s*=\s*['"]0 0['"]|transform-origin/, 'expandLabSpecimen must set transform-origin 0 0');
  assert.match(motionSrc, /skipTransition/, 'Dual reduced-motion guard must call skipTransition()');
  assert.match(motionSrc, /addEventListener\(\s*['"]change['"]/, 'Dual reduced-motion guard must subscribe to matchMedia change');

  // Unit-test Kinetic Lab runtime methods in motion-ux.js
  const motion = require(path.join(ROOT, 'public/js/motion-ux.js'));
  for (const fn of [
    'transitionRoute',
    'expandLabSpecimen',
    'animateDigitReel',
    'playAnswerFeedback',
    'playSolutionUnlock',
    'openModalMotion',
    'closeModalMotion',
    'cancelAllAnimations'
  ]) {
    assert.equal(typeof motion[fn], 'function', `StemMotionUX.${fn} must be exported`);
  }

  // Test Digit Reel: aria-label real value, static comma, skips re-run when value unchanged
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  let animateCalls = 0;
  function makeMockNode(tag) {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const node = {
      tagName: tag.toUpperCase(),
      dataset: {},
      style: { setProperty: () => {}, removeProperty: () => {} },
      textContent: '',
      children,
      classList: {
        add: (...c) => c.forEach(x => classes.add(x)),
        remove: (...c) => c.forEach(x => classes.delete(x)),
        contains: c => classes.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: k => attrs.get(k) ?? null,
      append: (...els) => { children.push(...els); },
      appendChild: el => { children.push(el); return el; },
      replaceChildren: (...els) => { children.length = 0; children.push(...els); },
      addEventListener: () => {},
      removeEventListener: () => {},
      focus: () => {},
      animate: () => {
        animateCalls++;
        return {
          cancel: () => {},
          finished: Promise.resolve(),
          addEventListener: () => {}
        };
      }
    };
    return node;
  }
  globalThis.document = { createElement: makeMockNode };
  globalThis.window = { matchMedia: () => ({ matches: false, addEventListener: () => {} }) };
  try {
    const hostEl = makeMockNode('strong');
    motion.animateDigitReel(hostEl, 816470);
    assert.equal(hostEl.getAttribute('aria-label'), '816,470', 'Digit reel must set exact aria-label');
    const callsAfterFirst = animateCalls;
    assert.ok(callsAfterFirst >= 6, 'Digit reel must animate numeric columns');
    motion.animateDigitReel(hostEl, 816470);
    assert.equal(animateCalls, callsAfterFirst, 'Digit reel must NOT re-run when value is unchanged');
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }

  // Guardrail (a): FLIP cancellation if dialog closes mid-animation must NOT call mountContent and MUST call onDispose
  const fakeListeners = new Map();
  let mountedCount = 0;
  let disposedCount = 0;
  let animCancelled = false;
  const fakeDialog = {
    tagName: 'DIALOG',
    open: false,
    isConnected: true,
    className: '',
    dataset: {},
    style: {},
    children: [],
    classList: { add: () => {}, remove: () => {} },
    setAttribute: () => {},
    append: (...els) => { fakeDialog.children.push(...els); },
    replaceChildren: () => {},
    remove: () => { fakeDialog.isConnected = false; },
    showModal: () => { fakeDialog.open = true; },
    close: () => {
      fakeDialog.open = false;
      (fakeListeners.get('close') || []).forEach(fn => fn());
    },
    addEventListener: (ev, fn) => {
      if (!fakeListeners.has(ev)) fakeListeners.set(ev, []);
      fakeListeners.get(ev).push(fn);
    },
    getBoundingClientRect: () => ({ left: 40, top: 40, width: 800, height: 600 }),
    animate: () => ({
      cancel: () => { animCancelled = true; },
      finished: new Promise(resolve => setTimeout(resolve, 40)),
      addEventListener: () => {}
    })
  };
  globalThis.document = {
    createElement: tag => (tag === 'dialog' ? fakeDialog : makeMockNode(tag)),
    body: { appendChild: () => {}, append: () => {} }
  };
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    requestAnimationFrame: fn => { fn(); return 1; }
  };
  try {
    const handle = motion.expandLabSpecimen({
      sourceEl: { getBoundingClientRect: () => ({ left: 10, top: 10, width: 200, height: 150 }), focus: () => {} },
      title: 'Test 3D Lab',
      mountDelayMs: 30,
      mountContent: () => { mountedCount++; },
      onDispose: () => { disposedCount++; }
    });
    // Close immediately mid-FLIP before mountDelayMs fires
    fakeDialog.close();
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.equal(mountedCount, 0, 'Guardrail (a): closing dialog mid-FLIP must cancel delayed mountContent');
    assert.equal(disposedCount, 1, 'Guardrail (a): closing dialog must call onDispose exactly once');
    assert.equal(animCancelled, true, 'Guardrail (a): closing dialog mid-FLIP must cancel active FLIP animation');
    assert.equal(typeof handle?.close, 'function');
  } finally {
    globalThis.document = origDoc;
    globalThis.window = origWin;
  }
});

test('Test 5.2-3 (3PSTEM): Geo Earth 3D & Astro Sky 3D mount cleanly with Stem3D, Bank Thai badges & impeccable detect = 0', () => {
  // 1. Stem3D exposes THREE and onTick alias for full compatibility
  const helperSrc = fs.readFileSync(path.join(ROOT, 'sandbox/libs/stem3d-helper.js'), 'utf8');
  assert.match(helperSrc, /\bTHREE\s*:\s*T\b/, 'stem3d-helper.js must expose Stem3D.THREE');
  assert.match(helperSrc, /\bonTick\s*:/, 'stem3d-helper.js createStage must expose onTick alias for onFrame');

  // 2. Geo Earth & Astro Sky resolve host.THREE || Stem3D.THREE and use onFrame
  const geoSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/geo-earth-app.js'), 'utf8');
  const astroSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/astro-sky-app.js'), 'utf8');
  assert.match(geoSrc, /host\.THREE\s*\|\|\s*Stem3D\.THREE|Stem3D\?\.THREE/, 'geo-earth-app.js must resolve host.THREE fallback');
  assert.match(astroSrc, /host\.THREE\s*\|\|\s*Stem3D\.THREE|Stem3D\?\.THREE/, 'astro-sky-app.js must resolve host.THREE fallback');
  assert.match(geoSrc, /stage\.onFrame/, 'geo-earth-app.js must use stage.onFrame for auto-spin');

  // Simulate real mount of Geo Earth & Astro Sky with window.THREE (sibling to Stem3D)
  const geoLogic = require(path.join(ROOT, 'sandbox/tools/geo-earth-logic.js'));
  const astroLogic = require(path.join(ROOT, 'sandbox/tools/astro-sky-logic.js'));
  function makeDummyThree() {
    class Vec3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } normalize() { return this; } }
    class Obj { constructor() { this.position = { set: () => {} }; this.rotation = { y: 0 }; this.quaternion = { setFromUnitVectors: () => {} }; this.children = []; } add(...a) { this.children.push(...a); } traverse(fn) { fn(this); } }
    class Geo { setFromPoints() { return this; } clone() { return this; } dispose() {} }
    class Mat { dispose() {} }
    return {
      Vector3: Vec3,
      Group: Obj,
      Mesh: Obj,
      Line: Obj,
      Color: class { constructor(c) { this.c = c; } },
      CanvasTexture: class { constructor() { this.needsUpdate = false; } dispose() {} },
      SphereGeometry: Geo,
      CircleGeometry: Geo,
      BufferGeometry: Geo,
      MeshStandardMaterial: Mat,
      MeshBasicMaterial: Mat,
      LineBasicMaterial: Mat,
      DoubleSide: 2
    };
  }
  function runToolMount(appSrc, globalProp, logicProp, logicVal) {
    let renderedText = '';
    const makeDomNode = tag => {
      const n = {
        tagName: tag.toUpperCase(),
        style: {},
        dataset: {},
        children: [],
        width: 512,
        height: 256,
        textContent: '',
        setAttribute: () => {},
        addEventListener: () => {},
        querySelectorAll: () => [],
        add: () => {},
        append: (...c) => { n.children.push(...c); },
        replaceChildren: (...c) => {
          n.children = c;
          renderedText = c.map(x => x.textContent || '').join(' ');
        },
        getContext: () => ({
          fillRect: () => {}, beginPath: () => {}, moveTo: () => {}, lineTo: () => {},
          closePath: () => {}, fill: () => {}, stroke: () => {}, arc: () => {}
        })
      };
      return n;
    };
    const fakeThree = makeDummyThree();
    const stageCalls = { onFrame: 0 };
    const ctx = {
      [logicProp]: logicVal,
      THREE: fakeThree,
      Stem3D: {
        createStage: () => ({
          scene: { add: () => {}, remove: () => {} },
          mountToolbar: () => {},
          requestRender: () => {},
          onFrame: () => { stageCalls.onFrame++; },
          playback: { play: () => {}, pause: () => {} },
          dispose: () => {}
        })
      },
      document: { createElement: makeDomNode, documentElement: { dataset: { theme: 'dark' } } },
      window: {
        matchMedia: () => ({ matches: false }),
        addEventListener: () => {},
        removeEventListener: () => {}
      },
      Option: class { constructor(t, v) { this.text = t; this.value = v; } }
    };
    ctx.globalThis = ctx;
    vm.runInNewContext(appSrc, ctx);
    const container = makeDomNode('div');
    const inst = ctx[globalProp].mount(container);
    return { inst, renderedText, stageCalls };
  }
  const geoOut = runToolMount(geoSrc, 'StemGeoEarthApp', 'StemGeoEarthLogic', geoLogic);
  assert.ok(geoOut.inst && typeof geoOut.inst.dispose === 'function', 'Geo Earth must mount even when THREE is only on host.THREE');
  assert.doesNotMatch(geoOut.renderedText, /ไม่สามารถโหลดเอนจิน/, 'Geo Earth must NOT show engine load error');
  assert.equal(geoOut.stageCalls.onFrame, 1, 'Geo Earth must register auto-spin with stage.onFrame');

  const astroOut = runToolMount(astroSrc, 'StemAstroSkyApp', 'StemAstroSkyLogic', astroLogic);
  assert.ok(astroOut.inst && typeof astroOut.inst.dispose === 'function', 'Astro Sky must mount even when THREE is only on host.THREE');
  assert.doesNotMatch(astroOut.renderedText, /ไม่สามารถโหลดเอนจิน/, 'Astro Sky must NOT show engine load error');

  // 3. Cache-bust ?v=phase52 on flagship-tools.js & widget-sandbox.html stem3d-helper.js
  const flagshipSrc = fs.readFileSync(path.join(ROOT, 'public/js/flagship-tools.js'), 'utf8');
  assert.match(flagshipSrc, /geo-earth-app\.js\?v=phase52/, 'flagship-tools.js must cache-bust geo-earth-app.js?v=phase52');
  assert.match(flagshipSrc, /astro-sky-app\.js\?v=phase52/, 'flagship-tools.js must cache-bust astro-sky-app.js?v=phase52');
  const sandboxHtml = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  assert.match(sandboxHtml, /stem3d-helper\.js\?v=phase52/, 'widget-sandbox.html must cache-bust stem3d-helper.js?v=phase52');

  // 4. Bank UI Thai badges & formatExamPackTitle usage
  const arenaSrc = fs.readFileSync(path.join(ROOT, 'public/js/exam-arena.js'), 'utf8');
  const focusSrc = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(focusSrc, /formatExamPackTitle/, 'focus-runner.js renderSetsHub must format long exam pack titles');
  assert.match(arenaSrc, /formatDifficultyLabel|ระดับความยาก/, 'exam-arena.js must render Thai difficulty badge instead of raw Diff X.X');
  assert.match(arenaSrc, /formatChapterLabel/, 'exam-arena.js must map raw chapter IDs to Thai labels');

  // 5. Guardrail (d): Anti-Slop Gate covering existing + NEW files (motion.css & command-palette.js)
  const detectOut = runImpeccableDetect(
    [
      'public/index.html', 'public/app.css', 'public/css/motion.css',
      'public/js/study-home.js', 'public/js/resource-studio.js',
      'public/js/focus-runner.js', 'public/js/command-palette.js',
      'sandbox/tools/periodic-table-app.js'
    ],
    ROOT
  );
  assert.doesNotMatch(detectOut, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${detectOut}`);
});
