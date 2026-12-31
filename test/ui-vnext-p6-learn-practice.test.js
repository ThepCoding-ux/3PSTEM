const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createFakeDom() {
  const byId = new Map();

  class FakeElement {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.id = '';
      this.className = '';
      this._text = '';
      this._html = '';
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.type = '';
      this.href = '';
      this.target = '';
      this.rel = '';
      this.rows = 0;
      this.placeholder = '';
      this.dataset = {};
      this.style = { setProperty(k, v) { this[k] = v; } };
      this.attributes = new Map();
      this.children = [];
      this.listeners = new Map();
      this.isConnected = true;
      this.parentNode = null;
      const self = this;
      this.classList = {
        _set() { return new Set(self.className.split(/\s+/).filter(Boolean)); },
        _save(s) { self.className = [...s].join(' '); },
        add(...names) { const s = this._set(); names.forEach(n => s.add(n)); this._save(s); },
        remove(...names) { const s = this._set(); names.forEach(n => s.delete(n)); this._save(s); },
        contains(name) { return this._set().has(name); },
        toggle(name, force) {
          const s = this._set();
          const on = force === undefined ? !s.has(name) : Boolean(force);
          if (on) s.add(name); else s.delete(name);
          this._save(s);
          return on;
        }
      };
    }

    get textContent() {
      if (this.children.length) {
        return this._text + this.children.map(c => c.textContent).join('');
      }
      return this._text;
    }

    set textContent(v) {
      this._text = String(v ?? '');
      this._html = '';
      this.children = [];
    }

    get innerHTML() {
      return this._html || this.textContent;
    }

    set innerHTML(v) {
      this._html = String(v ?? '');
      this._text = '';
      this.children = [];
    }

    get childNodes() {
      return this.children;
    }

    setAttribute(k, v) {
      const val = String(v);
      this.attributes.set(k, val);
      if (k === 'id') { this.id = val; byId.set(val, this); }
      if (k === 'class') this.className = val;
      if (k === 'href') this.href = val;
    }

    getAttribute(k) {
      return this.attributes.has(k) ? this.attributes.get(k) : null;
    }

    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        if (typeof n === 'string') {
          const t = new FakeElement('#text');
          t._text = n;
          this.children.push(t);
        } else {
          n.parentNode = this;
          if (n.id) byId.set(n.id, n);
          this.children.push(n);
        }
      }
    }

    insertBefore(node, ref) {
      if (!node) return node;
      node.parentNode = this;
      if (node.id) byId.set(node.id, node);
      const i = this.children.indexOf(ref);
      if (i === -1) this.children.push(node);
      else this.children.splice(i, 0, node);
      return node;
    }

    add(item) {
      if (!item) return;
      this.children.push(item);
    }

    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      this._html = '';
      this.append(...nodes);
    }

    remove() {
      if (this.id) byId.delete(this.id);
      if (this.parentNode) {
        this.parentNode.children = this.parentNode.children.filter(c => c !== this);
        this.parentNode = null;
      }
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }

    async dispatch(type, ev = {}) {
      const list = this.listeners.get(type) || [];
      for (const fn of list) {
        await fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...ev });
      }
    }

    focus() {}
    scrollIntoView() {}

    _walk(pred, out = []) {
      if (pred(this)) out.push(this);
      for (const c of this.children) {
        if (typeof c?._walk === 'function') c._walk(pred, out);
      }
      return out;
    }

    querySelectorAll(sel) {
      return this._walk(el => matchesSelector(el, sel));
    }

    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }

    get allText() {
      const selfText = this._html
        ? this._html.replace(/<[^>]+>/g, ' ')
        : this._text;
      return [selfText, ...this.children.map(c => (c?.allText ?? c?.text ?? ''))].join(' ');
    }
  }

  function matchesSelector(el, sel) {
    if (!el || el.tagName === '#TEXT') return false;
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    if (sel.startsWith('.')) return el.className.split(/\s+/).includes(sel.slice(1));
    const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
    if (attrMatch) return el.getAttribute(attrMatch[1]) === attrMatch[2] || el.dataset[camelize(attrMatch[1])] === attrMatch[2];
    const attrOnly = sel.match(/^\[([a-zA-Z0-9_-]+)\]$/);
    if (attrOnly) return el.attributes.has(attrOnly[1]) || el.dataset[camelize(attrOnly[1])] !== undefined;
    return el.tagName === sel.toUpperCase();
  }

  function camelize(str) {
    return str.replace(/^data-/, '').replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
  }

  const body = new FakeElement('body');
  const docListeners = new Map();
  const document = {
    body,
    activeElement: null,
    createElement(tag) { return new FakeElement(tag); },
    getElementById(id) { return byId.get(id) || body.querySelector('#' + id); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatch(type, ev) {
      for (const fn of (docListeners.get(type) || [])) fn({ stopPropagation() {}, preventDefault() {}, ...ev });
    }
  };

  return { document, body, FakeElement };
}

