const $ = id => document.getElementById(id);
const esc = StemMath.escape;

const resourceLabels = {
  handwritten_note: 'โน้ตลายมือ',
  tutor_slide: 'สไลด์ติว',
  problem_sheet: 'ชุดโจทย์',
  student_solution: 'วิธีทำของนักเรียน'
};

const blockLabels = {
  concept: 'แนวคิด',
  definition_theorem: 'นิยามและทฤษฎีบท',
  formula_conditions: 'สูตรและเงื่อนไข',
  derivation_proof: 'การพิสูจน์ทีละขั้น',
  worked_example: 'ตัวอย่างและวิธีลัด',
  exam_pitfalls: 'จุดที่มักพลาด'
};

const messages = {
  STEM_BUDGET_LIMIT: 'ถึงวงเงิน AI เดือนนี้แล้ว',
  STEM_RATE_LIMIT: 'AI จำกัดคำขอชั่วคราว ลองใหม่ภายหลัง',
  GEMINI_KEY_REQUIRED: 'NET-LINK ยังไม่ได้ตั้งค่า Gemini',
  PDF_PAGE_LIMIT: 'PDF ต้องมีไม่เกิน 60 หน้า',
  PDF_INSPECTION_FAILED: 'เปิด PDF นี้ไม่ได้',
  UNSUPPORTED_STEM_FILE: 'รองรับ PDF, PNG, JPEG และ WebP',
  FILE_TOO_LARGE: 'ไฟล์มีขนาดเกิน 25 MB',
  IMAGE_TOO_LARGE: 'ภาพมีขนาดเกิน 8 MB',
  NO_TEXTBOOK_CONTENT: 'ยังไม่พบเนื้อหาที่สกัดเป็นตำราได้',
  INVALID_TEXTBOOK_BLOCK_CONTENT: 'ตรวจว่าทุกกล่องมีข้อความและเลขหน้าที่ถูกต้อง',
  STALE_TEXTBOOK_REVISION: 'มีการแก้ตำราฉบับนี้แล้ว เปิดหน้าใหม่ก่อนบันทึกอีกครั้ง'
};

const state = {
  taxonomy: null,
  dashboard: null,
  target: {},
  tab: 'overview',
  overviewView: 'galaxy',
  labSubjectFilter: '',
  questionSubView: 'bank',
  generation: 0,
  search: '',
  mode: '',
  source: '',
  difficulty: '',
  unsolved: false,
  questionId: '',
  obsidian: false
};

const render = markdown => StemMath.render(markdown, part => part
  .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\n/g, '<br>'));

function message(error) {
  return messages[error.message] || 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง (' + error.message + ')';
}

function requestOptions(method, body) {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

function params(extra = {}) {
  return new URLSearchParams(Object.entries({ ...state.target, ...extra }).filter(([, value]) => value)).toString();
}

async function api(route, options) {
  const res = await fetch('/bff' + route, options);
  if (res.status === 401) {
    location.assign('/auth/login');
    throw new Error('LOGIN_REQUIRED');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, ...(data.latency_ms ? { latency: data.latency_ms } : {}) });
  }
  const mime = res.headers.get('content-type') || '';
  return mime.includes('application/json') ? res.json() : res.text();
}

function button(title, action, className = '') {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = title;
  el.className = className;
  el.addEventListener('click', async () => {
    try { await action(el); } catch (error) { $('status').textContent = message(error); }
  });
  return el;
}

function addNext(parent, date, action) {
  if (!date) return;
  parent.append(button('แสดงเพิ่ม', async element => {
    element.disabled = true;
    try { await action(date); element.remove(); } finally { element.disabled = false; }
  }));
}

function selectedPath() {
  const subject = state.taxonomy.subjects.find(item => item.id === state.target.subject_id);
  const chapter = subject?.chapters.find(item => item.id === state.target.chapter_id);
  const topic = chapter?.subtopics.find(item => item.id === state.target.subtopic_id);
  return { subject, chapter, topic };
}

