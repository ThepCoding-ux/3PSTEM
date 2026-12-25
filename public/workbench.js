const toolbox = {
  text_layer_first: 'อ่าน text layer ก่อน',
  vision_ocr: 'อ่านภาพด้วย Vision',
  auto_crop_figures: 'ทำเครื่องหมายรูปต้นฉบับ',
  code_diagram_gen: 'สร้างสเปกแผนภาพ',
  dual_method_synthesis: 'แสดงคำสั่งขอวิธีลัด',
  latex_validator: 'ตรวจตัวคั่น LaTeX'
};

const DRAWN_SET = new Set([
  'freehand', 'canvas_draw', 'circuit_sim', 'geometry_board',
  'coordinate_plot', 'fbd_physics', 'chem_sketch', 'pathway_annotate'
]);

const price = value => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const node = (tag, label = '', cls = '') => {
  const el = document.createElement(tag);
  el.textContent = label;
  el.className = cls;
  return el;
};
const iconSvg = (name, size = 15) => (window.StemIcons ? window.StemIcons.svg(name, size) : '');

let engineInfo;

// =========================================================================
// Theme (Dark Scientific Lab, OneClick White/Cobalt, and Warm Cream Paper)
// =========================================================================
const THEMES = ['dark', 'cream'];
const THEME_META = {
  dark: { nextLabel: 'โหมดสว่าง', icon: 'sun' },
  cream: { nextLabel: 'โหมดมืด', icon: 'moon' }
};

function setTheme(theme) {
  const next = THEMES.includes(theme) ? theme : 'dark';
  document.documentElement.dataset.theme = next;
  const btn = $('theme');
  if (btn) {
    const meta = THEME_META[next];
    btn.innerHTML = `${iconSvg(meta.icon, 15)}<span>${meta.nextLabel}</span>`;
    btn.setAttribute('aria-pressed', String(next !== 'dark'));
    btn.setAttribute('title', 'สลับธีมสว่างหรือมืด');
  }
  try { localStorage.setItem('3pstem-theme', next); } catch {}
  window.dispatchEvent(new CustomEvent('3pstem:theme-change', { detail: { theme: next } }));
}

try {
  const saved = localStorage.getItem('3pstem-theme');
  setTheme(saved === 'oneclick' ? 'cream' : saved);
} catch {
  setTheme('dark');
}
$('theme').addEventListener('click', () => {
  const cur = document.documentElement.dataset.theme || 'dark';
  const idx = THEMES.indexOf(cur);
  setTheme(THEMES[(idx + 1) % THEMES.length]);
});

// =========================================================================
// Sidebar Collapse / Drawer & Quick Taxonomy Search
// =========================================================================
function setupSidebar() {
  const toggleBtn = $('sidebar-toggle');
  const workspace = $('workspace');
  const searchInput = $('taxonomy-search');
  if (!toggleBtn || !workspace) return;

  const isMobile = () => window.matchMedia('(max-width: 960px)').matches;
  toggleBtn.innerHTML = iconSvg('panelLeft', 18);

  const syncSidebarState = collapsed => {
    if (isMobile()) {
      workspace.classList.remove('is-sidebar-collapsed');
      toggleBtn.setAttribute('aria-expanded', String(workspace.classList.contains('is-drawer-open')));
    } else {
      workspace.classList.remove('is-drawer-open');
      workspace.classList.toggle('is-sidebar-collapsed', collapsed);
      toggleBtn.setAttribute('aria-expanded', String(!collapsed && !workspace.classList.contains('study-shelf-auto')));
    }
  };

  let collapsed = false;
  try { collapsed = localStorage.getItem('3pstem-sidebar') === 'collapsed'; } catch {}
  syncSidebarState(collapsed);

  toggleBtn.addEventListener('click', () => {
    if (workspace.classList.contains('study-shelf-auto')) {
      workspace.classList.remove('study-shelf-auto');
      collapsed = false;
      if (isMobile()) workspace.classList.add('is-drawer-open');
      syncSidebarState(false);
      return;
    }
    if (isMobile()) {
      workspace.classList.toggle('is-drawer-open');
      toggleBtn.setAttribute('aria-expanded', String(workspace.classList.contains('is-drawer-open')));
    } else {
      collapsed = !collapsed;
      try { localStorage.setItem('3pstem-sidebar', collapsed ? 'collapsed' : 'open'); } catch {}
      syncSidebarState(collapsed);
    }
  });

  window.addEventListener('resize', () => syncSidebarState(collapsed));

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    const nav = $('taxonomy');
    if (!nav) return;
    for (const details of nav.querySelectorAll('details')) {
      let groupMatches = false;
      const summaryText = details.querySelector('summary')?.textContent.toLowerCase() || '';
      const subjectMatch = q && summaryText.includes(q);
      for (const btn of details.querySelectorAll('button')) {
        const match = !q || subjectMatch || btn.textContent.toLowerCase().includes(q);
        btn.hidden = !match;
        if (match) groupMatches = true;
      }
      details.hidden = Boolean(q && !groupMatches);
      if (q && groupMatches) details.open = true;
    }
  });
}
setupSidebar();

// =========================================================================
// 4-Key AI Engine Configuration Dialog
// =========================================================================
async function engineBadge() {
  engineInfo = await api('/ai');
  const { used, monthly_cap } = engineInfo.budget;
  $('ai-settings').innerHTML = `${iconSvg('cpu', 15)}<span>AI Engine · ฿${price(used)} / ฿${price(monthly_cap)}</span>`;
  return engineInfo;
}

