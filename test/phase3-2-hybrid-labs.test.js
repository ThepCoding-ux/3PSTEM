const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const spatial = require('../public/js/spatial-lab');
const chem = require('../public/js/chem-lab');
const starters = require('../public/js/starter-labs');
const phet = require('../public/js/phet-catalog');
const { createApp } = require('../server');

function makeNode(tag = 'div') {
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    style: {},
    dataset: {},
    attrs: {},
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    disabled: false,
    hidden: false,
    classList: {
      add: c => classSet.add(c),
      remove: c => classSet.delete(c),
      contains: c => classSet.has(c),
      toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c)))
    },
    className: '',
    append(...items) {
      for (const it of items) if (it != null) { if (typeof it === 'object') it.parentNode = el; el.children.push(it); }
    },
    replaceChildren(...items) { el.children = []; el.append(...items); },
    add(opt) { el.children.push(opt); },
    setAttribute(k, v) { el.attrs[k] = String(v); },
    getAttribute(k) { return el.attrs[k]; },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    trigger(type, ev = {}) { for (const fn of (listeners.get(type) || [])) fn({ target: el, currentTarget: el, preventDefault() {}, ...ev }); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    getContext() { return null; },
    remove() {},
    get parentElement() { return el.parentNode || makeNode('div'); }
  };
  return el;
}

function walkNodes(root, out = []) {
  if (!root || typeof root !== 'object') return out;
  out.push(root);
  for (const ch of (root.children || [])) walkNodes(ch, out);
  return out;
}

test('Phase 3.2 Tier 1A spatial-lab supports custom 3D molecule JSON with CPK colors, bond orders, and neighbor inspection', () => {
  const custom = spatial.describeCustomMolecule({
    formula: 'C2H4',
    shape: 'Trigonal planar',
    bond_angle: '120°',
    polar: false,
    notes: 'พันธะคู่ C=C',
    atoms: [
      { element: 'C', pos: [-0.67, 0, 0], label: 'C1' },
      { element: 'C', pos: [0.67, 0, 0], label: 'C2' },
      { element: 'H', pos: [-1.2, 0.92, 0] },
      { element: 'H', pos: [-1.2, -0.92, 0] }
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 0, to: 2, order: 1 },
      { from: 0, to: 3, order: 1 }
    ],
    lone_pairs: [{ atom: 1, dir: [1, 0, 0] }]
  });
  assert.equal(custom.atoms.length, 4);
  assert.equal(custom.atoms[0].color, spatial.CPK_COLORS.C);
  assert.equal(custom.atoms[2].color, spatial.CPK_COLORS.H);
  assert.equal(custom.atoms[0].neighbors.length, 3);
  assert.equal(custom.bonds[0].order, 2);
  assert.equal(custom.lonePairs.length, 1);
  assert.equal(custom.formula, 'C2H4');
  assert.equal(custom.polar, false);
});

test('Phase 3.2 Tier 1B chem-lab simulates all 4 modes accurately and mounts/disposes cleanly', () => {
  const tit = chem.simulateTitration({ acidConc: 0.1, acidVol: 25, baseConc: 0.1, titrantVol: 25, weakAcid: true, pKa: 4.76, indicator: 'phenolphthalein' });
  assert.equal(tit.eqVol, 25);
  assert.ok(tit.currentPh > 7.5, `Weak acid-strong base eq pH should be basic, got ${tit.currentPh}`);
  assert.ok(tit.curve.length >= 50);
  assert.equal(chem.indicatorColorForPh(9.5, 'phenolphthalein'), '#f472b6');

  const mix = chem.simulateMixing({ preset: 'gas', concA: 0.5, volA: 50, concB: 0.5, volB: 50 });
  assert.equal(mix.limiting, 'HCl'); // 1:2 stoichiometry so 0.025 mol HCl < 0.05 mol needed
  assert.ok(mix.excessA > 0 && mix.productMoles > 0);

  const eqFwd = chem.simulateEquilibrium({ kc: 4.0, concA: 2.0, concB: 2.0, concC: 0.2, deltaH: -45, tempC: 25 });
  assert.equal(eqFwd.shift, 'forward');
  const eqRev = chem.simulateEquilibrium({ kc: 0.5, concA: 0.2, concB: 0.2, concC: 3.0, deltaH: -45, tempC: 25 });
  assert.equal(eqRev.shift, 'reverse');

  const kinUncat = chem.simulateKinetics({ order: 1, concA0: 1.0, tempC: 25, eaKj: 52, catalyzed: false });
  const kinCat = chem.simulateKinetics({ order: 1, concA0: 1.0, tempC: 25, eaKj: 52, catalyzed: true });
  assert.ok(kinCat.effectiveEa < kinUncat.effectiveEa);
  assert.ok(kinCat.halfLife > 0);

  const prevDoc = global.document;
  const prevOpt = global.Option;
  global.document = { createElement: makeNode, createElementNS: (_ns, tag) => makeNode(tag), createTextNode: text => ({ text }) };
  global.Option = class { constructor(text, value) { this.text = text; this.value = value; } };
  try {
    const target = makeNode('div');
    const inst = chem.mount(target, { mode: 'titration', params: { acidConc: 0.1, acidVol: 25, baseConc: 0.1 } });
    assert.ok(target.children.length === 1);
    inst.dispose();
  } finally {
    global.document = prevDoc;
    global.Option = prevOpt;
  }
});