// Glass Dock Sliding Lens Indicator
function syncDockLens() {
  const dock = $('sections');
  const lens = dock?.querySelector('.dock-lens');
  const active = dock?.querySelector('button[aria-pressed="true"]');
  if (!dock || !lens || !active) return;
  lens.style.width = active.offsetWidth + 'px';
  lens.style.transform = `translateX(${active.offsetLeft}px)`;
}

function syncTabs() {
  for (const tab of $('sections').querySelectorAll('button')) {
    tab.setAttribute('aria-pressed', String(tab.dataset.tab === state.tab));
  }
  requestAnimationFrame(syncDockLens);
}

window.addEventListener('resize', syncDockLens);
document.fonts?.ready?.then(syncDockLens).catch(() => {});

function choose(target, filters = {}, nextTab = null) {
  state.target = target || {};
  state.search = '';
  state.mode = '';
  state.unsolved = false;
  state.questionId = filters.question_id || '';
  state.source = filters.source || '';
  state.difficulty = filters.difficulty || '';
  if (nextTab) state.tab = nextTab;
  else if (state.target.chapter_id && state.tab === 'overview') state.tab = 'notes';

  const { subject, chapter, topic } = selectedPath();
  $('breadcrumb').textContent = topic ? subject.name_th + ' / ' + chapter.name_th : subject?.name_th || 'วิทยาศาสตร์และคณิตศาสตร์';
  $('chapter').textContent = topic?.name_th || chapter?.name_th || subject?.name_th || 'จักรวาลความรู้ STEM';
  $('add').disabled = !chapter;

  window.__stemCopilot?.setContext(state.target, chapter ? `${subject.name_th} / ${chapter.name_th}` : (subject?.name_th || 'ทุกบท (General STEM)'));

  for (const entry of $('taxonomy').querySelectorAll('[data-target]')) {
    entry.setAttribute('aria-current', String(entry.dataset.target === (state.target.subtopic_id || state.target.chapter_id || state.target.subject_id || 'all')));
  }
  reload().catch(error => { $('status').textContent = message(error); });
  refreshUploads().catch(() => {});
}

function buildTaxonomy() {
  const nav = $('taxonomy');
  function entry(label, target, cls) {
    const item = button(label, () => choose(target, {}, target.chapter_id ? (state.tab === 'overview' ? 'notes' : state.tab) : 'overview'), cls);
    item.dataset.target = target.subtopic_id || target.chapter_id || target.subject_id || 'all';
    if (target.chapter_id && !target.subtopic_id) {
      const counts = document.createElement('span');
      counts.dataset.countTarget = target.chapter_id;
      counts.className = 'hub-count';
      item.append(counts);
    }
    return item;
  }
  nav.append(entry('ทุกบท / ภาพรวม STEM', {}));
  for (const subject of state.taxonomy.subjects) {
    const group = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = subject.name_th;
    const counts = document.createElement('span');
    counts.dataset.countTarget = subject.id;
    counts.className = 'hub-count';
    title.append(counts);
    group.append(title, entry('ดูทุกบทในวิชานี้', { subject_id: subject.id }));
    for (const chapter of subject.chapters) {
      const chapterTarget = { subject_id: subject.id, chapter_id: chapter.id };
      group.append(entry(chapter.name_th, chapterTarget));
      for (const topic of chapter.subtopics) group.append(entry(topic.name_th, { ...chapterTarget, subtopic_id: topic.id }, 'subtopic'));
    }
    nav.append(group);
  }
}