async function openEngine() {
  $('engine').showModal();
  const body = $('engine-content'), status = $('engine-status');
  body.replaceChildren(window.StemLoader ? window.StemLoader.spinner('กำลังอ่านการตั้งค่า AI Engine…', { compact: true }) : node('p', 'กำลังอ่านการตั้งค่า…'));
  status.textContent = '';
  const data = await engineBadge();
  const { used, monthly_cap, reserved } = data.budget;
  body.replaceChildren(node('p', 'ใช้แล้ว ฿' + price(used) + ' จากงบเดือนนี้ ฿' + price(monthly_cap), 'tabular-num'));
  if (reserved > 0) body.append(node('p', 'กันวงเงินไว้ ฿' + price(reserved) + ' สำหรับคำขอที่ยังไม่มียอดยืนยัน', 'hint tabular-num'));
  if (!data.is_admin) { body.append(node('p', 'การตั้งค่าโมเดลและคีย์สำหรับผู้ดูแล')); return; }

  const { config, health } = await api('/ai?health=1');
  const form = document.createElement('form');
  const globalBudget = document.createElement('input');
  globalBudget.type = 'number'; globalBudget.min = '1'; globalBudget.step = '.01'; globalBudget.value = config.monthly;
  const budgetLabel = node('label', 'เพดานรวมต่อเดือน (บาท)'); budgetLabel.append(globalBudget);
  form.append(budgetLabel);
  const saved = { slots: [], tasks: {} };
  const lists = document.createElement('div');
  const amount = (label, value, target) => {
    const wrap = node('label', label), el = document.createElement('input');
    el.type = 'number'; el.min = '0'; el.step = '.01'; el.value = value;
    wrap.append(el); target.append(wrap); return el;
  };
  config.slots.forEach(item => {
    const section = node('section', '', 'engine-row'), info = health.find(s => s.slot === item.slot);
    section.append(
      node('h3', 'Key ' + item.slot + ' · ' + ['Gatekeeper', 'Vision OCR & Tutor', 'Reasoner & Exam Gen', 'Tooling & Repair'][item.slot - 1]),
      node('p', info?.configured ? (info.surface + ' · ' + (info.model || 'เลือกจาก catalog')) : (info?.error || 'ยังไม่ได้ตั้งคีย์'), 'hint')
    );
    const source = document.createElement('select');
    source.append(new Option('Nexus Vault', 'vault'), new Option('Local override', 'local'));
    source.value = item.source;
    const label = node('label', 'แหล่งคีย์'); label.append(source); section.append(label);
    const row = node('div', '', 'upload-controls');
    const cap = amount('งบ Key (บาท)', item.cap, row);
    const inputRate = amount('บาท / 1M input', item.inputRate, row);
    const outputRate = amount('บาท / 1M output', item.outputRate, row);
    section.append(row);
    const model = document.createElement('input');
    model.placeholder = 'gemini-… หรือเว้นว่างเพื่อใช้โมเดลที่ค้นพบ';
    model.setAttribute('list', 'models-' + item.slot);
    const list = document.createElement('datalist'); list.id = 'models-' + item.slot; lists.append(list);
    const modelLabel = node('label', 'โมเดลสำหรับทดสอบ'); modelLabel.append(model); section.append(modelLabel);
    const tools = node('div', '', 'tools');
    tools.append(
      button('ดึงรายการโมเดล', async () => {
        try {
          const catalog = await api('/ai/models?slot=' + item.slot);
          list.replaceChildren(...catalog.models.map(m => new Option(m.label || m.id, m.id)));
          status.textContent = catalog.models.length ? catalog.models.length + ' โมเดลพร้อมให้เลือก' : 'ใช้รหัสโมเดลจาก Vertex / Nexus แล้วกดทดสอบ';
        } catch (err) { status.textContent = message(err); }
      }),
      button('ทดสอบ Key ' + item.slot, async () => {
        const start = performance.now();
        try {
          const result = await api('/ai/ping', requestOptions('POST', { slot: item.slot, model: model.value.trim() }));
          status.textContent = 'HTTP ' + result.http_status + ' · ' + result.latency_ms + ' ms · ' + result.model;
        } catch (error) {
          status.textContent = 'HTTP ' + (error.httpStatus || '—') + ' · ' + Math.round(performance.now() - start) + ' ms · ' + error.message;
        }
      })
    );
    section.append(tools);
    form.append(section);
    saved.slots.push({ slot: item.slot, source, cap, inputRate, outputRate });
  });

  form.append(lists, node('h3', 'การเลือกโมเดลตามงาน'));
  const allowedByTask = {
    freehand_grader: [3],
    json_repair: [4],
    textbook_synthesis: [1, 2, 3, 4],
    exam_generator: [1, 2, 3, 4]
  };
  for (const [task, route] of Object.entries(config.tasks)) {
    const row = node('div', '', 'upload-controls engine-row');
    row.append(node('strong', task));
    const slot = document.createElement('select');
    const allowed = allowedByTask[task] || [1, 2, 4];
    for (const id of allowed) slot.append(new Option('Key ' + id, id));
    slot.value = route.slot;
    const primary = document.createElement('input');
    primary.placeholder = 'Primary · เลือกอัตโนมัติ'; primary.value = route.primary;
    primary.setAttribute('list', 'models-' + route.slot);
    slot.addEventListener('change', () => primary.setAttribute('list', 'models-' + slot.value));
    const fallback = document.createElement('input');
    fallback.placeholder = 'Fallback · Key 4'; fallback.value = route.fallback; fallback.setAttribute('list', 'models-4');
    for (const [label, control] of [['Key', slot], ['Primary model', primary], ['Fallback model', fallback]]) {
      const wrap = node('label', label); wrap.append(control); row.append(wrap);
    }
    saved.tasks[task] = { slot, primary, fallback };
    form.append(row);
  }
  const save = node('button', 'บันทึกการตั้งค่า', 'primary'); save.type = 'submit'; form.append(save);
  form.addEventListener('submit', async event => {
    event.preventDefault(); save.disabled = true;
    try {
      const slots = saved.slots.map(s => ({ slot: s.slot, source: s.source.value, cap: Number(s.cap.value), inputRate: Number(s.inputRate.value), outputRate: Number(s.outputRate.value) }));
      const tasks = Object.fromEntries(Object.entries(saved.tasks).map(([task, t]) => [task, { slot: Number(t.slot.value), primary: t.primary.value.trim(), fallback: t.fallback.value.trim() }]));
      await api('/ai/config', requestOptions('POST', { monthly: Number(globalBudget.value), slots, tasks }));
      await engineBadge();
      status.textContent = 'บันทึกแล้ว';
    } catch (error) { status.textContent = message(error); }
    finally { save.disabled = false; }
  });
  body.append(form);
}