function loadLearnHubInVm(fakeDom, extraGlobals = {}) {
  const window = {
    document: fakeDom.document,
    location: { search: '', pathname: '/', assign() {} },
    history: { pushState() {}, replaceState() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: fn => fn(),
    dispatchEvent() {},
    addEventListener() {},
    StemIcons: {
      svg: (name, size) => `<svg data-icon="${name}" width="${size}"></svg>`
    },
    StemMath: {
      escape: v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])),
      render: (v, prose = s => s) => prose(String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])))
    },
    ...extraGlobals
  };
  window.window = window;
  const ctx = {
    window,
    document: fakeDom.document,
    globalThis: window,
    URLSearchParams,
    Event: class Event { constructor(type) { this.type = type; } },
    AbortController,
    console
  };
  vm.runInNewContext(read('public/js/learn-hub.js'), ctx);
  return { StemLearnHub: window.StemLearnHub, window };
}

function sampleSummary(overrides = {}) {
  return {
    ok: true,
    updated_at: '2026-12-31T02:00:00.000Z',
    pools: {
      curated_questions: 128,
      promoted_questions: 132,
      archive_en_total: 816000,
      archive_en_promoted: 4
    },
    labs: {
      stem_ready_total: 24
    },
    collections: {
      curated_stem_count: 6,
      curated_other_count: 2
    },
    review_queue: {
      source: 'unified_error_hub',
      inbox: 3,
      reviewing: 2,
      due_total: 5,
      total: 5,
      by_subject: { math: 3, physics: 2 }
    },
    resume: {
      kind: 'question',
      id: '991',
      label: 'ข้อใดจับคู่ผิดมากที่สุดเกี่ยวกับเซลล์พืช',
      session_title: 'ชีววิทยา · เซลล์และโมเลกุล',
      subtitle: 'ฝึกโจทย์ล่าสุด · 3PMock',
      subject_id: 'biology',
      chapter_id: 'biology.cell',
      updated_at: 1735600000000
    },
    subjects: [
      {
        id: 'math',
        name_th: 'คณิตศาสตร์',
        curated_questions: 50,
        ready_labs: 8,
        bkt_mastery_pct: 64,
        review_due: 3,
        chapters: [
          { id: 'math.calculus', name_th: 'แคลคูลัส', curated_questions: 20, ready_labs: 3, bkt_mastery_pct: 64, review_due: 2 },
          { id: 'math.vectors', name_th: 'เวกเตอร์สามมิติ', curated_questions: 15, ready_labs: 2, bkt_mastery_pct: null, review_due: 0 }
        ]
      },
      {
        id: 'physics',
        name_th: 'ฟิสิกส์',
        curated_questions: 40,
        ready_labs: 6,
        bkt_mastery_pct: null,
        review_due: 2,
        chapters: [
          { id: 'physics.mechanics', name_th: 'กลศาสตร์', curated_questions: 25, ready_labs: 4, bkt_mastery_pct: 42, review_due: 2 }
        ]
      },
      {
        id: 'chemistry',
        name_th: 'เคมี',
        curated_questions: 20,
        ready_labs: 5,
        bkt_mastery_pct: null,
        review_due: 0,
        chapters: [
          { id: 'chemistry.bonding', name_th: 'พันธะเคมี', curated_questions: 20, ready_labs: 5, bkt_mastery_pct: null, review_due: 0 }
        ]
      },
      {
        id: 'biology',
        name_th: 'ชีววิทยา',
        curated_questions: 18,
        ready_labs: 5,
        bkt_mastery_pct: null,
        review_due: 0,
        chapters: [
          { id: 'biology.cell', name_th: 'เซลล์และโมเลกุล', curated_questions: 18, ready_labs: 5, bkt_mastery_pct: null, review_due: 0 }
        ]
      }
    ],
    ...overrides
  };
}