async function displayNotes(container, generation, before = '') {
  const result = await api('/notes?' + params({ before }));
  if (generation !== state.generation) return;
  state.obsidian = result.obsidian_sync;
  if (!before && !result.items.length) {
    container.append(node('p', state.target.chapter_id ? 'ยังไม่มีตำราในบทนี้ เลือกอัปโหลดเอกสารเพื่อเริ่มสกัด' : 'ยังไม่มีตำราล่าสุด เลือกบทเรียนทางซ้ายเพื่ออัปโหลดเอกสาร', 'hint'));
    return;
  }
  if (!before && !state.target.chapter_id) container.append(node('h2', 'ตำราล่าสุดทั้งหมด'));
  const list = document.createElement('ul');
  list.className = 'note-list';
  for (const note of result.items) {
    const row = document.createElement('li');
    const item = button(note.title, () => openNote(note.id));
    const text = document.createElement('small');
    text.textContent = [resourceLabels[note.resource_type], note.status === 'reviewed' ? 'ตรวจทานแล้ว' : 'ฉบับร่าง'].join(' · ');
    item.append(text);
    row.append(item);
    list.append(row);
  }
  container.append(list);
  addNext(container, result.next_before, next => displayNotes(container, generation, next));
}

function textbookBlock(block) {
  const classes = ['formula_conditions', 'derivation_proof'].includes(block.kind) ? ' is-math' : (block.kind === 'exam_pitfalls' ? ' is-warning' : '');
  return '<section class="callout' + classes + '" data-source-page="' + esc(block.source_page) + '"><h3>' + esc(blockLabels[block.kind]) +
    (block.title ? ' · ' + esc(block.title) : '') + '</h3><div>' + render(block.markdown) +
    '</div><small class="source">ต้นฉบับหน้า ' + esc(block.source_page) + '</small></section>';
}

async function openNote(id) {
  const generation = ++state.generation;
  const result = await api('/notes/' + id);
  if (generation !== state.generation) return;
  const { note } = result;
  state.tab = 'notes';
  $('hub-dashboard').hidden = true;
  $('workbench-home').hidden = true;
  syncTabs();
  $('status').textContent = '';
  const article = document.createElement('article');
  article.className = 'textbook';
  const tools = document.createElement('div');
  tools.className = 'tools';
  const route = '/notes/' + id + '/export/';
  tools.append(button('กลับไปที่ตำรา', reload), button('แก้ไขฉบับร่าง', () => editNote(note)),
    button('คัดลอก .tex', async () => {
      await navigator.clipboard.writeText(await api(route + 'tex'));
      $('status').textContent = 'คัดลอก LaTeX แล้ว';
    }));
  for (const [format, label] of [['tex', 'ดาวน์โหลด .tex'], ['md', 'Obsidian .md']]) {
    const link = document.createElement('a');
    link.className = 'button';
    link.href = '/bff' + route + format;
    link.textContent = label;
    tools.append(link);
  }
  tools.append(button('พิมพ์ / PDF', () => window.print()));
  if (note.blocks.some(block => block.kind === 'worked_example')) {
    tools.append(button(note.tools?.dual_method_synthesis ? 'ตรวจวิธีมาตรฐานและทางลัดด้วย Key 3' : 'ขอให้ AI เสนอวิธีลัด', async self => {
      const estimate = await api('/ai/estimate', requestOptions('POST', { task: 'textbook_synthesis', pages: 1 }));
      if (!window.confirm('ส่งตัวอย่างให้ Key 3 วิเคราะห์หรือไม่ ประมาณ ฿' + price(estimate.estimated_thb))) return;
      self.disabled = true;
      try { await api('/notes/' + id + '/synthesize', requestOptions('POST', { revision: note.revision })); await openNote(id); }
      finally { self.disabled = false; }
    }));
  }
  if (result.obsidian_sync) {
    tools.append(button('ส่งไป Obsidian', async () => {
      await api('/notes/' + id + '/export-obsidian', { method: 'POST' });
      $('status').textContent = 'ส่งโน้ตเข้าคิวซิงก์ Obsidian แล้ว';
    }));
  }
  article.innerHTML = '<h2>' + esc(note.title) + '</h2><p class="source">' + esc(note.attribution ? note.attribution.source + ' · ' + note.attribution.model : note.filename) + '</p>' +
    note.blocks.map(textbookBlock).join('');
  article.prepend(tools);
  $('content').replaceChildren(studio(note, article));
}