$('ai-settings').addEventListener('click', () => openEngine().catch(error => { $('engine-status').textContent = message(error); }));
$('engine-close').addEventListener('click', () => $('engine').close());
setTimeout(() => engineBadge().catch(() => {}), 350);

// =========================================================================
// Upload Dialog Helpers
// =========================================================================
let costTimer;
function uploadFlags() { return Object.fromEntries([...$('job-tools').querySelectorAll('input')].map(el => [el.name, el.checked])); }
function guessPages(range, file) {
  if (file && (file.type && file.type !== 'application/pdf' || !/\.pdf$/i.test(file.name))) return 1;
  if (!range) return 60;
  if (!/^\s*\d+(?:\s*-\s*\d+)?(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*\s*$/.test(range)) return 0;
  const pages = new Set();
  for (const interval of range.split(',')) {
    const [a, b = a] = interval.split('-').map(Number);
    if (a < 1 || b < a || b > 60) return 0;
    for (let n = a; n <= b; n++) pages.add(n);
  }
  return pages.size;
}
async function updateCost() {
  const form = $('upload-form'), range = form.elements.pages.value.trim(), file = form.elements.file.files[0];
  const pages = guessPages(range, file);
  if (!pages) { $('cost').textContent = 'ตรวจช่วงหน้า เช่น 1-15,18'; return; }
  const result = await api('/ai/estimate', requestOptions('POST', { pages, preset: form.elements.preset.value, tools: uploadFlags() }));
  $('cost').textContent = 'ประมาณ ' + result.input_tokens.toLocaleString() + ' input / ' + result.output_tokens.toLocaleString() +
    ' output tokens · ฿' + price(result.estimated_thb) + ' · รวมเส้นทางสำรองประมาณ ฿' + price(result.all_attempts_thb);
}
function refreshToolInputs() {
  const form = $('upload-form');
  const values = engineInfo?.presets?.[form.elements.preset.value];
  if (!values) return;
  $('job-tools').replaceChildren(...Object.entries(toolbox).map(([key, label]) => {
    const row = node('label', label), input = document.createElement('input');
    input.type = 'checkbox'; input.name = key; input.checked = values[key];
    row.prepend(input);
    return row;
  }));
}
$('add').addEventListener('click', async () => {
  try { if (!engineInfo) await engineBadge(); refreshToolInputs(); await updateCost(); }
  catch (error) { $('cost').textContent = message(error); }
});
$('upload-form').addEventListener('input', event => {
  if (event.target.name === 'preset') refreshToolInputs();
  clearTimeout(costTimer);
  costTimer = setTimeout(() => updateCost().catch(error => { $('cost').textContent = message(error); }), 250);
});

// =========================================================================
// Overview Fast Grid Matrix (toggleable from Orbital Galaxy)
// =========================================================================
async function loadOverview(generation) {
  const panel = $('workbench-home');
  if (!panel || !state.taxonomy) return;

  const filters = node('div', '', 'tools');
  const source = document.createElement('select');
  const difficulty = document.createElement('select');
  for (const [label, select] of [['แหล่งที่มา', source], ['ระดับความยาก', difficulty]]) {
    const field = node('label', label);
    field.append(select);
    filters.append(field);
  }
  source.append(new Option('ทุกแหล่ง', ''), ...state.taxonomy.sources.map(item => new Option(item.name, item.id)));
  difficulty.append(new Option('ทุกระดับ', ''), ...state.taxonomy.difficulties.map(item => new Option(item.name_th, item.id)));

  const modeBar = node('div', '', 'overview-mode-bar');
  for (const [vid, lbl] of [['path', 'เส้นทางการเรียน'], ['galaxy', 'แผนผังบทเรียน'], ['grid', 'ตารางบทเรียน']]) {
    const btn = button(lbl, () => {
      state.overviewView = vid;
      paintDashboard(state.dashboard);
    }, 'chip-btn');
    btn.setAttribute('aria-pressed', String(state.overviewView === vid));
    modeBar.append(btn);
  }

  const topBar = node('div', '', 'tools');
  topBar.append(node('h2', 'สารบัญบทเรียนแบบเร็ว'), modeBar);

  const grid = node('div', '', 'overview-grid');
  const metrics = new Map();
  for (const subject of state.taxonomy.subjects) {
    if (state.target.subject_id && subject.id !== state.target.subject_id) continue;
    for (const chapter of subject.chapters) {
      const target = { subject_id: subject.id, chapter_id: chapter.id };
      const card = node('article', '', 'chapter-card');
      const heading = node('h3');
      heading.append(button(chapter.name_th, () => choose(target, {}, 'notes'), 'chapter-link'));
      const counts = node('dl', '', 'chapter-metrics');
      const values = {};
      for (const [key, label] of [['notes', 'ตำรา'], ['questions', 'โจทย์'], ['errors', 'ค้างทบทวน']]) {
        const stat = node('div');
        values[key] = node('dd', '—');
        stat.append(node('dt', label), values[key]);
        counts.append(stat);
      }
      const actions = node('div', '', 'tools');
      actions.append(
        button('เปิดตำรา', () => choose(target, {}, 'notes')),
        button('ดูโจทย์', () => choose(target, { source: source.value, difficulty: difficulty.value }, 'questions')),
        button('Lab', () => choose(target, {}, 'lab'))
      );
      card.append(node('span', subject.name_th, 'pill-tag is-subtle'), heading, counts, actions);
      grid.append(card);
      metrics.set(chapter.id, values);
    }
  }
  const feedback = node('p', '', 'hint');
  feedback.setAttribute('role', 'status');
  panel.replaceChildren(topBar, filters, metrics.size ? grid : node('p', 'ยังไม่มีบทเรียนในวิชานี้', 'hint'), feedback);
  if (!metrics.size) return;

  try {
    const { items } = await api('/overview');
    if (generation !== state.generation) return;
    for (const item of items) {
      const values = metrics.get(item.id);
      if (!values) continue;
      for (const key of Object.keys(values)) {
        values[key].textContent = item[key] == null ? '—' : item[key].toLocaleString('th-TH');
      }
    }
  } catch {
    if (generation !== state.generation) return;
    feedback.textContent = 'ยังโหลดจำนวนรายการไม่ได้ คุณยังเปิดบทเรียนได้';
  }
}

// =========================================================================
// Split MathLaTeX Textbook Studio & Diagrams
// =========================================================================
function studio(note, article) {
  $('workbench-home').hidden = true;
  if (note.has_original === false) {
    addDiagrams(article, '/notes/' + note.id + '/diagrams', { note_id: note.id });
    const stage = node('div', '', 'studio-grid studio-imported');
    stage.append(article);
    return stage;
  }
  const stage = node('div', '', 'studio-grid');
  const original = node('aside', '', 'original-pane');
  original.append(node('h3', 'ต้นฉบับ'), node('p', note.filename, 'hint'));
  const img = document.createElement('img'); img.alt = 'หน้าต้นฉบับ'; img.loading = 'lazy';
  const page = document.createElement('input');
  page.type = 'number'; page.min = '1'; page.max = String(note.total_pages || 1);
  page.value = String(note.blocks[0]?.source_page || 1); page.setAttribute('aria-label', 'หน้าต้นฉบับ');
  const show = () => {
    page.value = Math.max(1, Math.min(Number(page.max), Number(page.value) || 1));
    img.src = '/bff/resources/' + note.resource_id + '/original?page=' + page.value;
  };
  const controls = node('div', '', 'tools');
  controls.append(button('ก่อนหน้า', () => { page.value = Number(page.value) - 1; show(); }), page, button('ถัดไป', () => { page.value = Number(page.value) + 1; show(); }));
  page.addEventListener('change', show); show();
  original.append(controls, img);
  for (const entry of article.querySelectorAll('[data-source-page]')) {
    entry.addEventListener('click', () => { page.value = entry.dataset.sourcePage; show(); });
  }
  const visuals = node('div', '', 'tools');
  for (const figure of note.visuals || []) {
    if (figure.box) {
      visuals.append(button(figure.title + ' · ' + figure.source_page, () => {
        page.value = figure.source_page; show();
        const [x1, y1, x2, y2] = figure.box;
        img.style.clipPath = 'inset(' + y1 / 10 + '% ' + (1000 - x2) / 10 + '% ' + (1000 - y2) / 10 + '% ' + x1 / 10 + '%)';
      }));
    }
  }
  if (visuals.children.length) {
    visuals.append(button('ดูเต็มหน้า', () => img.style.removeProperty('clip-path')));
    original.append(visuals);
  }
  stage.append(original, article);
  for (const visual of note.visuals || []) {
    if (visual.renderer === 'jsxgraph' && visual.spec) StemDiagrams.append(article, visual);
  }
  addDiagrams(article, '/notes/' + note.id + '/diagrams', { note_id: note.id });
  return stage;
}

async function addDiagrams(parent, url, target, opts = {}) {
  const region = node('section', '', 'diagram-list');
  parent.append(region);
  try {
    const canManage = Boolean(target.note_id || engineInfo?.is_admin || opts.canManage);
    const data = await api(url);
    data.items.filter(item=>!opts.excludeDiagramId||String(item.id)!==String(opts.excludeDiagramId)).forEach(item => StemDiagrams.append(region, item, {
      canManage,
      onManageScope: target.question_id && typeof openLabScope === 'function' ? (diagram, mode) => {
        openLabScope(diagram, mode, updated => Object.assign(diagram, updated));
      } : null,
      onVisibilityChange: async (diag, vis) => {
        await api('/diagrams/' + diag.id, requestOptions('PATCH', { visibility: vis }));
      },
      onDelete: async diag => {
        await api('/diagrams/' + diag.id, { method: 'DELETE' });
      }
    }));
    if (data.hidden_solution_diagrams > 0) {
      const locked = node('p', '', 'pill-tag is-subtle');
      locked.innerHTML = `${iconSvg('lock', 13)}<span>มีโมเดลเฉลยแบบโต้ตอบ ${data.hidden_solution_diagrams} รายการ (ปลดล็อกอัตโนมัติหลังส่งคำตอบ)</span>`;
      region.append(locked);
    }
    if (canManage) {
      const bar = node('div', '', 'tools');
      bar.append(button('+ เพิ่มแผนภาพ / โมเดล JSON', () => {
        const editor = node('div', '', 'callout');
        const row = node('div', '', 'upload-controls');
        const select = document.createElement('select');
        for (const kind of ['threejs', 'surface_3d', 'graph_2d', 'optics_wave', 'chem_lab', 'pathway_canvas', 'circuit_sim', 'interactive_html', 'svg', 'jsxgraph', 'function_plot', 'mermaid', 'phet', 'geogebra', 'desmos']) {
          select.add(new Option(kind, kind));
        }
        const visSelect = document.createElement('select');
        visSelect.append(new Option('แสดงตลอด (always)', 'always'), new Option('แสดงหลังตรวจ (solution_only)', 'solution_only'), new Option('คำใบ้ (hint)', 'hint'));
        row.append(select, visSelect);
        const spec = document.createElement('textarea');
        spec.placeholder = 'วาง JSON ของแผนภาพ (ตามสเปก renderer) หรือคำอธิบายให้ AI สร้าง';
        editor.append(row, spec, button('บันทึก JSON', async () => {
          await api('/diagrams', requestOptions('POST', { ...target, renderer: select.value, visibility: visSelect.value, spec: JSON.parse(spec.value) }));
          region.remove();
          await addDiagrams(parent, url, target, opts);
        }), button('สร้างด้วย AI (Key 4)', async () => {
          await api('/diagrams', requestOptions('POST', { ...target, renderer: select.value, visibility: visSelect.value, generate: true, description: spec.value }));
          region.remove();
          await addDiagrams(parent, url, target, opts);
        }));
        region.append(editor);
      }));
      if (target.question_id && typeof openImport === 'function') {
        bar.append(button('นำเข้า Lab จากไฟล์ HTML', () => openImport({ kind: 'diagram', question_id: target.question_id })));
      }
      region.append(bar);
    }
  } catch {}
}

async function showTrace(job, wrapper) {
  const data = await api('/resources/' + job.id + '/trace');
  const list = node('ol', '', 'trace-list');
  for (const item of data.items) {
    const prefix = [item.step, item.state, item.slot ? 'Key ' + item.slot : '', item.model, item.latency_ms == null ? '' : item.latency_ms + ' ms'].filter(Boolean).join(' · ');
    const info = (item.input_tokens || item.output_tokens) ? ' · ' + item.input_tokens + '/' + item.output_tokens + ' tokens' : '';
    list.append(node('li', prefix + info + (item.diagnostic ? ' · ' + item.diagnostic : '')));
  }
  wrapper.replaceChildren(list);
}

// =========================================================================
// Practice UI: Multi-Format (mcq, short, true_false, matching, freehand/drawn)
// + Automatic solution_only Diagram Unlocking
// =========================================================================
function addPractice(q, row, questionBody) {
  const bundlePanel=node('section','','bundle-panel');
  let activeBundle=null, labFrame=null, shownLabId=null;
  async function refreshBundle(){
    if(q.has_solution_bundle===false)return false;
    try {
      const bundle=await api('/questions/'+q.id+'/bundle');
      if(!bundle.has_bundle||!row.isConnected)return false;
      activeBundle=bundle;
      if(questionBody&&!questionBody.dataset.bundleLocalized&&bundle.localization?.thai_statement){
        questionBody.dataset.bundleLocalized='true';
        const original=questionBody.innerHTML;
        const content=node('div');
        const controls=node('div');questionBody.replaceChildren(controls,content);
        StemBundle.localization(controls,q,bundle,(statement,choices)=>{
          if(statement===q.content){content.innerHTML=original;return;}
          content.innerHTML='<h3>'+render(q.title)+'</h3>'+
            (q.group_context?'<div>'+render(q.group_context)+'</div>':'')+'<div>'+render(statement)+'</div>'+
            (q.table_markdown&&!String(statement).includes(q.table_markdown)?'<div>'+render(q.table_markdown)+'</div>':'')+
            (q.has_figure?'<figure><img src="/bff/questions/'+Number(q.id)+'/figure" alt="รูปโจทย์"></figure>':'')+
            (choices?.length?'<ol type="A">'+choices.map(choice=>'<li>'+render(choice)+'</li>').join('')+'</ol>':'');
        });
      }
      const lab=bundle.revealed?bundle.primary_lab:bundle.always_lab;
      const stepsHost=node('div');
      const labHost=node('div');
      if(lab&&shownLabId===lab.diagram_id&&labFrame?.isConnected){
        labHost.append(labFrame);
      }else{
        labFrame?.dispose?.();labFrame=null;
        if(lab){labFrame=StemDiagrams.append(labHost,lab,{revealed:true,eager:true,viewport:false});shownLabId=lab.diagram_id;}
      }
      bundlePanel.replaceChildren(stepsHost,labHost);
      if(bundle.revealed){const nav=StemBundle.renderSteps(stepsHost,bundle,{render,
        activate:steps=>{labFrame?.labReset?.();for(const step of steps)labFrame?.labStep?.(step.step_id,step.lab_action);},
        reset:()=>labFrame?.labReset?.(),exportProblem:id=>api('/questions/'+id+'/export-problem',requestOptions('POST',{})),message});nav?.select(0);}
      else stepsHost.append(button('เปิดเฉลยทีละขั้น',async el=>{
        el.disabled=true;try{await api('/questions/'+q.id+'/reveal',requestOptions('POST',{}));await refreshBundle();}
        catch(error){stepsHost.append(node('p',message(error),'hint'));}finally{el.disabled=false;}
      },'primary'));
      return true;
    }catch{return false;}
  }

  const group = node('section', '', 'practice');
  row.append(group);

  const fmt = window.StemFocusRunner?.questionFormat?.(q) || q.stem_format || q.response_mode || 'mcq';
  const isDrawn = DRAWN_SET.has(fmt);

  if (isDrawn) {
    const tools = node('div', '', 'tools');
    if (q.canvas_preset && q.canvas_preset !== 'blank') {
      const pTag = node('span', 'กระดาน: ' + q.canvas_preset, 'pill-tag is-subtle');
      tools.append(pTag);
    }
    tools.append(button('เปิดกระดานคำตอบ', () => { group.replaceChildren(); canvasForm(q, group, refreshBundle); }));
    group.append(tools);
  } else {
    const form = document.createElement('form');
    const status = node('div', '', 'practice-result'); status.setAttribute('role', 'status');
    const unlockedArea = node('div', '', 'diagram-list');
    let readAnswer;

    if (fmt === 'matching' && q.answer_spec?.left_items?.length) {
      const grid = node('div', '', 'matching-grid');
      const selects = [];
      for (const leftItem of q.answer_spec.left_items) {
        const mRow = node('div', '', 'matching-row');
        const lbl = node('span'); lbl.innerHTML = render(leftItem.text);
        const sel = document.createElement('select');
        sel.required = true;
        sel.append(new Option('เลือกคำตอบที่คู่กัน', ''));
        for (const rightOpt of (q.answer_spec.right_items || [])) sel.append(new Option(rightOpt, rightOpt));
        mRow.append(lbl, sel);
        grid.append(mRow);
        selects.push([leftItem.text, sel]);
      }
      form.append(grid);
      readAnswer = () => Object.fromEntries(selects.map(([k, sel]) => [k, sel.value]));
    } else if (fmt === 'true_false') {
      const sel = document.createElement('select');
      sel.required = true;
      sel.append(new Option('เลือก ถูก หรือ ผิด', ''), new Option('จริง (True)', 'true'), new Option('เท็จ (False)', 'false'));
      form.className = 'tools';
      form.append(sel);
      readAnswer = () => sel.value;
    } else if (fmt === 'mcq') {
      const sel = document.createElement('select');
      sel.required = true;
      sel.append(new Option('เลือกคำตอบ', ''));
      q.choices.forEach((_choice, i) => sel.append(new Option(['ก', 'ข', 'ค', 'ง', 'จ'][i] || String(i + 1), ['ก', 'ข', 'ค', 'ง', 'จ'][i] || String(i + 1))));
      form.className = 'tools';
      form.append(sel);
      readAnswer = () => sel.value;
    } else {
      const inp = document.createElement('input');
      inp.required = true;
      inp.placeholder = q.answer_spec?.unit ? `พิมพ์คำตอบ (${q.answer_spec.unit})` : 'พิมพ์คำตอบสั้น';
      form.className = 'tools';
      form.append(inp);
      readAnswer = () => inp.value;
    }

    const submit = node('button', 'ตรวจทันที', 'primary'); submit.type = 'submit';
    form.append(submit);
    group.append(form, status, unlockedArea);

    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        const result = await api('/questions/' + q.id + '/check', requestOptions('POST', { answer: readAnswer() }));
        status.innerHTML = '<div class="callout ' + (result.is_correct ? '' : 'is-warning') + '"><strong>' +
          esc(result.gradable ? (result.is_correct ? 'ถูกต้อง!' : 'ยังไม่ถูก') : 'ข้อนี้ยังไม่มีเฉลย') + '</strong>' +
          (result.correct_answer ? '<p>เฉลย: ' + render(result.correct_answer) + '</p>' : '') +
          (result.explanation ? '<div>' + render(result.explanation) + '</div>' : '') + '</div>';

        unlockedArea.replaceChildren();
        const hasBundle=await refreshBundle();
        if (!hasBundle && Array.isArray(result.solution_diagrams) && result.solution_diagrams.length) {
          unlockedArea.append(node('h4', 'โมเดลและแผนภาพเฉลยที่ปลดล็อกแล้ว'));
          for (const d of result.solution_diagrams) {
            StemDiagrams.append(unlockedArea, d, { highlightSolution: true, revealed: true });
          }
        }
        if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
      } catch (error) { status.textContent = message(error); }
      finally { submit.disabled = false; }
    });
  }

  // Diagrams drawer on question
  const diagrams = document.createElement('details');
  diagrams.append(node('summary', q.diagram_count ? `แผนภาพและ Interactive Model (${q.diagram_count})` : 'แผนภาพ / โมเดลประจำข้อ'));
  diagrams.addEventListener('toggle', () => {
    if (diagrams.open && !diagrams.dataset.loaded) {
      diagrams.dataset.loaded = 'true';
      addDiagrams(diagrams, '/questions/' + q.id + '/diagrams?include_solution=1', { question_id: q.id }, {excludeDiagramId:shownLabId});
    }
  });
  row.append(diagrams,bundlePanel);
  requestAnimationFrame(()=>refreshBundle());

  if (engineInfo?.is_admin) {
    group.append(button('ตั้ง rubric สำหรับ freehand', () => {
      const rubric = document.createElement('textarea');
      rubric.placeholder = 'ระบุหลักให้คะแนน วิธีทำ และหน่วย';
      const edit = node('div', '', 'callout');
      const save = button('บันทึก rubric', async () => {
        await api('/questions/' + q.id + '/rubric', requestOptions('PATCH', { rubric: rubric.value }));
        await reload();
      }, 'primary');
      edit.append(rubric, save);
      group.append(edit);
    }));
  }
}