test('Phase 3.2 starter-labs has 3 chem_lab starters and auto-lab fixes f(x)(x) bug', () => {
  const chemStarters = starters.LABS.filter(l => l.renderer === 'chem_lab');
  assert.equal(chemStarters.length, 3);
  for (const s of chemStarters) {
    assert.equal(s.subject_id, 'chemistry');
    assert.equal(s.chapter_id, 'chemistry.reactions');
    assert.ok(chem.MODES.includes(s.spec.mode));
  }

  const sandbox = { window: {}, globalThis: null };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  for (const rel of ['public/js/math-eval.js', 'public/js/starter-labs.js', 'public/js/auto-lab.js']) {
    vm.runInNewContext(read(rel), sandbox);
  }
  const exprs = sandbox.StemAutoLab.extractExpressionsFromContent('Given f(x) = x^2 + 1, y = 2*x - 3');
  assert.equal(exprs[0].label, 'f(x)');
  assert.equal(exprs[1].label, 'y');
  assert.ok(!exprs.some(e => e.label.includes('(x)(x)')));

  const inferredChem = sandbox.StemAutoLab.inferForQuestion({ content: 'Calculate pH during titration of acetic acid', stem_subject_id: 'chemistry' });
  assert.equal(inferredChem.renderer, 'chem_lab');
  assert.equal(inferredChem.spec.mode, 'titration');
});

test('Phase 3.2 Tier 1C diagrams.js extends jsxgraph and labs-2d.js adds pathway Play/Pause/Step & quiz mode', async () => {
  const diagramsSrc = read('public/diagrams.js');
  assert.match(diagramsSrc, /host\.StemDiagrams\s*=\s*\{\s*append,\s*mountRenderer,\s*openFullscreenLab,\s*disposeWithin,\s*verifiedEmbed,\s*RENDERER_LABELS\s*\};/);

  // Test extended JSXGraph creation via mocked board
  const calls = [];
  const head = makeNode('head');
  const origAppend = head.append.bind(head);
  head.append = (...items) => {
    origAppend(...items);
    for (const it of items) if (it?.tagName === 'SCRIPT' && typeof it.onload === 'function') queueMicrotask(() => it.onload());
  };
  const win = {
    window: null,
    crypto: { randomUUID: () => 'test-uuid' },
    requestAnimationFrame: fn => fn(),
    JXG: {
      JSXGraph: {
        initBoard: (_id, opts) => {
          calls.push({ type: 'board', opts });
          return {
            create: (type, parents, attrs) => {
              const obj = { type, parents, attrs };
              calls.push(obj);
              return obj;
            },
            resizeContainer() {}
          };
        }
      }
    },
    document: {
      createElement: makeNode,
      createElementNS: (_ns, tag) => makeNode(tag),
      querySelector: () => ({}),
      head
    },
    StemChemLab: chem
  };
  win.window = win;
  vm.runInNewContext(diagramsSrc, win);
  const target = makeNode('div');
  win.StemDiagrams.mountRenderer(target, 'jsxgraph', {
    title: 'Cyclic Quad',
    axis: true,
    points: [{ xy: [0, 0], label: 'O' }, { xy: [2, 0], label: 'A' }, { xy: [0, 2], label: 'B' }, { xy: [-2, 0], label: 'C' }],
    edges: [[1, 2]],
    circles: [{ center: 0, radius: 2, label: 'ω' }],
    polygons: [{ vertices: [1, 2, 3], fill: '#14b8a6' }],
    angles: [{ points: [1, 0, 2], label: '90°', right: true }],
    dashed_edges: [[0, 2]]
  }, { eager: true });
  await new Promise(r => setTimeout(r, 20));
  assert.ok(calls.some(c => c.type === 'polygon'));
  assert.ok(calls.some(c => c.type === 'circle'));
  assert.ok(calls.some(c => c.type === 'angle' && c.attrs.type === 'square'));
  assert.ok(calls.some(c => c.type === 'segment' && c.attrs.dash === 2));

  // Test Pathway Play/Pause/Step & Hide-Node-Names quiz mode
  const lab2dWin = {
    window: null,
    document: {
      createElement: makeNode,
      createElementNS: (_ns, tag) => makeNode(tag),
      documentElement: { dataset: { theme: 'dark' } }
    },
    addEventListener() {},
    AbortController,
    setInterval,
    clearInterval
  };
  lab2dWin.window = lab2dWin;
  vm.runInNewContext(read('public/js/labs-2d.js'), lab2dWin);
  const pwTarget = makeNode('div');
  const pwInst = lab2dWin.StemLab2D.mountPathway(pwTarget, {
    title: 'Glycolysis',
    nodes: [
      { id: 'n1', label: 'Glucose', x: 100, y: 100 },
      { id: 'n2', label: 'Pyruvate', x: 300, y: 100 }
    ],
    edges: [{ from: 'n1', to: 'n2', kind: 'activate', label: 'PFK' }]
  });
  const all = walkNodes(pwTarget);
  const playBtn = all.find(n => n.dataset?.pathwayAction === 'play');
  const stepBtn = all.find(n => n.dataset?.pathwayAction === 'step');
  const quizBtn = all.find(n => n.dataset?.pathwayAction === 'quiz');
  assert.ok(playBtn && stepBtn && quizBtn);

  // Enable hide-node-names quiz mode
  quizBtn.trigger('click');
  assert.equal(quizBtn.getAttribute('aria-pressed'), 'true');
  const maskedLabels = walkNodes(pwTarget).filter(n => n.tagName === 'TEXT').map(n => n.textContent);
  assert.ok(maskedLabels.some(t => t.includes('?')), 'Expected masked node label in quiz mode');

  // Step reveals next node
  stepBtn.trigger('click');
  const afterStepLabels = walkNodes(pwTarget).filter(n => n.tagName === 'TEXT').map(n => n.textContent);
  assert.ok(afterStepLabels.includes('Pyruvate'), 'Step should reveal active node');
  pwInst.destroy();
});

