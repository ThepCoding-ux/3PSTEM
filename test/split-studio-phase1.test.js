const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const flatten = node => [node, ...(node.children || []).flatMap(flatten)];

function makeRunnerHarness() {
  const mkClassList = () => {
    const s = new Set();
    return {
      toggle(c, f) { if (f === undefined) s.has(c) ? s.delete(c) : s.add(c); else if (f) s.add(c); else s.delete(c); },
      add(c) { s.add(c); },
      remove(c) { s.delete(c); },
      contains(c) { return s.has(c); }
    };
  };
  const mkNode = tag => {
    const n = {
      tagName: String(tag).toUpperCase(),
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      dataset: {},
      hidden: false,
      style: { setProperty() {} },
      classList: mkClassList(),
      listeners: new Map(),
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); },
      add(item) { this.children.push(item); },
      insertBefore(item, next) { this.children.splice(this.children.indexOf(next), 0, item); },
      append(...items) { this.children.push(...items.filter(Boolean)); },
      replaceChildren(...items) { this.children = items.filter(Boolean); },
      querySelectorAll() { return []; },
      querySelector() { return null; },
      showModal() {},
      close() {},
      remove() {}
    };
    return n;
  };

  const doc = {
    body: Object.assign(mkNode('body'), { dataset: {} }),
    createElement: tag => mkNode(tag)
  };
  const canvasCtrl = {
    settings: { tool: 'pen', paper: 'lined' },
    refresh() { this.refreshed = true; },
    hasInk: () => false,
    undo() {},
    clear() {}
  };
  const counts = { canvasCreatedCalls: 0, customRenderedCount: 0, cleanupCount: 0 };

  const win = {
    window: null,
    document: doc,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
    Option: class { constructor(label, value) { this.label = label; this.value = value; } },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    setTimeout: () => 1,
    setInterval: () => 1,
    clearInterval: () => {},
    StemCanvas: {
      CANVAS_PRESETS: ['dot', 'lined', 'grid'],
      create(board, fig, onChange) {
        counts.canvasCreatedCalls += 1;
        // Simulate synchronous nudge() inside StemCanvas.create that previously triggered TDZ!
        onChange({ undo: false, redo: false });
        return canvasCtrl;
      }
    },
    StemDiagrams: {
      disposeWithin() { counts.cleanupCount += 1; },
      append(parent, item) {
        counts.customRenderedCount += 1;
        const f = mkNode('section');
        f.textContent = item.spec?.title || item.renderer;
        parent.append(f);
      },
      mountRenderer(target, renderer, spec) {
        const d = mkNode('div');
        d.textContent = renderer;
        target.append(d);
        return { destroy() {} };
      }
    }
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(read('public/js/focus-runner.js'), win);
  return { win, doc, counts, mkNode };
}