const WORKBENCH_CANVAS_PRESETS = [
  ['blank', 'พื้นเปล่า (Blank)'],
  ['lined', 'กระดาษมีเส้น (Lined)'],
  ['dot', 'จุดกริด (Dot)'],
  ['grid', 'ตารางกราฟ (Grid)'],
  ['coordinate_plane', 'ระนาบพิกัด (x-y)'],
  ['geometry_board', 'กระดานเรขาคณิต'],
  ['circuit_sim', 'กริดวงจรไฟฟ้า'],
  ['fbd_physics', 'เวกเตอร์ & FBD'],
  ['chem_sketch', 'โครงสร้างเคมี'],
  ['pathway_canvas', 'วิถีชีววิทยา'],
  ['diagram_overlay', 'วาดทับรูปโจทย์']
];

async function canvasForm(q, group, refreshBundle = async()=>false) {
  const isCircuitFormat = q.stem_format === 'circuit_sim' || q.canvas_preset === 'circuit_sim';
  let circuitMode = Boolean(isCircuitFormat && window.StemCircuitSim);

  const stageHost = node('div', '', '');
  const result = node('div', '', 'practice-result');
  result.setAttribute('role', 'status');
  const estimateBox = node('p', '', 'hint tabular-num');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp,application/pdf';
  const fileLabel = node('label', 'หรือส่งรูป / PDF ลายมือ');
  fileLabel.append(input);

  let activeRequest = null;
  let simController = null;
  let canvasController = null;
  let modeSwitchBtn = null;

  const updateCostEst = async () => {
    const data = await api('/ai/estimate', requestOptions('POST', { task: 'freehand_grader', pages: /\.pdf$/i.test(input.files[0]?.name || '') ? 4 : 1 }));
    estimateBox.textContent = 'ประมาณ ฿' + price(data.estimated_thb) + ' · ตรวจเมื่อกดส่ง';
  };
  input.addEventListener('change', () => updateCostEst().catch(() => {}));

  function mountEditor() {
    simController?.destroy?.();
    simController = null;
    canvasController = null;
    stageHost.replaceChildren();

    if (circuitMode && window.StemCircuitSim) {
      const simWrap = node('div', '', '');
      const initSpec = (q.canvas_config && typeof q.canvas_config === 'object')
        ? q.canvas_config
        : { grid: { cols: 14, rows: 9 }, components: [], wires: [] };
      simController = StemCircuitSim.mount(simWrap, initSpec, {
        blank: !initSpec.components?.length,
        autoRun: false
      });
      stageHost.append(simWrap);
      if (modeSwitchBtn) modeSwitchBtn.textContent = 'สลับเป็นกระดานวาดมือ (Freehand)';
      return;
    }

    if (modeSwitchBtn) modeSwitchBtn.textContent = 'สลับเป็นแผงต่อวงจร (Simulator)';
    const tools = node('div', '', 'canvas-tools');
    const board = document.createElement('canvas');
    board.setAttribute('aria-label', 'กระดานวาดวิธีทำ');
    let undo, redo;
    canvasController = StemCanvas.create(board, q.has_figure ? '/bff/questions/' + q.id + '/figure' : '', status => {
      if (undo) undo.disabled = !status.undo;
      if (redo) redo.disabled = !status.redo;
    });
    for (const [name, label] of [
      ['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้นตรง'],
      ['arrow', 'ลูกศร'], ['rect', 'สี่เหลี่ยม'], ['circle', 'วงกลม'],
      ['text', 'ข้อความ'], ['eraser', 'ยางลบ']
    ]) {
      const tool = button(label, el => {
        canvasController.settings.tool = name;
        tools.querySelectorAll('[data-tool]').forEach(item => item.setAttribute('aria-pressed', String(item === el)));
      });
      tool.dataset.tool = name;
      tool.setAttribute('aria-pressed', String(name === 'pen'));
      tools.append(tool);
    }
    const colors = document.createElement('select');
    colors.setAttribute('aria-label', 'สีปากกา');
    for (const [color, label] of [['#163a55', 'น้ำเงินเข้ม'], ['#d81e35', 'แดง'], ['#167c52', 'เขียว'], ['#713baf', 'ม่วง']]) {
      colors.append(new Option(label, color));
    }
    colors.addEventListener('change', () => canvasController.settings.color = colors.value);

    const width = document.createElement('select');
    width.setAttribute('aria-label', 'ความหนาปากกา');
    for (const value of [2, 4, 8, 12]) width.add(new Option(value + ' px', value));
    width.value = 4;
    width.addEventListener('change', () => canvasController.settings.width = Number(width.value));

    const backgrounds = document.createElement('select');
    backgrounds.setAttribute('aria-label', 'รูปแบบพื้นกระดาษ');
    for (const [id, lbl] of WORKBENCH_CANVAS_PRESETS) backgrounds.append(new Option(lbl, id));
    const initialPreset = WORKBENCH_CANVAS_PRESETS.some(([id]) => id === q.canvas_preset)
      ? q.canvas_preset
      : (q.has_figure ? 'diagram_overlay' : 'blank');
    backgrounds.value = initialPreset;
    canvasController.settings.paper = initialPreset;
    canvasController.refresh();
    backgrounds.addEventListener('change', () => {
      canvasController.settings.paper = backgrounds.value;
      canvasController.refresh();
    });

    const snapBtn = button('Snap กริด', el => {
      canvasController.settings.snapGrid = !canvasController.settings.snapGrid;
      el.setAttribute('aria-pressed', String(canvasController.settings.snapGrid));
    }, 'btn-quiet');
    snapBtn.setAttribute('aria-pressed', 'false');

    const penOnlyBtn = button('Apple Pencil', el => {
      canvasController.settings.penOnly = !canvasController.settings.penOnly;
      el.setAttribute('aria-pressed', String(canvasController.settings.penOnly));
    }, 'btn-quiet');
    penOnlyBtn.setAttribute('aria-pressed', 'false');

    undo = button('ย้อนกลับ', () => canvasController.undo());
    redo = button('ทำซ้ำ', () => canvasController.redo());
    undo.disabled = true; redo.disabled = true;
    tools.append(colors, width, backgrounds, snapBtn, penOnlyBtn, undo, redo, button('ล้างเส้น', () => canvasController.clear()));
    stageHost.append(tools, board);
  }

  if (window.StemCircuitSim && isCircuitFormat) {
    modeSwitchBtn = button('', () => {
      circuitMode = !circuitMode;
      mountEditor();
    }, 'btn-quiet');
    group.append(modeSwitchBtn);
  }

  const submit = button('ส่งให้ AI ตรวจ (Key 3)', async self => {
    self.disabled = true;
    try {
      const file = input.files[0];
      activeRequest ||= crypto.randomUUID();
      let receipt;

      if (file) {
        receipt = await api('/questions/' + q.id + '/freehand?input_source=file_upload', {
          method: 'POST',
          body: file,
          headers: { 'content-type': 'application/octet-stream', 'x-stem-request-id': activeRequest }
        });
      } else if (circuitMode && simController) {
        if (!simController.hasWork()) throw new Error('ต่อวงจรไฟฟ้าหรือแนบรูปก่อนส่ง');
        const sub = simController.exportSubmission();
        receipt = await api('/questions/' + q.id + '/interactive-submit', requestOptions('POST', {
          input_source: 'canvas_draw',
          request_id: activeRequest,
          png_data_url: sub.png_data_url,
          structured_json: sub.structured_json
        }));
      } else {
        if (!canvasController || !canvasController.hasInk()) throw new Error('วาดหรือแนบวิธีทำก่อนส่ง');
        const pngDataUrl = await canvasController.toDataURL();
        receipt = await api('/questions/' + q.id + '/interactive-submit', requestOptions('POST', {
          input_source: 'canvas_draw',
          request_id: activeRequest,
          png_data_url: pngDataUrl,
          structured_json: canvasController.exportTelemetry()
        }));
      }

      activeRequest = null;
      await showGrading(receipt.submission.id, result);
      await refreshBundle();
      const diagramsDetails = group.parentElement?.querySelector('details');
      if (diagramsDetails && !diagramsDetails.dataset.unlockedAfterFreehand) {
        diagramsDetails.dataset.unlockedAfterFreehand = '1';
        diagramsDetails.dataset.loaded = '';
        diagramsDetails.open = true;
      }
    } catch (error) { result.textContent = message(error); }
    finally { self.disabled = false; }
  }, 'primary');

  group.append(stageHost, fileLabel, estimateBox, submit, result);
  mountEditor();
  await updateCostEst().catch(() => {});
}

