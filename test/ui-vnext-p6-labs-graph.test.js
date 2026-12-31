const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createFakeDom({ theme = 'dark', clientWidth = 520 } = {}) {
  const listeners = new Map();

  function addListener(target, type, fn, opts) {
    if (!target._listeners) target._listeners = new Map();
    if (!target._listeners.has(type)) target._listeners.set(type, new Set());
    const entry = { fn, once: Boolean(opts?.once) };
    target._listeners.get(type).add(entry);
    if (opts?.signal) {
      if (opts.signal.aborted) {
        target._listeners.get(type).delete(entry);
      } else {
        opts.signal.addEventListener('abort', () => {
          target._listeners.get(type)?.delete(entry);
        }, { once: true });
      }
    }
  }

  function dispatch(target, event) {
    event.target = event.target || target;
    event.currentTarget = target;
    event.preventDefault = event.preventDefault || (() => { event.defaultPrevented = true; });
    event.stopPropagation = event.stopPropagation || (() => {});
    const set = target._listeners?.get(event.type);
    if (!set) return;
    for (const entry of [...set]) {
      if (entry.once) set.delete(entry);
      entry.fn(event);
    }
  }

  function makeClassList(el) {
    const set = new Set();
    return {
      add: (...cls) => { cls.filter(Boolean).forEach(c => set.add(c)); el._className = [...set].join(' '); },
      remove: (...cls) => { cls.forEach(c => set.delete(c)); el._className = [...set].join(' '); },
      contains: c => set.has(c),
      toggle: (c, force) => {
        const next = force !== undefined ? Boolean(force) : !set.has(c);
        if (next) set.add(c); else set.delete(c);
        el._className = [...set].join(' ');
        return next;
      },
      _syncFromString(str) {
        set.clear();
        String(str || '').split(/\s+/).filter(Boolean).forEach(c => set.add(c));
      }
    };
  }

  function makeEl(tag) {
    const el = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      children: [],
      parentNode: null,
      attrs: Object.create(null),
      dataset: Object.create(null),
      style: {},
      hidden: false,
      disabled: false,
      value: '',
      textContent: '',
      _innerHTML: '',
      _className: '',
      open: false,
      focused: false,
      tabIndex: 0,
      clientWidth,
      clientHeight: 340,
      isConnected: true
    };
    el.classList = makeClassList(el);
    Object.defineProperty(el, 'className', {
      get: () => el._className,
      set: v => { el._className = String(v || ''); el.classList._syncFromString(el._className); }
    });
    Object.defineProperty(el, 'innerHTML', {
      get: () => el._innerHTML,
      set: v => { el._innerHTML = String(v || ''); }
    });
    el.setAttribute = (k, v) => {
      el.attrs[k] = String(v);
      if (k === 'class') el.className = v;
      if (k === 'id') el.id = String(v);
    };
    el.getAttribute = k => el.attrs[k] ?? null;
    el.append = (...nodes) => {
      for (const n of nodes) {
        if (n == null) continue;
        if (typeof n === 'string') {
          el.textContent += n;
        } else {
          n.parentNode = el;
          n.isConnected = el.isConnected;
          el.children.push(n);
        }
      }
    };
    el.replaceChildren = (...nodes) => {
      for (const old of el.children) { old.parentNode = null; }
      el.children = [];
      el.textContent = '';
      el._innerHTML = '';
      el.append(...nodes);
    };
    el.remove = () => {
      el.isConnected = false;
      if (el.parentNode) {
        el.parentNode.children = el.parentNode.children.filter(c => c !== el);
        el.parentNode = null;
      }
    };
    el.addEventListener = (type, fn, opts) => addListener(el, type, fn, opts);
    el.dispatchEvent = event => dispatch(el, event);
    el.focus = () => { el.focused = true; document.activeElement = el; };
    el.showModal = () => { el.open = true; el.setAttribute('open', ''); };
    el.close = () => {
      if (!el.open) return;
      el.open = false;
      delete el.attrs.open;
      dispatch(el, { type: 'close' });
    };
    el.querySelectorAll = selector => {
      const out = [];
      const walk = node => {
        for (const ch of node.children || []) {
          if (matches(ch, selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return out;
    };
    el.querySelector = selector => el.querySelectorAll(selector)[0] || null;
    return el;
  }

  function matches(el, selector) {
    if (!selector) return false;
    if (selector.startsWith('.')) {
      return el.classList?.contains(selector.slice(1));
    }
    if (selector.startsWith('#')) {
      return el.id === selector.slice(1);
    }
    if (selector.startsWith('[')) {
      const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);
      if (!m) return false;
      const attrName = m[1];
      let val = el.attrs?.[attrName];
      if (val === undefined && attrName.startsWith('data-') && el.dataset) {
        const camel = attrName.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        val = el.dataset[camel];
      }
      return m[2] === undefined ? val !== undefined : String(val) === m[2];
    }
    return el.tagName === selector.toUpperCase();
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const docEl = makeEl('html');
  docEl.dataset.theme = theme;

  const document = {
    documentElement: docEl,
    head,
    body,
    activeElement: body,
    createElement: makeEl,
    createElementNS: (_ns, tag) => makeEl(tag),
    addEventListener: (type, fn, opts) => addListener(document, type, fn, opts),
    createTextNode: text => ({ nodeType: 3, textContent: String(text), parentNode: null }),
    getElementById: id => body.querySelector('#' + id),
    querySelector: sel => head.querySelector(sel) || body.querySelector(sel),
    querySelectorAll: sel => body.querySelectorAll(sel)
  };

  const win = {
    document,
    _listeners: listeners,
    crypto: require('node:crypto').webcrypto,
    requestAnimationFrame: fn => fn(),
    addEventListener: (type, fn, opts) => addListener(win, type, fn, opts),
    dispatchEvent: event => dispatch(win, event),
    removeEventListener(type, fn) { for (const entry of win._listeners.get(type) || []) if (entry.fn === fn) win._listeners.get(type).delete(entry); },
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    Event: class Event {
      constructor(type) { this.type = type; }
    },
    StemIcons: { svg: name => `<svg data-icon="${name}"></svg>` },
    StemMath: { escape: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') },
    AbortController,
    URL,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    ResizeObserver: class {
      constructor(cb) { this.cb = cb; win._lastResizeObserver = this; }
      observe() {}
      disconnect() { this.disconnected = true; }
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    }
  };
  win.window = win;
  win.globalThis = win;

  return { win, document, body, docEl, makeEl };
}

function createGraphTestEnv({ theme = 'dark', reducedMotion = false } = {}) {
  const env = createFakeDom({ theme, clientWidth: 800 });
  const { win } = env;

  let nextRafId = 1;
  const rafQueue = new Map();
  const cancelledRafIds = [];
  let rafScheduledCount = 0;

  win.requestAnimationFrame = fn => {
    rafScheduledCount++;
    const id = nextRafId++;
    rafQueue.set(id, fn);
    return id;
  };
  win.cancelAnimationFrame = id => {
    cancelledRafIds.push(id);
    rafQueue.delete(id);
  };
  win.matchMedia = q => ({ matches: reducedMotion && String(q).includes('prefers-reduced-motion') });
  win.devicePixelRatio = 1;

  const drawnTexts = [];
  const makeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    arc() {},
    ellipse() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    fill() {},
    stroke() {},
    save() {},
    restore() {},
    setLineDash() {},
    measureText: txt => ({ width: String(txt || '').length * 6.5 }),
    fillText(txt, x, y) { drawnTexts.push({ txt: String(txt), x, y }); }
  });

  const origCreateElement = env.document.createElement;
  env.document.createElement = tag => {
    const el = origCreateElement(tag);
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 500, right: 800, bottom: el.className.includes('hud') ? 60 : 500 });
    if (String(tag).toLowerCase() === 'canvas') {
      const ctx = makeCtx();
      el.getContext = () => ctx;
    }
    return el;
  };

  function flushRaf(maxFrames = 10) {
    let executed = 0;
    while (rafQueue.size > 0 && executed < maxFrames) {
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, fn] of entries) {
        executed++;
        fn(Date.now());
      }
    }
    return executed;
  }

  return {
    ...env,
    drawnTexts,
    rafQueue,
    cancelledRafIds,
    getRafScheduledCount: () => rafScheduledCount,
    resetRafCount: () => { rafScheduledCount = 0; },
    flushRaf
  };
}