test('Phase 1 Split Studio: ensureScratch avoids ctrl TDZ ReferenceError and visual stage renders canvas & custom diagrams cleanly', () => {
  const focusJs = read('public/js/focus-runner.js');
  const appJs = read('public/app.js');

  assert.match(focusJs, /let ctrl = null;\s+ctrl = host\.StemCanvas/);
  assert.doesNotMatch(focusJs, /const ctrl = host\.StemCanvas/);
  assert.match(appJs, /async function launchSingleQuestion/);
  assert.match(appJs, /\/questions\/' \+ encodeURIComponent\(hydrated\.id\) \+ '\/diagrams/);

  const { win, doc, counts } = makeRunnerHarness();

  // Case 1: Subjective/drawn question without custom Lab opens Scratch Canvas WITHOUT TDZ crash!
  win.StemFocusRunner.launchSet({
    set: { title: 'Test Drawn', runner_mode: 'practice' },
    questions: [{ id: 11, title: 'Geometry Proof', content: 'Prove AE || DO', question_type: 'subjective', response_mode: 'freehand', stem_format: 'freehand' }],
    forceSplit: true
  });
  assert.equal(counts.canvasCreatedCalls, 1, 'StemCanvas.create should complete without TDZ ReferenceError');

  // Case 2: Question with hydrated diagrams mounts custom Lab immediately
  win.StemFocusRunner.launchSet({
    set: { title: 'Test Custom Lab', runner_mode: 'practice', include_solution_diagrams: true },
    questions: [{
      id: 12,
      title: 'Graph Q',
      content: 'Find minimum of x^2',
      question_type: 'short_answer',
      diagram_count: 1,
      diagrams: [{ id: 501, renderer: 'graph_2d', visibility: 'solution_only', spec: { title: 'Parabola', functions: [{ expr: 'x^2', label: 'y' }] } }]
    }],
    forceSplit: true
  });
  assert.equal(counts.customRenderedCount, 1, 'Custom diagram should mount immediately inside Split Studio');
  const custom = flatten(doc.body.children.at(-1));
  const divider = custom.find(node => node.attrs?.role === 'separator');
  assert.equal(divider.attrs['aria-valuenow'], '50');
  divider.listeners.get('keydown')[0]({ key: 'ArrowLeft', preventDefault() {} });
  assert.equal(divider.attrs['aria-valuenow'], '45');
  const toggleLab = custom.find(node => node.textContent === 'เปิดคู่กับ Lab (L)');
  const cleanupBeforeClose = counts.cleanupCount;
  toggleLab.listeners.get('click')[0]();
  assert.equal(divider.hidden, true);
  assert.ok(counts.cleanupCount > cleanupBeforeClose, 'Closing the split disposes attached diagrams');
});

function dualModeFixture() {
  const question = {
    id: 37773,
    title: 'ข้อใดจับคู่ผิด',
    content: 'ข้อใดจับคู่ผิด',
    question_type: 'mcq',
    choices: ['ตัวเลือก ก', 'ตัวเลือก ข'],
    answer_spec: {},
    canvas_preset: 'blank',
    stem_chapter_id: '',
    stem_subject_id: 'biology',
    has_lab: true,
    diagram_count: 0,
    verified_labs: [{ source: 'resource', id: 'verified-workbench' }]
  };
  const resource = {
    id: 'verified-workbench',
    title: 'Matching pairs lab',
    resource_kind: '2d_problem_lab',
    workbench_spec: { html: '<canvas id="matching"></canvas>' },
    has_solution_lab: true
  };
  const labs = {
    ok: true,
    question_labs: [
      { ...resource, id: 'unverified', workbench_spec: { html: '<div>wrong lab</div>' } },
      resource
    ],
    chapter_labs: [],
    chapter_diagrams: [],
    solution_unlocked: false
  };
  return { question, resource, labs };
}

function installLabRuntime(win) {
  const mounted = [];
  win.StemSandbox = {
    mount(target, spec) {
      mounted.push(spec);
      target.append(win.document.createElement('iframe'));
      return { dispose() {} };
    }
  };
  for (const script of ['lab-queue', 'dual-lab-viewer', 'resource-studio']) {
    vm.runInContext(read('public/js/' + script + '.js'), win);
  }
  return mounted;
}