test('Phase 3.2 Tier 2 phet-catalog has ~25+ verified PhET/GeoGebra entries across all 4 subjects', () => {
  assert.ok(phet.CATALOG.length >= 25, `Expected >= 25 entries, got ${phet.CATALOG.length}`);
  const phetRx = /^https:\/\/phet\.colorado\.edu\/sims\/html\/[a-z0-9-]+\/latest\/[a-z0-9_.-]+\.html$/i;
  const ggbRx = /^https:\/\/www\.geogebra\.org\/material\/iframe\/id\/[a-z0-9]+$/i;
  const subjects = new Set();
  for (const item of phet.CATALOG) {
    subjects.add(item.subject_id);
    if (item.renderer === 'phet') assert.match(item.url, phetRx, `Invalid PhET URL: ${item.url}`);
    else if (item.renderer === 'geogebra') assert.match(item.url, ggbRx, `Invalid GeoGebra URL: ${item.url}`);
    else assert.fail(`Unexpected renderer: ${item.renderer}`);
  }
  assert.deepEqual([...subjects].sort(), ['biology', 'chemistry', 'math', 'physics']);
  assert.ok(phet.search({ subject_id: 'chemistry', q: 'acid' }).length >= 1);
  assert.ok(phet.byChapter('math.geometry').length >= 1);
});

test('Phase 3.2 Tier 3 exposes /sandbox-libs/three/OrbitControls.js, hardens widget-sandbox.html, and wires lab-manager', async t => {
  const app = createApp({
    env: { CENTRAL_PORTAL_URL: 'https://portal.test', MOCK_API_INTERNAL_URL: 'http://mock.test:3090' },
    fetchImpl: async () => Response.json({ authenticated: false }, { status: 401 })
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;

  const orbitRes = await fetch(url + '/sandbox-libs/three/OrbitControls.js');
  assert.equal(orbitRes.status, 200);
  assert.match(orbitRes.headers.get('content-type') || '', /javascript/);
  assert.equal(orbitRes.headers.get('access-control-allow-origin'), '*');
  const orbitJs = await orbitRes.text();
  assert.match(orbitJs, /from '\/sandbox-libs\/three\/three\.module\.min\.js'/);

  const sandboxHtml = read('sandbox/widget-sandbox.html');
  assert.match(sandboxHtml, /--ink:\s*var\(--text\)/);
  assert.match(sandboxHtml, /"three":"\/sandbox-libs\/three\/three\.module\.min\.js"/);
  assert.match(sandboxHtml, /"three\/addons\/":"\/sandbox-libs\/three\/addons\/"/);
  assert.match(sandboxHtml, /"OrbitControls":"\/sandbox-libs\/three\/OrbitControls\.js"/);
  assert.match(sandboxHtml, /sanitizeViewportUnits/);
  assert.match(sandboxHtml, /3pstem:sandbox:widget_error/);

  const labManagerSrc = read('public/js/lab-manager.js');
  assert.match(labManagerSrc, /openHtmlUpload/);
  assert.match(labManagerSrc, /openPhetCatalog/);
  assert.match(labManagerSrc, /dragover/);
  assert.match(labManagerSrc, /error\?\.data\?\.detail/);

  const indexHtml = read('public/index.html');
  assert.match(indexHtml, /\/js\/chem-lab\.js\?v=phase3-4-hybrid-labs/);
  assert.match(indexHtml, /\/js\/phet-catalog\.js\?v=phase3-4-hybrid-labs/);
});