async function showGrading(id, region) {
  const data = await api('/freehand/' + id);
  if (!region.isConnected) return;
  const s = data.submission;
  region.replaceChildren(node('p', {
    pending: 'รอคิวตรวจ', grading: 'กำลังตรวจวิธีทำ',
    graded: 'คะแนน ' + Math.round(s.score_ratio * 100) + '%',
    needs_review: 'ต้องตรวจทานวิธีทำ', failed: s.error || 'ตรวจไม่สำเร็จ'
  }[s.status], 'tabular-num'));
  if (['pending', 'grading'].includes(s.status)) {
    setTimeout(() => showGrading(id, region).catch(error => { region.textContent = message(error); }), 2200);
    return;
  }
  if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
  if (s.status === 'failed') {
    for (const [label, fallback] of [['ลองตรวจใหม่', false], ['ลองด้วย Key 4', true]]) {
      region.append(button(label, async () => {
        await api('/freehand/' + id + '/retry', requestOptions('POST', { fallback }));
        await showGrading(id, region);
      }));
    }
  }
  const list = node('ol');
  for (const step of s.steps) {
    const item = node('li', '', 'callout ' + (step.step_no === s.first_failure ? 'is-warning' : ''));
    item.innerHTML = '<strong>' + esc(step.step_no === s.first_failure ? 'บรรทัดแรกที่ผิด' : step.status) + ' · หน้า ' + esc(step.page ?? '—') + '</strong>' +
      (step.error_subtype ? '<p>' + esc(step.error_subtype) + '</p>' : '') +
      '<div>' + render(step.observed_latex) + '</div><div>' + render(step.feedback_markdown) + '</div>';
    list.append(item);
  }
  region.append(list);
  if (s.alternative) {
    const alt = node('section', '', 'callout');
    alt.append(node('h3', 'วิธีทางเลือก'));
    const details = node('div');
    details.innerHTML = render(s.alternative);
    alt.append(details);
    region.append(alt);
  }
}