function editNote(note) {
  const form = document.createElement('form');
  form.innerHTML = '<label>ชื่อตำรา<input name="title" required maxlength="180" value="' + esc(note.title) + '"></label>' +
    '<label>สถานะ<select name="status"><option value="draft">ฉบับร่าง</option><option value="reviewed">ตรวจทานแล้ว</option></select></label>';
  form.elements.status.value = note.status;
  const editor = document.createElement('div');
  const controls = document.createElement('div');
  controls.className = 'tools';
  const kindOptions = Object.entries(blockLabels).map(([kind, label]) => '<option value="' + kind + '">' + label + '</option>').join('');
  function addBlock(block = { kind: 'concept', title: '', source_page: 1, markdown: '' }) {
    const row = document.createElement('section');
    row.className = 'callout';
    row.innerHTML = '<label>ประเภท<select data-key="kind">' + kindOptions + '</select></label>' +
      '<label>หัวข้อ<input data-key="title" maxlength="160" value="' + esc(block.title) + '"></label>' +
      '<label>หน้าต้นฉบับ<input type="number" data-key="source_page" min="1" max="' + esc(note.total_pages) +
      '" required value="' + esc(block.source_page) + '"></label><label>เนื้อหา Markdown + LaTeX' +
      '<textarea data-key="markdown" required maxlength="12000">' + esc(block.markdown) + '</textarea></label>';
    row.querySelector('[data-key="kind"]').value = block.kind;
    row.append(button('ลบกล่องนี้', () => row.remove()));
    editor.append(row);
  }
  note.blocks.forEach(addBlock);
  controls.append(button('เพิ่มกล่องเนื้อหา', () => addBlock()), button('ยกเลิก', () => openNote(note.id)));
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'primary';
  submit.textContent = 'บันทึกตำรา';
  controls.append(submit);
  form.append(editor, controls);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    try {
      const blocks = [...editor.children].map(row => Object.fromEntries([...row.querySelectorAll('[data-key]')]
        .map(input => [input.dataset.key, input.type === 'number' ? Number(input.value) : input.value])));
      await api('/notes/' + note.id, requestOptions('PATCH', {
        revision: note.revision, title: form.elements.title.value, status: form.elements.status.value, blocks
      }));
      await openNote(note.id);
      $('status').textContent = 'บันทึกตำราแล้ว';
    } catch (error) { $('status').textContent = message(error); }
    finally { submit.disabled = false; }
  });
  const generation = state.generation;
  const stage = $('content').querySelector('.studio-grid');
  if (stage && generation === state.generation) { stage.querySelector('article').replaceChildren(form); } else $('content').replaceChildren(form);
}

// =========================================================================
// Global Playground (`03 Lab` without a specific chapter selected)
// =========================================================================
function displayGlobalLab(container) {
  const head = node('div', '', 'tools');
  head.append(node('h2', 'STEM Playground · 3D Surface, Physics Sim & Biological Pathways'));
  if (typeof openImport === 'function') {
    head.append(button('+ นำเข้า HTML Widget (Sandbox)', () => openImport({ kind: 'diagram' })));
  }

  const filterBar = node('div', '', 'chip-row');
  const subjectChoices = [['', 'ทุกวิชา'], ['math', 'คณิตศาสตร์'], ['physics', 'ฟิสิกส์'], ['chemistry', 'เคมี'], ['biology', 'ชีววิทยา']];
  for (const [sid, lbl] of subjectChoices) {
    const chip = button(lbl, () => {
      state.labSubjectFilter = sid;
      displayGlobalLab(container);
    }, 'chip-btn');
    chip.setAttribute('aria-pressed', String(state.labSubjectFilter === sid));
    filterBar.append(chip);
  }

  const labs = window.StemStarterLabs ? window.StemStarterLabs.forSubject(state.labSubjectFilter) : [];
  const labGrid = node('div', '', 'hub-lab');
  for (const lab of labs) {
    const card = node('article', '', 'chapter-card');
    if (lab.question_title) {
      const meta = node('div', '', 'tools');
      meta.append(node('span', lab.chapter_id, 'pill-tag is-subtle'), node('span', lab.question_title, 'hint'));
      card.append(meta);
    }
    StemDiagrams.append(card, lab, { revealed: true });
    labGrid.append(card);
  }

  container.replaceChildren(head, filterBar, labGrid);
}