function load(win, ...names) {
  for (const file of names) vm.runInNewContext(read(file), win);
}
function loadCatalog(win) {
  load(win, 'public/js/templates-3d.js', 'public/js/starter-labs.js', 'public/js/flagship-tools.js', 'public/js/lab-studio.js');
  return { starterLabs: win.StemStarterLabs.LABS, flagshipTools: win.StemFlagshipTools.TOOLS };
}
const starterIds = [
  'builtin-3d-geometry-slicer','builtin-3d-physics-projectile','showcase-vectors','showcase-molecules',
  'starter-calculus-3d','starter-calculus-2d','starter-geometry-circle','starter-algebra-waves',
  'starter-combinatorics-tree','starter-physics-waves','starter-physics-optics','starter-physics-projectile',
  'starter-physics-shm','starter-physics-circuit','starter-physics-thermo','starter-chem-titration',
  'starter-chem-structure','starter-bio-cell','starter-bio-genetics','starter-bio-physiology','starter-bio-ecology'
];
const flagshipIds = [
  'tool-periodic-table-3d','tool-pathway-bio-respiration','tool-pathway-civics-checks',
  'tool-econ-market-lab','tool-geo-earth-3d','tool-astro-sky-3d','tool-english-audio-lab'
];
test('P6-4 canonical 21 starters + 7 flagship tools, server visibility and distinct resource/diagram namespace', () => {
  const { win } = createFakeDom();
  const local = loadCatalog(win);
  assert.deepEqual(Array.from(local.starterLabs, x => x.id), starterIds);
  assert.deepEqual(Array.from(local.flagshipTools, x => x.id), flagshipIds);
  const manifest = [...local.starterLabs.map(x => ({id:x.id, source:'starter'})), ...local.flagshipTools.map(x => ({id:x.id, source:'flagship'}))];
  const studio = win.StemLabStudio;
  assert.equal(studio.mergeCatalog({...local, dbItems:manifest}).length, 23);
  assert.equal(studio.mergeCatalog({...local, dbItems:manifest, scope:'all'}).length, 28);
  const resource = {id:'1', source:'resource', renderer:'2d_problem_lab', subject_id:'math', display_title:'โจทย์ -> กราฟ #tag', solution_locked:true};
  const diagram = {id:1, source:'diagram', renderer:'jsxgraph', subject_id:'math', spec:{points:[]}, title:'Geometry'};
  const items = studio.mergeCatalog({...local, dbItems:[...manifest.slice(1), resource, resource, diagram, {...diagram,id:2,visibility:'solution_only'}], scope:'all'});
  assert.equal(items.length,29);
  assert.ok(!items.some(item=>item.id===starterIds[0]));
  assert.equal(items.find(item=>item.source==='resource').title,'โจทย์ กราฟ');
  assert.equal(items.find(item=>item.source==='resource').raw.solution_locked,true);
});
test('P6-4 catalog mounts server resources, scoped Dual-Mode Play, Delete and fullscreen Copilot cleanup', async () => {
  const { win, body, makeEl } = createFakeDom();
  const { starterLabs, flagshipTools } = loadCatalog(win);
  const rows = [...starterLabs.map(x=>({id:x.id,source:'starter'})), ...flagshipTools.map(x=>({id:x.id,source:'flagship'})),
    {id:'res1',source:'resource',renderer:'2d_problem_lab',resource_kind:'2d_problem_lab',subject_id:'math',chapter_id:'math.geometry',title:'โจทย์ -> A #tag',can_manage:true,solution_locked:true,has_solution_lab:true,solution_spec:{}}];
  const calls=[]; let mounted; let disposed=0; let copilotDisposed=0;
  win.StemDualLabViewer={mount(host,item){mounted=item;host.append(makeEl('div'));return {dispose(){disposed++;}};}};
  win.StemCopilot={mountDocked(){return {unmount(){copilotDisposed++;}};}};
  win.StemResourceStudio={releaseActiveStage(){},launchBuiltinStarter(){}};
  win.StemAdminSheet={open(){}};
  const target=makeEl('section'); body.append(target);
  const studio=win.StemLabStudio.mount(target,{api:async(route,opts)=>{calls.push([route,opts]);return {items:rows};},isAdmin:true});
  await new Promise(setImmediate);
  assert.equal(calls[0][0],'/labs/catalog?scope=stem');
  assert.equal(target.querySelectorAll('.ls-card').length,24);
  studio.setScope('all'); await new Promise(setImmediate);
  assert.equal(target.querySelectorAll('.ls-card').length,29);
  const card=target.querySelector('[data-lab-id="res1"]');
  const btns=card.querySelectorAll('button');
  assert.deepEqual(btns.map(x=>x.textContent),['เปิดเล่น Lab','ลบ Lab']);
  btns[0].dispatchEvent({type:'click'});
  assert.equal(mounted.solution_unlocked,false);
  body.querySelector('.ls-copilot-btn').dispatchEvent({type:'click'});
  studio.unmount();
  assert.equal(disposed,1); assert.equal(copilotDisposed,1);
  assert.equal(body.querySelector('.ls-stage-dialog'),null);
});
test('P6-4 JSXGraph contrast >= 4.5:1 in both themes and sandbox scales below 480px',()=>{
  const {win}=createFakeDom(); load(win,'public/diagrams.js');
  const luminance=hex=>{const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
  for(const theme of ['dark','cream']){
    const p=win.StemDiagrams.getJsxThemePalette(theme);
    const vals=[luminance(p.bg),luminance(p.axis)].sort((a,b)=>a-b);
    assert.ok((vals[1]+.05)/(vals[0]+.05)>=4.5);
    if(theme==='dark')assert.equal(p.bg,'#151923');
  }
  assert.match(read('public/diagrams.js'),/freeBoard\(board\)/);
  assert.match(read('public/js/sandbox-runner.js'),/Math\.min\(1, available \/ layoutWidth\)/);
});
test('P6-4 sanitized graph preserves BKT/notes/references and label placement is non-overlapping',()=>{
  const {win}=createFakeDom(); load(win,'public/js/galaxy.js'); const g=win.StemGalaxy;
  const data=g.sanitizeGraphData({subjects:[{id:'math',name_th:'Math',chapters:[{id:'math.a',name_th:'Algebra -> #tag',total_labs:7},{id:'math.a',name_th:'Algebra'},{id:'math.b',name_th:'Algebra'}]},{id:'english',name_th:'English'}],bkt_by_chapter:{'math.a':{p_know:.8}},obsidian_notes:[{title:'Note.md',deep_link:'obsidian://open'}],reference_links:[{title:'Link',url:'https://example.com'}]});
  assert.equal(data.subjects.length,1);assert.equal(data.subjects[0].chapters.length,1);
  assert.equal(data.subjects[0].chapters[0].name_th,'Algebra');assert.equal(data.subjects[0].chapters[0].ready_labs,7);
  assert.equal(data.bkt_by_chapter['math.a'].p_know,.8);assert.equal(data.obsidian_notes[0].title,'Note');assert.equal(data.reference_links.length,1);
  const labels=g.placeLabelsCollisionFree(Array.from({length:40},(_,i)=>({id:i,anchorX:170,anchorY:120,w:90,h:20,priority:40-i,required:true})),{width:500,height:400,minTop:40});
  assert.ok(labels.length>=10);
  for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
    const a=labels[i],b=labels[j]; assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
  }
});
test('P6-4 graph fetch is local-first, stops idle RAF and releases lifecycle on destroy',async()=>{
  const env=createGraphTestEnv({reducedMotion:false});const {win,body,makeEl}=env;load(win,'public/js/galaxy.js');
  const target=makeEl('section');body.append(target);const calls=[];
  const current={subjects:[{id:'math',name_th:'Math',questions:10,chapters:[{id:'math.a',name_th:'Algebra',questions:10}]}]};
  const graph=win.StemGalaxy.mount(target,{api:async route=>{calls.push(route);return current;},taxonomy:current,activeTarget:{chapter_id:'math.a'},defaultMode:'neural',onStartPractice(){}});
  await new Promise(setImmediate);
  assert.equal(calls[0],'/hub/graph?local=1&scope=stem&source_pool=curated');
  env.flushRaf(100);assert.equal(env.rafQueue.size,0);assert.ok(env.getRafScheduledCount()<=40);
  graph.destroy();assert.equal(env.rafQueue.size,0);
});
test('P6-4 chapter labs route keeps workspace selection, admin restore, no legacy overwrite',()=>{
  assert.match(read('public/js/study-home.js'),/!params\.has\('workspace'\)/);
  assert.match(read('public/app.js'),/activeLabStudio = window\.StemLabStudio\.mount/);
  assert.match(read('public/js/admin-sheet.js'),/\/labs\/restore-prebuild/);
  assert.match(read('public/js/galaxy.js'),/count: 5, title:/);
  assert.match(read('public/js/galaxy.js'),/เปิด Lab บทนี้/);
  assert.match(read('public/js/galaxy.js'),/ดูโน้ต Obsidian/);
});
