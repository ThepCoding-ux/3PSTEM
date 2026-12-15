const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Phase 1 Split Studio: ensureScratch avoids ctrl TDZ ReferenceError and visual stage renders canvas & custom diagrams cleanly', () => {
  const focusJs = read('public/js/focus-runner.js');
  const appJs = read('public/app.js');

  assert.match(focusJs, /let ctrl = null;\s+ctrl = host\.StemCanvas/);
  assert.doesNotMatch(focusJs, /const ctrl = host\.StemCanvas/);
  assert.match(appJs, /async function launchSingleQuestion/);
  assert.match(appJs, /\/questions\/' \+ encodeURIComponent\(hydrated\.id\) \+ '\/diagrams/);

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
      hidden: false,
      style: { setProperty() {} },
      classList: mkClassList(),
      listeners: new Map(),
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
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
  let canvasCreatedCalls = 0;
  let customRenderedCount = 0;
  let cleanupCount = 0;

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
        canvasCreatedCalls += 1;
        // Simulate synchronous nudge() inside StemCanvas.create that previously triggered TDZ!
        onChange({ undo: false, redo: false });
        return canvasCtrl;
      }
    },
    StemDiagrams: {
      disposeWithin() { cleanupCount += 1; },
      append(parent, item) {
        customRenderedCount += 1;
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
  vm.runInNewContext(focusJs, win);

  // Case 1: Subjective/drawn question without custom Lab opens Scratch Canvas WITHOUT TDZ crash!
  win.StemFocusRunner.launchSet({
    set: { title: 'Test Drawn', runner_mode: 'practice' },
    questions: [{ id: 11, title: 'Geometry Proof', content: 'Prove AE || DO', question_type: 'subjective', response_mode: 'freehand', stem_format: 'freehand' }],
    forceSplit: true
  });
  assert.equal(canvasCreatedCalls, 1, 'StemCanvas.create should complete without TDZ ReferenceError');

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
  assert.equal(customRenderedCount, 1, 'Custom diagram should mount immediately inside Split Studio');
  const flatten = node => [node, ...(node.children || []).flatMap(flatten)];
  const custom = flatten(doc.body.children.at(-1));
  const divider = custom.find(node => node.attrs?.role === 'separator');
  assert.equal(divider.attrs['aria-valuenow'], '50');
  divider.listeners.get('keydown')[0]({ key: 'ArrowLeft', preventDefault() {} });
  assert.equal(divider.attrs['aria-valuenow'], '45');
  const toggleLab = custom.find(node => node.textContent === 'เปิดคู่กับ Lab (L)');
  const cleanupBeforeClose = cleanupCount;
  toggleLab.listeners.get('click')[0]();
  assert.equal(divider.hidden, true);
  assert.ok(cleanupCount > cleanupBeforeClose, 'Closing the split disposes attached diagrams');
});