async function displayQuestions(container, generation, before = '') {
  const result = await api('/questions?' + params({
    q: state.search, mode: state.mode, source_id: state.source,
    difficulty_id: state.difficulty, unsolved: state.unsolved ? '1' : '',
    question_id: state.questionId, before
  }));
  if (generation !== state.generation) return;
  const list = document.createElement('ol');
  list.className = 'question-list';
  for (const q of result.items) {
    const row = document.createElement('li');
    const meta = node('div', '', 'question-meta');
    meta.append(node('span', modeLabels[q.stem_format || q.response_mode] || q.response_mode, 'pill-tag'));
    if (q.canvas_preset && q.canvas_preset !== 'blank') meta.append(node('span', q.canvas_preset, 'pill-tag is-subtle'));
    if (q.diagram_count) meta.append(node('span', `${q.diagram_count} แผนภาพ`, 'pill-tag is-subtle tabular-num'));

    row.append(meta);
    const body = document.createElement('div');
    body.innerHTML = '<h3>' + render(q.title) + '</h3>' +
      (q.group_context ? '<p class="callout">' + render(q.group_context) + '</p>' : '') +
      '<div>' + render(q.content) + '</div>' +
      (q.table_markdown && !String(q.content).includes(q.table_markdown) ? '<div>' + render(q.table_markdown) + '</div>' : '') +
      (q.has_figure ? '<figure><img src="/bff/questions/' + Number(q.id) + '/figure" alt="รูปต้นฉบับประกอบโจทย์" loading="lazy"></figure>' : '') +
      (q.choices.length ? '<ol type="A">' + q.choices.map(choice => '<li>' + render(choice) + '</li>').join('') + '</ol>' : '') +
      (q.source_name ? '<small class="source">' + esc(q.source_name) + (q.source_page ? ' · หน้า ' + esc(q.source_page) : '') + '</small>' : '');
    row.append(body);

    addPractice(q, row);

    const rowTools = node('div', '', 'tools');
    if (q.stem_chapter_id) {
      rowTools.append(button('Prompt Bridge (สร้างโมเดล)', () => openPrompt(q, 'interactive_model')));
      rowTools.append(button('นำเข้า HTML Widget', () => openImport({ kind: 'diagram', question_id: q.id })));
    }
    if (rowTools.children.length) row.append(rowTools);
    list.append(row);
  }
  if (!result.items.length && !before) list.textContent = 'ยังไม่พบโจทย์ในหมวดนี้';
  container.append(list);
  addNext(container, result.next_before, next => displayQuestions(container, generation, next));
}

async function displayErrors(container, generation, before = '') {
  if (!state.target.chapter_id) {
    container.append(node('h2', 'ศูนย์ทบทวนข้อผิดพลาด'), node('p', 'เลือกบทเรียนทางซ้ายเพื่อดูความชำนาญ บันทึกตกผลึก และข้อผิดพลาดรายหัวข้อ', 'hint'));
    return;
  }
  const result = await api('/error-logs?' + params({ before }));
  if (generation !== state.generation) return;
  for (const item of result.items) {
    const card = document.createElement('section');
    card.className = 'callout is-warning';
    card.innerHTML = '<h3>' + render(item.title || 'โจทย์ ' + item.question_id) + '</h3><p>' + render(item.root_cause || item.error_category) + '</p>';
    container.append(card);
  }
  if (!result.items.length && !before) container.append(node('p', 'ยังไม่มีข้อผิดพลาดที่บันทึกในบทนี้', 'hint'));
  addNext(container, result.next_before, next => displayErrors(container, generation, next));
}

