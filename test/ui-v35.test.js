const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createDomStubs() {
  const mkClassList = () => {
    const set = new Set();
    return {
      toggle: (cls, force) => {
        if (force === undefined) set.has(cls) ? set.delete(cls) : set.add(cls);
        else if (force) set.add(cls);
        else set.delete(cls);
      },
      contains: cls => set.has(cls),
      add: cls => set.add(cls),
      remove: cls => set.delete(cls)
    };
  };
  const makeNode = (tagName = 'div') => {
    const node = {
      tagName: tagName.toUpperCase(),
      className: '',
      textContent: '',
      children: [],
      attrs: {},
      classList: mkClassList(),
      parentNode: null,
      listeners: new Map(),
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      append(...items) {
        for (const it of items) {
          if (!it) continue;
          if (it.fragment && Array.isArray(it.children)) {
            for (const c of it.children) {
              c.parentNode = this;
              this.children.push(c);
            }
          } else {
            if (typeof it === 'object') it.parentNode = this;
            this.children.push(it);
          }
        }
      },
      insertBefore(newNode, refNode) {
        const list = newNode?.fragment ? newNode.children : [newNode];
        const idx = this.children.indexOf(refNode);
        for (const c of list) c.parentNode = this;
        if (idx >= 0) this.children.splice(idx, 0, ...list);
        else this.children.push(...list);
      },
      replaceChildren(...items) {
        this.children = [];
        this.append(...items);
      },
      remove() {
        if (!this.parentNode) return;
        this.parentNode.children = this.parentNode.children.filter(c => c !== this);
        this.parentNode = null;
      },
      querySelector(sel) {
        if (sel === 'button') return this.children.find(c => c.tagName === 'BUTTON') || null;
        return null;
      },
      trigger(type) {
        for (const fn of (this.listeners.get(type) || [])) fn({ target: this, currentTarget: this });
      }
    };
    return node;
  };
  const topBar = makeNode('div');
  const document = {
    createElement: tag => makeNode(tag),
    createDocumentFragment: () => ({ fragment: true, children: [], append(...items) { this.children.push(...items); } }),
    getElementById: id => (id === 'top-loader-bar' ? topBar : null),
    head: makeNode('head')
  };
  return { document, topBar, makeNode };
}

test('v3.5.0 StemLoader provides top progress bar, spin-wheel, shimmer skeletons, error Retry card, Distance-View observer, and progressive chunks', () => {
  const { document, topBar, makeNode } = createDomStubs();
  let lastObserverCb = null;
  class MockIO {
    constructor(cb) { lastObserverCb = cb; this.observed = []; }
    observe(target) { this.observed.push(target); }
    disconnect() { this.disconnected = true; }
  }
  const win = {
    window: null,
    document,
    IntersectionObserver: MockIO
  };
  win.window = win;
  vm.runInNewContext(read('public/js/loader.js'), win);

  const L = win.StemLoader;
  assert.ok(L, 'StemLoader must attach to window');

  // Top progress bar ref-counting
  L.startTop();
  L.startTop();
  assert.equal(topBar.classList.contains('is-loading'), true);
  L.stopTop();
  assert.equal(topBar.classList.contains('is-loading'), true);
  L.stopTop();
  assert.equal(topBar.classList.contains('is-loading'), false);

  // Spin-wheel & skeletons
  const sp = L.spinner('กำลังโหลดทดสอบ');
  assert.equal(sp.children[0].className, 'stem-spinner');
  assert.equal(sp.children[1].textContent, 'กำลังโหลดทดสอบ');
  assert.equal(L.skeletonSidebar(2).children.length, 2);
  assert.ok(L.skeletonCards(3, { hero: true }).children.length >= 3);
  assert.ok(L.skeletonList(2).children.length >= 3);
  assert.equal(L.skeletonLab('Lab').className, 'stem-skeleton stem-sk-lab');

  // Error card retry
  let retried = 0;
  const errCard = L.errorCard('HTTP 502', () => { retried++; });
  const retryBtn = errCard.children.find(c => c.className === 'tools')?.children[0];
  assert.ok(retryBtn);
  retryBtn.trigger('click');
  assert.equal(retried, 1);

  // Distance-View IntersectionObserver fires onEnter once and toggles visibility updates
  const target = makeNode('div');
  let enters = 0;
  const visLog = [];
  L.observeViewport(target, {
    rootMargin: '240px 0px',
    once: false,
    onEnter: () => { enters++; },
    onVisibilityChange: vis => visLog.push(vis)
  });
  lastObserverCb([{ target, isIntersecting: true, intersectionRatio: 0.5 }]);
  lastObserverCb([{ target, isIntersecting: false, intersectionRatio: 0 }]);
  lastObserverCb([{ target, isIntersecting: true, intersectionRatio: 1 }]);
  assert.equal(enters, 1);
  assert.deepEqual(visLog, [true, false, true]);

  // Progressive chunked list
  const host = makeNode('div');
  const items = Array.from({ length: 7 }, (_, i) => `item-${i}`);
  L.mountChunkedList(host, items, v => makeNode('div', v), { initial: 3, step: 3, autoLoad: false });
  assert.equal(host.children.length, 4); // 3 items + 1 footer
  const moreBtn = host.children[3].children[0];
  moreBtn.trigger('click');
  assert.equal(host.children.length, 7); // 6 items + 1 footer
  moreBtn.trigger('click');
  assert.equal(host.children.length, 7); // 7 items + footer removed
});

test('v3.5.0 UI wires Distance-View pause hooks, boot skeletons, SWR cache, AbortController & resilient Prompt Bridge', () => {
  const html = read('public/index.html');
  assert.match(html, /id="top-loader-bar"/);
  assert.match(html, /class="stem-skeleton stem-sk-sidebar"/);
  assert.match(html, /<span class="stem-spinner"/);

  const css = read('public/app.css');
  assert.match(css, /@keyframes stem-spin/);
  assert.match(css, /@keyframes stem-shimmer/);
  assert.match(css, /@keyframes stem-bar-slide/);
  assert.match(css, /\.top-loader-bar\.is-loading/);

  const diagrams = read('public/diagrams.js');
  assert.match(diagrams, /observeViewport/);
  assert.match(diagrams, /setPaused/);

  for (const mod of ['public/js/labs-3d.js', 'public/js/labs-2d.js', 'public/js/galaxy.js']) {
    assert.match(read(mod), /setPaused/, `${mod} must expose setPaused for offscreen loop suspension`);
  }

  const appJs = read('public/app.js');
  assert.match(appJs, /3pstem:taxonomy:v35/);
  assert.match(appJs, /inflightGets/);
  assert.match(appJs, /activeViewAbort/);
  assert.match(appJs, /viewport:\s*true/);

  const hubJs = read('public/hub.js');
  assert.match(hubJs, /promptAbort/);
  assert.match(hubJs, /netlinkNotesDownUntil/);
  assert.match(hubJs, /ลองสร้างใหม่/);

  const lpJs = read('public/js/learning-path.js');
  assert.match(lpJs, /mountChunkedList/);

  const deploy = read('DEPLOY.md');
  assert.match(deploy, /## 8\. v3\.5\.0/);
});