test('Q#37773-like verified Dual-Mode Lab launches into the left Focus Workbench pane without a chapter', async () => {
  const { win, doc, mkNode } = makeRunnerHarness();
  const mounted = installLabRuntime(win);
  const { question, resource, labs } = dualModeFixture();
  const requests = [];
  win.api = async endpoint => {
    requests.push(endpoint);
    if (endpoint === '/questions/37773/diagrams') return { ok: true, items: [] };
    if (endpoint === '/questions/37773/labs') return labs;
    throw Error('Unexpected request: ' + endpoint);
  };
  const page = mkNode('main');
  doc.body.append(page);
  win.__launchStemPracticeSet = payload => win.StemFocusRunner.launchSet({
    ...payload, api: win.api, mountContainer: page
  });
  const app = read('public/app.js');
  vm.runInContext(app.slice(app.indexOf('async function launchSingleQuestion('), app.indexOf('function displayGlobalLab(')), win);

  // Same launch options as the "ฝึกข้อนี้" action in the verified Lab library.
  await win.launchSingleQuestion(question, { forceSplit: true, verifiedOnly: true });

  assert.deepEqual(requests.sort(), ['/questions/37773/diagrams', '/questions/37773/labs']);
  const nodes = flatten(page);
  const left = nodes.find(n => n.className === 'fr-vs-mount');
  assert.ok(left, 'Lab must mount in the left pane');
  assert.ok(flatten(left).some(n => n.tagName === 'IFRAME'), 'Dual-Mode viewer must mount the sandbox');
  assert.equal(mounted.length, 1);
  assert.equal(mounted[0].html, resource.workbench_spec.html, 'Mount the verified resource, not the unverified one');
  assert.equal(flatten(left).find(n => n.textContent.startsWith('Solution Lab (ล็อก')).disabled, true);
  assert.ok(!flatten(left).some(n => n.className === 'fr-lab-empty'));
  assert.ok(nodes.some(n => n.textContent === 'แล็บประจำข้อ (1)' && n.attrs['aria-pressed'] === 'true'));
  const stem = nodes.find(n => n.className === 'fr-stem');
  assert.equal(stem.innerHTML.match(/ข้อใดจับคู่ผิด/g)?.length, 1);
});

test('Focus Workbench hydrates resources even with preloaded empty diagrams, with only one ready badge while loading', async () => {
  const { win, doc } = makeRunnerHarness();
  const mounted = installLabRuntime(win);
  const { question, resource, labs } = dualModeFixture();
  let finishLabs;
  const pendingLabs = new Promise(resolve => { finishLabs = resolve; });
  const requests = [];
  win.StemFocusRunner.launchSet({
    set: { verified_lab_only: true },
    questions: [{ ...question, diagrams: [], title: 'หัวข้อที่ต่างจากโจทย์' }],
    forceSplit: true,
    api: endpoint => {
      requests.push(endpoint);
      return pendingLabs;
    }
  });
  const dialog = doc.body.children.at(-1);
  const left = flatten(dialog).find(n => n.className === 'fr-vs-mount');
  assert.deepEqual(requests, ['/questions/37773/labs']);
  assert.equal(flatten(dialog).filter(n => n.textContent === 'มี Lab แล้ว').length, 1);
  assert.ok(!flatten(left).some(n => n.textContent === 'มี Lab แล้ว'));
  assert.match(flatten(dialog).find(n => n.className === 'fr-stem').innerHTML, /<h3>หัวข้อที่ต่างจากโจทย์<\/h3>/);
  finishLabs(labs);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mounted.length, 1);
  assert.equal(mounted[0].html, resource.workbench_spec.html);
  assert.ok(!flatten(left).some(n => n.className === 'fr-lab-empty'));
  assert.ok(flatten(left).some(n => n.tagName === 'IFRAME'));
});

test('Focus version selection is explicit and skips archived Labs', () => {
  const { selectLabVersion } = require('../public/js/focus-runner.js');
  const old = { lab_key: 'diagram-37', review_status: 'verified' };
  const primary = { lab_key: 'resource-9', is_primary: true, review_status: 'unverified' };
  const archived = { lab_key: 'resource-10', is_primary: true, review_status: 'archived' };
  assert.equal(selectLabVersion([archived, old, primary]), primary);
  assert.equal(selectLabVersion([old, primary], old.lab_key), old);
  assert.equal(selectLabVersion([archived, old], archived.lab_key), null);
});

test('question inspector, verified library and Hybrid Studio consume the version contract', () => {
  const manager = read('public/js/question-workspaces.js');
  const studio = read('public/js/ai-lab-studio.js');
  const server = read('server.js');
  assert.match(manager, /include_lab_counts/);
  assert.match(manager, /query.set\('lab_filter', 'verified'\)/);
  assert.match(manager, /item\.is_primary && item\.review_status === 'verified'/);
  assert.match(manager, /ลบเวอร์ชันนี้/);
  assert.match(studio, /targetInfo\.versions\.length && !saveMode\.value/);
  assert.match(studio, /expected_lab_key:/);
  assert.match(server, /labs\/\(\?:resource\|diagram\)/);
});