async function reload() {
  const generation = ++state.generation;
  const content = $('content');
  const dashboard = $('hub-dashboard');
  const wbHome = $('workbench-home');
  $('status').textContent = 'กำลังโหลด…';
  content.replaceChildren();
  syncTabs();

  const isOverview = state.tab === 'overview';
  dashboard.hidden = !isOverview || state.overviewView === 'grid';
  wbHome.hidden = !isOverview || state.overviewView !== 'grid';

  if (isOverview) {
    paintDashboard(state.dashboard);
    if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
  } else if (state.tab === 'notes') {
    if (state.target.chapter_id && typeof loadChapterPanel === 'function') {
      const linked = node('div', '', 'tools');
      await Promise.all([displayNotes(content, generation), loadChapterPanel(linked, generation, 'notes').catch(() => {})]);
      if (generation === state.generation && linked.children.length) content.append(linked);
    } else {
      await displayNotes(content, generation).catch(() => {
        if (generation === state.generation) content.textContent = 'ยังโหลดตำราล่าสุดไม่ได้';
      });
    }
  } else if (state.tab === 'lab') {
    if (state.target.chapter_id && typeof loadChapterPanel === 'function') {
      await loadChapterPanel(content, generation, 'lab');
    } else {
      displayGlobalLab(content);
    }
  } else if (state.tab === 'questions') {
    const subBar = node('div', '', 'tools subview-switch');
    for (const [vid, vLabel] of [['bank', 'คลังโจทย์และฝึกทำ'], ['papers', 'ชุดข้อสอบ Mock Paper']]) {
      const btn = button(vLabel, () => {
        state.questionSubView = vid;
        reload().catch(error => { $('status').textContent = message(error); });
      }, 'chip-btn');
      btn.setAttribute('aria-pressed', String(state.questionSubView === vid));
      subBar.append(btn);
    }
    content.append(subBar);

    if (state.questionSubView === 'papers' && window.StemMockPaper) {
      const paperHost = node('div', '', '');
      content.append(paperHost);
      await window.StemMockPaper.renderList(paperHost, {
        target: state.target,
        api,
        requestOptions,
        message,
        taxonomy: state.taxonomy,
        onRefresh: () => refreshDashboard().catch(() => {})
      });
    } else {
      const form = document.createElement('form');
      form.className = 'filters';
      const formatOpts = Object.entries(modeLabels).map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join('');
      form.innerHTML = '<input type="search" name="q" placeholder="ค้นหาโจทย์" aria-label="ค้นหาโจทย์">' +
        '<select name="mode" aria-label="รูปแบบโจทย์"><option value="">ทุกรูปแบบ</option>' + formatOpts + '</select>' +
        '<select name="source" aria-label="แหล่งที่มา"><option value="">ทุกแหล่ง</option>' +
        state.taxonomy.sources.map(item => '<option value="' + esc(item.id) + '">' + esc(item.name) + '</option>').join('') + '</select>' +
        '<select name="difficulty" aria-label="ระดับความยาก"><option value="">ทุกระดับ</option>' +
        state.taxonomy.difficulties.map(item => '<option value="' + esc(item.id) + '">' + esc(item.name_th) + '</option>').join('') + '</select>' +
        '<label class="inline-check"><input name="unsolved" type="checkbox"> ยังไม่เคยตอบถูก</label><button type="submit" class="primary">ค้นหา</button>';
      for (const [name, value] of Object.entries({ q: state.search, mode: state.mode, source: state.source, difficulty: state.difficulty })) {
        form.elements[name].value = value;
      }
      form.elements.unsolved.checked = state.unsolved;
      form.addEventListener('submit', event => {
        event.preventDefault();
        state.questionId = '';
        state.unsolved = form.elements.unsolved.checked;
        state.search = form.elements.q.value.trim();
        state.mode = form.elements.mode.value;
        state.source = form.elements.source.value;
        state.difficulty = form.elements.difficulty.value;
        reload().catch(error => { $('status').textContent = message(error); });
      });
      content.append(form);
      if (state.target.chapter_id && typeof openCandidates === 'function') content.append(button('นำโจทย์ที่ยังไม่เข้าบทมาจัดหมวด', () => openCandidates()));
      if (state.questionId) content.append(button('กลับไปดูโจทย์ทั้งหมด', () => { state.questionId = ''; return reload(); }));
      await displayQuestions(content, generation);
    }
  } else if (state.tab === 'errors') {
    if (state.target.chapter_id && typeof loadChapterPanel === 'function') {
      await loadChapterPanel(content, generation, 'errors');
    } else {
      await displayErrors(content, generation);
    }
  }

  if (generation === state.generation) $('status').textContent = '';
}