function makeFakeStore(summary, routeParams = {}) {
  const listeners = new Set();
  let refreshCount = 0;
  return {
    state: {
      summary,
      route: { workspace: 'learn', params: routeParams }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    emit(nextSummary) {
      this.state.summary = nextSummary;
      for (const fn of [...listeners]) fn(this.state);
    },
    listenerCount() { return listeners.size; },
    actions: {
      refreshSummary() {
        refreshCount++;
        return Promise.resolve(this.state?.summary);
      },
      navigate() {}
    },
    get refreshCount() { return refreshCount; }
  };
}

test('Learn Hub renders clean resume session_title, review_queue.due_total, unstarted BKT, 4 STEM tracks, and secondary EN archive strip', () => {
  const dom = createFakeDom();
  const { StemLearnHub } = loadLearnHubInVm(dom);
  const store = makeFakeStore(sampleSummary());
  const container = dom.document.createElement('section');
  dom.body.append(container);

  const practiceCalls = [];
  const navCalls = [];
  const handle = StemLearnHub.mount(container, store, {
    startPractice: opts => { practiceCalls.push(opts); },
    navigate: (ws, p) => { navCalls.push({ ws, p }); }
  });

  const text = container.allText;
  // Clean resume title & subtitle (NOT bare stem!)
  assert.match(text, /ชีววิทยา · เซลล์และโมเลกุล/);
  assert.match(text, /ฝึกโจทย์ล่าสุด · 3PMock/);
  assert.doesNotMatch(text, /ข้อใดจับคู่ผิดมากที่สุดเกี่ยวกับเซลล์พืช/);

  // Review Due KPI from store.state.summary.review_queue
  assert.match(text, /Review Due ·\s*5/);
  assert.match(text, /รอคัดกรอง 3 · กำลังทบทวน 2/);

  // Unified truth pills
  assert.match(text, /โจทย์พร้อมฝึก 128 ข้อ/);
  assert.match(text, /Lab พร้อมเล่น 24 รายการ/);
  assert.match(text, /ชุดข้อสอบ 3PMock 6 ชุด/);

  // All 4 STEM subjects present
  for (const name of ['คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา']) {
    assert.ok(text.includes(name), `Missing subject track: ${name}`);
  }

  // BKT: unattempted = "ยังไม่เริ่ม" (not 0%), attempted = "64%"
  assert.match(text, /64%/);
  assert.match(text, /ยังไม่เริ่ม/);
  assert.doesNotMatch(text, /\b0%/);

  // First track expanded by default; has chapter actions: ฝึก 10 ข้อ, Lab, โน้ต
  const calcRow = container.querySelector('[data-chapter-id="math.calculus"]');
  assert.ok(calcRow, 'Expected math.calculus chapter row');
  const rowButtons = calcRow.querySelectorAll('button').map(b => b.textContent);
  assert.deepEqual(rowButtons, ['ฝึก 10 ข้อ', 'Lab', 'โน้ต']);

  // Click "ฝึก 10 ข้อ"
  calcRow.querySelectorAll('button')[0].dispatch('click');
  assert.equal(practiceCalls.length, 1);
  assert.equal(practiceCalls[0].chapter_id, 'math.calculus');
  assert.equal(practiceCalls[0].subtopic_id, '');
  assert.equal(practiceCalls[0].collection_id, '');
  assert.equal(practiceCalls[0].count, 10);

  // Click "Lab"
  calcRow.querySelectorAll('button')[1].dispatch('click');
  assert.equal(navCalls.length, 1);
  assert.equal(navCalls[0].ws, 'labs');
  assert.equal(navCalls[0].p.chapter_id, 'math.calculus');

  // Click "ซ่อมจุดพลาด 10 ข้อ"
  const drillBtn = container.querySelector('.lh-error-drill-btn');
  assert.ok(drillBtn, 'Expected error drill button when due_total > 0');
  drillBtn.dispatch('click');
  assert.equal(practiceCalls[1].error_drill, true);
  assert.equal(practiceCalls[1].subject_id, '');
  assert.equal(practiceCalls[1].chapter_id, '');
  assert.equal(practiceCalls[1].subtopic_id, '');
  assert.equal(practiceCalls[1].collection_id, '');
  assert.equal(practiceCalls[1].count, 10);

  // Secondary EN archive strip separate from curated KPIs
  assert.match(text, /คลังโจทย์กลาง EN:\s*816,000 ข้อ \(โปรโมตแล้ว 4 ข้อ\)/);
  assert.match(text, /ชุดข้อสอบนอกกลุ่ม STEM:\s*2 ชุด/);
  const archBtn = container.querySelector('.lh-archive-btn');
  assert.ok(archBtn, 'Expected archive search button');
  archBtn.dispatch('click');
  assert.equal(navCalls[1].ws, 'practice');
  assert.equal(navCalls[1].p.subview, 'archive');

  // Empty resume state check
  store.emit(sampleSummary({ resume: null, updated_at: '2026-12-31T02:01:00.000Z' }));
  assert.match(container.allText, /เริ่มบทแรกเพื่อบันทึกความคืบหน้าอัตโนมัติ/);
  assert.ok(container.querySelector('.lh-pick-btn'));

  // Clean unmount removes store listener
  assert.equal(store.listenerCount(), 1);
  handle.unmount();
  assert.equal(store.listenerCount(), 0);
});

test('In-App Review Drawer fetches /crystallization/hub, escapes XSS, patches /crystallization/:id, and refreshes summary', async () => {
  const dom = createFakeDom();
  const { StemLearnHub } = loadLearnHubInVm(dom);
  const store = makeFakeStore(sampleSummary());
  const calls = [];

  const api = async (route, opts) => {
    calls.push({ route, opts });
    if (route.startsWith('/crystallization/hub')) {
      return {
        ok: true,
        summary: { total: 1, inbox: 1, reviewing: 0, crystallized: 0 },
        items: [
          {
            id: 77,
            subject: 'math',
            status: 'inbox',
            mistake_count: 2,
            error_tags: ['arithmetic_slip'],
            error_tag_labels: ['คิดเลขพลาด'],
            question_snapshot: {
              title: 'แก้สมการ <script>alert(1)</script>',
              content: 'หาค่า $x$ เมื่อ $x^2=9$'
            },
            crystallized_note: 'โน้ตเดิม'
          }
        ]
      };
    }
    if (route === '/crystallization/77' && opts?.method === 'PATCH') {
      return { ok: true };
    }
    throw new Error('Unexpected route: ' + route);
  };

  StemLearnHub.openReviewDrawer({ store, api });
  await new Promise(r => setImmediate(r));

  const drawer = dom.document.getElementById('rv-drawer');
  assert.ok(drawer, 'Expected #rv-drawer');
  assert.equal(drawer.hidden, false);

  // Secondary external link to 3PMock
  const extLink = drawer.querySelector('.rv-ext-link');
  assert.ok(extLink);
  assert.equal(extLink.href, 'https://mock.tpwork.site/crystallization');

  // Fetched /crystallization/hub?limit=25
  assert.equal(calls[0].route, '/crystallization/hub?limit=25');

  // XSS strictly escaped
  const titleHtml = drawer.querySelector('.rv-item-title').innerHTML;
  assert.doesNotMatch(titleHtml, /<script>/);
  assert.match(titleHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  // Edit note & status, then click บันทึกโน้ต
  const textarea = drawer.querySelector('.rv-note-input');
  const select = drawer.querySelector('.rv-status-select');
  assert.ok(select.querySelectorAll('option').some(o => o.value === 'archived' && o.textContent === 'เก็บถาวร'), 'Expected archived option in status select');
  const saveBtn = drawer.querySelector('.rv-save-btn');
  textarea.value = 'ระวังรากติดลบเมื่อถอดรูท';
  select.value = 'crystallized';
  await saveBtn.dispatch('click');

  const patchCall = calls.find(c => c.route === '/crystallization/77');
  assert.ok(patchCall, 'Expected PATCH /crystallization/77');
  assert.equal(patchCall.opts.method, 'PATCH');
  assert.deepEqual(JSON.parse(patchCall.opts.body), {
    crystallized_note: 'ระวังรากติดลบเมื่อถอดรูท',
    status: 'crystallized'
  });
  assert.equal(store.refreshCount, 1, 'Expected refreshSummary() after PATCH');
  assert.equal(drawer.querySelector('[data-status="inbox"]').textContent, 'รอคัดกรอง (0)');
  assert.equal(drawer.querySelector('[data-status="crystallized"]').textContent, 'ตกผลึกแล้ว (1)');
});

// ============================================================================
// Task 3.2: Strict Auto-Lab Scoping, Practice Workbench & Split-Pane Focus Runner
// ============================================================================

test('Practice Workbench wiring, 4 smart presets, has_lab payload, collapsible details, and EN 816K separation', async () => {
  const dom = createFakeDom();
  const generatedPayloads = [];
  const launchedSets = [];

  const window = {
    document: dom.document,
    location: { search: '', pathname: '/', assign() {} },
    history: { pushState() {}, replaceState() {} },
    dispatchEvent() {},
    addEventListener() {},
    CustomEvent: class CustomEvent { constructor(type, opts) { this.type = type; this.detail = opts?.detail; } },
    Option: class Option { constructor(label, value) { this.text = label; this.value = value; } },
    StemIcons: { svg: (name, size) => `<svg data-icon="${name}" width="${size}"></svg>` },
    StemMath: {
      escape: v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
    },
    StemFocusRunner: {
      launchSet(cfg) { launchedSets.push(cfg); }
    }
  };
  window.window = window;
  vm.runInNewContext(read('public/js/practice-workbench.js'), {
    window,
    document: dom.document,
    globalThis: window,
    Option: window.Option,
    AbortController,
    URLSearchParams,
    console
  });

  const store = makeFakeStore(sampleSummary({
    labs: { stem_ready_total: 24, questions_with_lab: 12 }
  }));
  const container = dom.document.createElement('section');
  dom.body.append(container);

  const api = async (route, opts) => {
    if (route.startsWith('/sets/recommended')) {
      return {
        collection_packs: [
          { collection_id: 101, title: 'PAT1_RAW', display_title: 'สอวน. คณิต ค่าย 1', total: 30, solved: 6 }
        ]
      };
    }
    if (route === '/sets/generate') {
      const body = JSON.parse(opts.body);
      generatedPayloads.push(body);
      return { set: { title: body.title, runner_mode: body.runner_mode }, questions: [{ id: 1, content: 'Q1' }] };
    }
    return {};
  };

  const handle = window.StemPracticeWorkbench.mount(container, store, {
    api,
    requestOptions: (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    taxonomy: { subjects: [{ id: 'math', name_th: 'คณิตศาสตร์', chapters: [{ id: 'math.calculus', name_th: 'แคลคูลัส' }] }] }
  });
  await new Promise(r => setImmediate(r));

  const text = container.allText;
  for (const label of ['ซ่อมจุดอ่อน', 'ชุดข้อสอบ 3PMock', 'โจทย์พร้อม Lab', 'สอวน.']) {
    assert.ok(text.includes(label), `Missing smart preset: ${label}`);
  }

  // Advanced filters wrapped in <details class="pw-advanced">
  const adv = container.querySelector('.pw-advanced');
  assert.ok(adv && adv.tagName === 'DETAILS', 'Advanced filters must use <details class="pw-advanced">');
  assert.match(adv.allText, /ตัวกรองขั้นสูง/);

  // EN 816K archive separated as secondary tab
  const archiveBtn = container.querySelector('[data-subview="archive"]');
  assert.ok(archiveBtn && archiveBtn.classList.contains('is-archive'));
  assert.ok(container.querySelector('.pw-tab-sep'), 'Expected visual separator before EN 816K archive tab');

  // Curated set card uses display_title
  assert.match(text, /สอวน\. คณิต ค่าย 1/);
  assert.doesNotMatch(text, /PAT1_RAW/);

  // Click Lab preset -> sends has_lab: '1'
  const labCard = container.querySelector('[data-preset="has_lab"]');
  assert.ok(labCard);
  await labCard.querySelector('button').dispatch('click');
  assert.equal(generatedPayloads[0].has_lab, '1');
  assert.equal(generatedPayloads[0].source_pool, 'curated');
  assert.equal(generatedPayloads[0].runner_mode, 'practice');

  // Click Error Drill preset -> clears stale filters
  const drillCard = container.querySelector('[data-preset="error_drill"]');
  await drillCard.querySelector('button').dispatch('click');
  assert.equal(generatedPayloads[1].error_drill, true);
  assert.equal(generatedPayloads[1].chapter_id, '');
  assert.equal(generatedPayloads[1].collection_id, '');

  // Click Olympiad preset -> sends diff_min: 6.5
  const olyCard = container.querySelector('[data-preset="olympiad"]');
  assert.ok(olyCard);
  await olyCard.querySelector('button').dispatch('click');
  assert.equal(generatedPayloads[2].diff_min, 6.5);
  assert.equal(generatedPayloads[2].source_pool, 'curated');
  assert.equal(generatedPayloads[2].runner_mode, 'practice');

  // openTimedExamSession sends runner_mode: 'exam'
  const examOut = await window.StemPracticeWorkbench.openTimedExamSession({
    title: 'สอบจับเวลา PAT1',
    collection_id: 101,
    count: 15
  });
  assert.equal(examOut.ok, true);
  assert.equal(generatedPayloads[3].runner_mode, 'exam');
  assert.equal(generatedPayloads[3].collection_id, 101);
  assert.equal(launchedSets.at(-1).set.runner_mode, 'exam');

  // Explicit helper exports
  assert.equal(typeof window.StemPracticeWorkbench.openPracticeSession, 'function');
  assert.equal(typeof window.StemPracticeWorkbench.openTimedExamSession, 'function');
  assert.equal(typeof window.StemPracticeWorkbench.openSingleLabQuestion, 'function');

  // Verify no double-escape around message(err) in el(...)
  assert.doesNotMatch(read('public/js/practice-workbench.js'), /esc\(message\(err\)\)/);

  // Verify collection_id deep-link preservation in app.js
  assert.match(read('public/app.js'), /!\(state\.collectionId && state\.questionSubView === 'sets'\)/);

  const pwSection = read('public/app.css');
  // Verify responsive dock grid-template-rows in app.css
  assert.match(pwSection, /\.fr-body\.has-dock:not\(\.is-split\)\s*\{[\s\S]*grid-template-rows:/);
  assert.match(pwSection, /\.fr-body\.is-split\.has-dock\s*\{[\s\S]*grid-template-rows:/);

  // Verify unmount() unsubscribes from store and aborts fetch signal
  let capturedSignal = null;
  const abortContainer = dom.document.createElement('section');
  dom.body.append(abortContainer);
  const store2 = makeFakeStore(sampleSummary());
  const abortHandle = window.StemPracticeWorkbench.mount(abortContainer, store2, {
    api: async (_route, opts) => {
      capturedSignal = opts?.signal;
      return new Promise(() => {});
    },
    requestOptions: (m, b) => ({ method: m, body: JSON.stringify(b) })
  });
  assert.equal(store2.listenerCount(), 1);
  assert.ok(capturedSignal && capturedSignal.aborted === false);
  abortHandle.unmount();
  assert.equal(store2.listenerCount(), 0);
  assert.equal(capturedSignal.aborted, true);

  handle.unmount();
});


test('P6-3 auto lab does not choose foreign subjects or unrelated chapter starters', () => {
  const host = {};
  host.globalThis = host;
  for (const rel of ['public/js/math-eval.js', 'public/js/starter-labs.js', 'public/js/auto-lab.js']) {
    vm.runInNewContext(read(rel), host);
  }
  const infer = host.StemAutoLab.inferForQuestion;
  assert.equal(infer({ stem_subject_id: 'english', content: 'circle voltage y=x^2' }), null);
  assert.equal(infer({ stem_subject_id: 'physics', stem_chapter_id: 'physics.thermodynamics', content: 'voltage' }), null);
  assert.equal(infer({ stem_subject_id: 'biology', stem_chapter_id: 'math.geometry' }), null);
});

test('P6-3 dock uses the Phase 6.1 Orchestrator, scoped question and retains active runner', () => {
  const runner = read('public/js/focus-runner.js');
  const chat = read('public/js/chat-studio.js');
  const copilot = read('public/js/copilot.js');
  assert.match(runner, /StemCopilot\?\.mountDocked/);
  assert.match(runner, /setDockState\(true, q, promptText\)/);
  assert.match(runner, /dockPane\.contains\(e\.target\)/);
  assert.match(copilot, /StemChatStudio\.mountCompact\(container/);
  assert.doesNotMatch(copilot, /StemChatStudio\.render\(/);
  assert.match(chat, /question_id: questionId/);
  assert.match(chat, /api\(generateExam \? '\/chat\/message' : '\/chat', requestOptions/);
  assert.doesNotMatch(chat, /\.innerHTML\s*=/);
  assert.match(chat, /4-Key \(\$\{meta\.readyKeys/);
});