let uploadTimer;
let readyJobs = '';
async function refreshUploads() {
  clearTimeout(uploadTimer);
  const filter = params();
  const result = await api('/resources?' + filter);
  if (filter !== params()) return;
  const jobs = result.items;
  const current = jobs.filter(job => job.status === 'ready').map(job => job.id).join(',');
  if (current !== readyJobs && current && typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
  readyJobs = current;
  const box = $('uploads');
  box.hidden = !jobs.length;
  box.replaceChildren();
  for (const job of jobs) {
    const row = document.createElement('div');
    row.className = 'job';
    const label = document.createElement('span');
    label.textContent = job.filename + ' · ' + (job.status === 'ready' ? 'สกัดเสร็จ' :
      (job.error ? (messages[job.error] || job.error) : 'สกัดแล้ว ' + job.processed_pages + (job.selected_pages ? ' หน้า จากช่วง ' + job.selected_pages : ' / ' + (job.total_pages || '…') + ' หน้า')));
    row.append(label);
    if (job.note_id) row.append(button('เปิดตำรา', () => openNote(job.note_id)));
    if (['paused', 'failed'].includes(job.status)) {
      for (const [title, fallback] of [['ลองเฉพาะช่วงที่ค้าง', false], ['ลองด้วยโมเดลสำรอง', true]]) {
        row.append(button(title, async () => {
          await api('/resources/' + job.id + '/retry', requestOptions('POST', { fallback }));
          await refreshUploads();
        }));
      }
    }
    const trace = document.createElement('details');
    const summary = document.createElement('summary'); summary.textContent = 'Execution trace';
    const content = document.createElement('div');
    trace.append(summary, content);
    trace.addEventListener('toggle', () => { if (trace.open) showTrace(job, content).catch(error => content.textContent = message(error)); });
    row.append(trace);
    box.append(row);
  }
  if (jobs.some(job => ['queued', 'running'].includes(job.status))) {
    uploadTimer = setTimeout(() => refreshUploads().catch(() => {}), 3500);
  }
}

$('add').addEventListener('click', () => {
  $('upload-chapter').textContent = $('chapter').textContent;
  $('upload-status').textContent = '';
  $('upload').showModal();
});
$('close').addEventListener('click', () => $('upload').close());
$('upload-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.elements.file.files[0];
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  $('upload-status').textContent = 'กำลังอัปโหลด…';
  try {
    await api('/resources?' + params({
      type: form.elements.type.value, filename: file.name, pages: form.elements.pages.value.trim(),
      preset: form.elements.preset.value, tools: JSON.stringify(uploadFlags())
    }), {
      method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file
    });
    form.reset();
    $('upload').close();
    await refreshUploads();
  } catch (error) { $('upload-status').textContent = message(error); }
  finally { submit.disabled = false; }
});

$('sections').addEventListener('click', event => {
  const tab = event.target.closest('button')?.dataset.tab;
  if (!tab) return;
  state.tab = tab;
  reload().catch(error => { $('status').textContent = message(error); });
});

window.__stemCopilot = window.StemCopilot?.create({
  api,
  requestOptions,
  message,
  getTaxonomy: () => state.taxonomy,
  onExamCommitted: chapterId => {
    if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
    if (state.target.chapter_id === chapterId && state.tab === 'questions') reload().catch(() => {});
  }
});
$('copilot-toggle')?.addEventListener('click', () => window.__stemCopilot?.toggle());

api('/taxonomy').then(taxonomy => {
  state.taxonomy = taxonomy;
  buildTaxonomy();
  choose({}, {}, 'overview');
}).catch(error => { $('status').textContent = message(error); });
