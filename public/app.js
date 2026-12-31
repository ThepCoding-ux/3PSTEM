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
  STALE_TEXTBOOK_REVISION: 'มีการแก้ตำราฉบับนี้แล้ว เปิดหน้าใหม่ก่อนบันทึกอีกครั้ง',
  MOCK_UNAVAILABLE: 'กำลังเชื่อมต่อคลังข้อสอบ 3PMock ไม่สำเร็จชั่วคราว กรุณาลองใหม่',
  MOCK_TIMEOUT: 'คลังข้อมูลใช้เวลาตอบกลับนานเกินกำหนด กรุณาลองใหม่อีกครั้ง',
  ARCHIVE_LAB_INDEX_UNAVAILABLE: 'คลังยังเปิดตัวกรอง Lab ไม่ได้ เพราะไม่พบดัชนีค้นหาโจทย์สำหรับ Lab',
  NETLINK_UNAVAILABLE: 'ยังไม่สามารถเชื่อมต่อคลังตำรา NET-LINK ได้ในขณะนี้ (ใช้งานคลังโจทย์และ Lab ต่อได้)',
  HTTP_502: 'เซิร์ฟเวอร์กำลังรีสตาร์ตหรือเชื่อมต่อปลายทางไม่สำเร็จ (HTTP 502) กรุณากดลองใหม่',
  HTTP_504: 'หมดเวลาการเชื่อมต่อเซิร์ฟเวอร์ (HTTP 504) กรุณากดลองใหม่'
};

const state = {
  taxonomy: null,
  dashboard: null,
  masteryItems: [],
  masteryByChapter: new Map(),
  target: {},
  tab: 'overview',
  overviewView: 'path',
  labSubjectFilter: '',
  labSubView: 'queue',
  questionSubView: 'sets',
  generation: 0,
  search: '',
  mode: '',
  source: '',
  difficulty: '',
  diffMin: '',
  diffMax: '',
  unsolved: false,
  uncategorized: false,
  showEmptyTopics: false,
  taxonomyManageMode: false,
  questionId: '',
  collectionId: '',
  obsidian: false
};

const render = markdown => StemMath.render(markdown, part => part
  .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\n/g, '<br>'));

function message(error) {
  if (!error) return 'เกิดข้อผิดพลาด';
  if (typeof error === 'string') return messages[error] || error;
  return messages[error.message] || 'ทำรายการไม่สำเร็จ กรุณาลองอีกครั้ง (' + error.message + ')';
}

function requestOptions(method, body, extra = {}) {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...extra };
}

function params(extra = {}) {
  return new URLSearchParams(Object.entries({ ...state.target, ...extra }).filter(([, value]) => value)).toString();
}

const inflightGets = new Map();

async function api(route, options) {
  const method = String(options?.method || 'GET').toUpperCase();
  const canDedup = method === 'GET' && !options?.signal;
  if (canDedup && inflightGets.has(route)) {
    return inflightGets.get(route);
  }

  const run = async () => {
    window.StemLoader?.startTop?.();
    try {
      const res = await fetch('/bff' + route, options);
      if (res.status === 401) {
        location.assign('/auth/login');
        throw new Error('LOGIN_REQUIRED');
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw Object.assign(new Error(data.error || 'HTTP_' + res.status), {
          httpStatus: res.status,
          ...(data.latency_ms ? { latency: data.latency_ms } : {})
        });
      }
      const mime = res.headers.get('content-type') || '';
      return mime.includes('application/json') ? res.json() : res.text();
    } finally {
      window.StemLoader?.stopTop?.();
    }
  };

  if (!canDedup) return run();
  const promise = run().finally(() => inflightGets.delete(route));
  inflightGets.set(route, promise);
  return promise;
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
  const wrap = document.createElement('div');
  wrap.className = 'stem-chunk-footer';
  const btn = button('แสดงเพิ่ม', async element => {
    element.disabled = true;
    const prev = element.textContent;
    element.textContent = 'กำลังโหลดเพิ่ม…';
    try {
      await action(date);
      wrap.remove();
    } catch (error) {
      element.textContent = prev;
      element.disabled = false;
      $('status').textContent = message(error);
    }
  });
  wrap.append(btn);
  parent.append(wrap);
}

function selectedPath() {
  const subject = state.taxonomy.subjects.find(item => item.id === state.target.subject_id);
  const chapter = subject?.chapters.find(item => item.id === state.target.chapter_id);
  const topic = chapter?.subtopics.find(item => item.id === state.target.subtopic_id);
  return { subject, chapter, topic };
}

function syncTabs() {
  const activeWorkspace = state.tab === 'overview' ? 'learn'
    : state.tab === 'chat' ? 'learn'
    : (state.tab === 'dashboard' || state.tab === 'chapters' || state.tab === 'notes') ? 'graph'
    : (state.tab === 'practice' || state.tab === 'questions') ? 'practice'
    : (state.tab === 'lab' || state.tab === 'lab-manager') ? 'labs'
    : 'learn';
  const activeView = state.tab === 'overview' ? 'overview'
    : state.tab === 'chat' ? 'chat'
    : state.tab === 'dashboard' ? 'dashboard'
    : state.tab === 'practice' ? 'practice'
    : (state.tab === 'lab-manager' || (state.tab === 'lab' && !state.target.chapter_id)) ? 'lab'
    : (state.target.chapter_id || ['chapters', 'notes', 'lab'].includes(state.tab)) ? 'chapters' : 'questions';
  for (const link of $('sections').querySelectorAll('a')) {
    const matches = link.dataset.workspace
      ? link.dataset.workspace === activeWorkspace
      : link.dataset.view === activeView;
    if (matches) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('study-utility')?.removeAttribute('aria-current');
  window.StemStudyHome.paintChapterNavigation();
}

function populateUploadTargets() {
  const subSel = $('upload-subject');
  const chapSel = $('upload-chapter-select');
  if (!subSel || !chapSel || !state.taxonomy) return;
  const subjects = state.taxonomy.subjects || [];
  subSel.replaceChildren(...subjects.map(s => new Option(s.name_th, s.id)));
  const wantedSub = state.target.subject_id && subjects.some(s => s.id === state.target.subject_id)
    ? state.target.subject_id
    : (subjects[0]?.id || '');
  if (wantedSub) subSel.value = wantedSub;

  const syncChapters = preferId => {
    const activeSub = subjects.find(s => s.id === subSel.value) || subjects[0];
    const chaps = activeSub?.chapters || [];
    chapSel.replaceChildren(...chaps.map(c => new Option(c.name_th, c.id)));
    if (preferId && chaps.some(c => c.id === preferId)) chapSel.value = preferId;
  };
  subSel.onchange = () => syncChapters('');
  syncChapters(state.target.chapter_id);
}

function choose(target, filters = {}, nextTab = null, { fromLocation = false } = {}) {
  target ||= {};
  if (nextTab === 'errors') {
    $('crystallization-link').click();
    return;
  }
  const view = nextTab || (filters.collection_id || filters.question_id ? 'questions'
    : target.chapter_id ? 'chapter' : target.subject_id ? 'chapters' : 'overview');
  nextTab = view;
  if (!fromLocation) {
    window.StemStudyHome.navigate(view, target, filters);
    return;
  }
  state.target = target || {};
  state.search = filters.q || '';
  state.prompt = filters.prompt || '';
  state.practiceMode = filters.mode || '';
  state.archiveLab = filters.has_lab === '1';
  state.mode = '';
  state.unsolved = false;
  state.uncategorized = false;
  $('tax-uncategorized')?.setAttribute('aria-pressed', 'false');
  state.questionId = filters.question_id || '';
  state.collectionId = filters.collection_id || '';
  state.source = filters.source || '';
  state.difficulty = filters.difficulty || '';
  state.diffMin = filters.diffMin || '';
  state.diffMax = filters.diffMax || '';
  const questionViews = ['archive', 'sets', 'bank', 'arena', 'papers', 'freehand', 'errors'];
  state.questionSubView = state.questionId ? 'bank'
    : questionViews.includes(filters.subview) ? filters.subview
    : state.target.chapter_id || filters.q || filters.has_lab ? 'bank' : 'sets';
  const requestedLabTab = filters.tab || (filters.subview === 'queue' ? 'queue' : (nextTab === 'lab-manager' ? 'manage' : 'studio'));
  state.labSubView = ['studio', 'queue', 'manage'].includes(requestedLabTab) ? requestedLabTab : 'studio';
  if (nextTab === 'lab-manager') nextTab = 'lab';
  state.requestedLabId = filters.lab_id || '';
  const { subject, chapter, topic } = selectedPath();
  state.tab = nextTab;

  const activeCollection = state.collectionId
    ? (state.taxonomy?.collections || []).find(c => String(c.id) === String(state.collectionId))
    : null;
  $('breadcrumb').textContent = activeCollection
    ? 'ชุดข้อสอบ 3PMock'
    : (topic ? subject.name_th + ' / ' + chapter.name_th : chapter ? subject.name_th : '3PSTEM');
  $('chapter').textContent = activeCollection
    ? activeCollection.title
    : (topic?.name_th || chapter?.name_th || subject?.name_th || ({
      overview: 'หน้าหลัก',
      chat: 'แชท AI Study Copilot',
      dashboard: 'แดชบอร์ด & Neural Graph',
      practice: 'ห้องฝึกโจทย์เต็มจอ',
      chapters: 'บทเรียน',
      notes: 'ชีทสรุป',
      'lab-manager': 'Lab Studio',
      lab: 'Lab Studio',
      questions: ({
        arena: 'นำเข้าโจทย์จาก PDF',
        papers: 'ชุดข้อสอบที่บันทึกไว้',
        sets: 'คลังโจทย์',
        bank: 'คลังโจทย์',
        freehand: 'โจทย์แสดงวิธีทำ / พิสูจน์',
        errors: 'ทบทวนข้อผิดพลาด (Error Drill)',
        archive: 'คลังโจทย์กลาง EN'
      })[state.questionSubView] || 'คลังโจทย์'
    })[state.tab] || '3PSTEM');
  $('add').disabled = false;

  const activeLabel = activeCollection?.title || (chapter ? `${subject.name_th} / ${chapter.name_th}` : (subject?.name_th || 'ทุกบท'));
  window.__stemCopilot?.setContext(state.target, activeLabel);

  const activeKey = state.collectionId
    ? ('col:' + state.collectionId)
    : (state.target.subtopic_id || state.target.chapter_id || state.target.subject_id || 'all');
  for (const entry of $('taxonomy').querySelectorAll('[data-target]')) {
    entry.setAttribute('aria-current', String(entry.dataset.target === activeKey));
  }
  $('study-chapter-actions').hidden = !chapter;
  $('workspace').classList.remove('is-drawer-open');
  const studyView = Boolean(chapter) && ['notes','lab','questions'].includes(state.tab);
  if (studyView || ['chat', 'dashboard', 'practice', 'lab', 'chapters', 'lab-manager'].includes(state.tab)) collapseStudyShelf();
  else {
    $('workspace').classList.remove('study-shelf-auto');
    $('sidebar-toggle').setAttribute('aria-expanded', String(
      !matchMedia('(max-width: 960px)').matches && !$('workspace').classList.contains('is-sidebar-collapsed')));
  }
  // Button Diet: floating 4-button bar moved to Home Bento 2x2 + Global Command Palette (⌘K)
  $('study-quick-actions').hidden = true;
  if (chapter && ['notes', 'lab', 'questions'].includes(state.tab)) {
    const labId = state.tab === 'lab' && state.requestedLabId;
    window.StemStudyHome.remember({
      ...state.target, kind: labId ? 'lab' : 'chapter', id: labId || chapter.id,
      label: (topic?.name_th || chapter.name_th) + (state.tab === 'lab' ? ' · Lab' : ''),
      view: state.tab
    });
  }
  reload().catch(error => { $('status').textContent = message(error); });
}

function openPracticeSetup(target = state.target, collectionId = state.collectionId) {
  choose(target, { collection_id: collectionId, subview: 'sets' }, 'questions');
}

let pendingPracticePayload = null;
let activePracticeCleanup = null;

window.__launchStemPracticeSet = payload => {
  pendingPracticePayload = payload || null;
  window.StemStudyHome.navigate('practice');
};

async function startQuickPractice(opts = {}) {
  const subId = opts.subtopic_id ?? state.target.subtopic_id ?? '';
  const chapId = opts.chapter_id ?? state.target.chapter_id ?? '';
  const subjRaw = opts.subject_id ?? state.target.subject_id ?? '';
  const subjId = chapId ? '' : subjRaw;
  const colId = opts.collection_id ?? state.collectionId ?? '';
  const count = Number(opts.count || 10);
  const statusEl = $('status');
  if (!window.StemFocusRunner?.launchSet) {
    choose({ subject_id: subjRaw, chapter_id: chapId, subtopic_id: subId }, { collection_id: colId, subview: 'sets' }, 'questions');
    return;
  }
  if (statusEl) statusEl.textContent = 'กำลังเตรียมชุดข้อสอบฝึกทำทันที...';
  const basePayload = {
    chapter_id: chapId,
    subject_id: subjId,
    subtopic_id: subId,
    collection_id: colId,
    contest_name: opts.contest_name || '',
    source_pool: opts.source_pool || 'curated',
    has_lab: opts.has_lab ? '1' : '',
    diff_min: opts.diff_min ?? null, diff_max: opts.diff_max ?? null,
    mode: opts.mode || '',
    error_drill: Boolean(opts.error_drill),
    count,
    runner_mode: opts.runner_mode || 'practice',
    title: opts.title || $('chapter')?.textContent || 'ชุดฝึกทำด่วน STEM',
    exclude_ids: Array.isArray(opts.exclude_ids) ? opts.exclude_ids : []
  };
  try {
    let res = await api('/sets/generate', requestOptions('POST', { ...basePayload, unsolved_only: opts.unsolved_only !== false }));
    if (!res.questions?.length && opts.unsolved_only !== false) {
      res = await api('/sets/generate', requestOptions('POST', { ...basePayload, unsolved_only: false }));
    }
    if (!res.questions?.length) {
      if (statusEl) statusEl.textContent = 'ยังไม่มีข้อสอบที่พร้อมทำในหมวดนี้ — เปิดหน้าจัดชุดหรือคลังกลางเพื่อดึงโจทย์';
      openPracticeSetup({ subject_id: subjRaw, chapter_id: chapId, subtopic_id: subId }, colId);
      return;
    }
    if (statusEl) statusEl.textContent = '';
    window.__launchStemPracticeSet({
      set: res.set,
      questions: res.questions,
      forceSplit: opts.forceSplit === true || Boolean(opts.has_lab),
      onNextSet: prevIds => startQuickPractice({ ...opts, exclude_ids: prevIds })
    });
  } catch (err) {
    if (statusEl) statusEl.textContent = message(err);
  }
}
window.__startStemPractice = startQuickPractice;

function openUncategorizedQueue() {
  state.target = {};
  state.search = '';
  state.mode = '';
  state.unsolved = false;
  state.uncategorized = true;
  state.questionId = '';
  state.collectionId = '';
  state.tab = 'questions';
  state.questionSubView = 'bank';
  $('tax-uncategorized')?.setAttribute('aria-pressed', 'true');
  $('breadcrumb').textContent = 'คลังข้อสอบรวม';
  $('chapter').textContent = 'โจทย์ที่ยังไม่จัดบท';
  for (const entry of $('taxonomy').querySelectorAll('[data-target]')) {
    entry.setAttribute('aria-current', 'false');
  }
  reload().catch(error => { $('status').textContent = message(error); });
}

function openTaxonomyDialog(title, fields, onSubmit) {
  const { dialog, body } = typeof drawer === 'function' ? drawer(title) : (() => {
    const d = document.createElement('dialog');
    const b = document.createElement('div');
    d.append(b);
    document.body.append(d);
    d.showModal();
    return { dialog: d, body: b };
  })();
  const form = document.createElement('form');
  const inputs = {};
  for (const f of fields) {
    const label = document.createElement('label');
    label.textContent = f.label;
    const inp = document.createElement('input');
    inp.type = f.type || 'text';
    inp.required = !!f.required;
    inp.value = f.value || '';
    inp.placeholder = f.placeholder || '';
    if (f.maxlength) inp.maxLength = f.maxlength;
    label.append(inp);
    form.append(label);
    inputs[f.name] = inp;
  }
  const err = document.createElement('p');
  err.className = 'field-error';
  err.hidden = true;
  const saveBtn = document.createElement('button');
  saveBtn.type = 'submit';
  saveBtn.className = 'primary';
  saveBtn.textContent = 'บันทึก';
  form.append(err, saveBtn);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    saveBtn.disabled = true;
    err.hidden = true;
    try {
      const payload = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
      await onSubmit(payload);
      dialog.close();
    } catch (error) {
      err.textContent = message(error);
      err.hidden = false;
    } finally {
      saveBtn.disabled = false;
    }
  });
  body.append(form);
}

const TAXONOMY_CACHE_KEY = '3pstem:taxonomy:v35';

function saveTaxonomyCache(taxonomy) {
  try {
    if (!taxonomy || !window.sessionStorage) return;
    window.sessionStorage.setItem(TAXONOMY_CACHE_KEY, JSON.stringify({ ts: Date.now(), taxonomy }));
  } catch {}
}

function loadTaxonomyCache(maxAgeMs = 5 * 60 * 1000) {
  try {
    if (!window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(TAXONOMY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.taxonomy || !Number.isFinite(parsed.ts)) return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    return parsed.taxonomy;
  } catch {
    return null;
  }
}

function applyTaxonomyUpdate(nextTaxonomy) {
  if (!nextTaxonomy) return;
  state.taxonomy = nextTaxonomy;
  saveTaxonomyCache(nextTaxonomy);
  buildTaxonomy();
  if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
  if (['overview', 'chapters'].includes(state.tab)) reload().catch(() => {});
  window.dispatchEvent(new CustomEvent('3pstem:data-changed', { detail: { taxonomy: nextTaxonomy } }));
}

function buildTaxonomy() {
  const nav = $('taxonomy');
  nav.replaceChildren();
  const dashMap = new Map();
  for (const ds of (state.dashboard?.subjects || [])) {
    dashMap.set(ds.id, ds);
    for (const dc of (ds.chapters || [])) dashMap.set(dc.id, dc);
  }
  const hasAnyContent = (state.taxonomy.subjects || []).some(s => (s.chapters || []).some(c => {
    const dc = dashMap.get(c.id) || {};
    return Boolean(c.has_content) || (c.question_count || 0) > 0 || (c.diagram_count || 0) > 0 || (dc.questions || 0) > 0 || (dc.notes || 0) > 0;
  }));
  const showAll = state.showEmptyTopics || state.taxonomyManageMode || !hasAnyContent;

  function entry(label, target, cls) {
    const item = button(label, () => choose(target, {}, target.chapter_id ? null : 'chapters'), cls);
    item.dataset.target = target.subtopic_id || target.chapter_id || target.subject_id || 'all';
    if (target.chapter_id && !target.subtopic_id) {
      const counts = document.createElement('span');
      counts.dataset.countTarget = target.chapter_id;
      counts.className = 'hub-count';
      const qCnt = (state.taxonomy.subjects || [])
        .flatMap(s => s.chapters || [])
        .find(c => c.id === target.chapter_id)?.question_count;
      if (qCnt != null && !state.dashboard) counts.textContent = String(qCnt);
      item.append(counts);
    }
    return item;
  }
  function miniBtn(label, cls, action) {
    const b = button(label, action, 'tax-mini-btn' + (cls ? ' ' + cls : ''));
    return b;
  }

  nav.append(entry('ทุกบท / ภาพรวม STEM', {}));
  for (const subject of state.taxonomy.subjects) {
    const visibleChapters = (subject.chapters || []).filter(chapter => {
      if (showAll || state.target.chapter_id === chapter.id) return true;
      const dc = dashMap.get(chapter.id) || {};
      return Boolean(chapter.has_content) || (chapter.question_count || 0) > 0 || (chapter.diagram_count || 0) > 0 || (dc.questions || 0) > 0 || (dc.notes || 0) > 0;
    });
    if (!showAll && !visibleChapters.length && state.target.subject_id !== subject.id) continue;

    const group = document.createElement('details');
    group.open = state.taxonomyManageMode || state.target.subject_id === subject.id || (!state.target.subject_id && visibleChapters.length > 0 && visibleChapters.length <= 12);
    const title = document.createElement('summary');
    const nameSpan = document.createElement('span');
    nameSpan.innerHTML = `<span class="dot-inline" style="background:${esc(subject.color || '#2dd4bf')}"></span>${esc(subject.name_th)}`;
    const counts = document.createElement('span');
    counts.dataset.countTarget = subject.id;
    counts.className = 'hub-count';
    if (subject.question_count != null && !state.dashboard) counts.textContent = String(subject.question_count);
    title.append(nameSpan, counts);
    group.append(title);

    if (state.taxonomyManageMode) {
      const sBar = node('div', '', 'tax-mini-tools');
      sBar.append(
        miniBtn('+ บท', '', () => openTaxonomyDialog(`เพิ่มบทใหม่ใน ${subject.name_th}`, [
          { name: 'name_th', label: 'ชื่อบท (ไทย)', required: true, maxlength: 160 },
          { name: 'name_en', label: 'ชื่อบท (อังกฤษ)', maxlength: 160 }
        ], async vals => {
          const out = await api('/taxonomy/chapters', requestOptions('POST', { subject_id: subject.id, ...vals }));
          applyTaxonomyUpdate(out.taxonomy);
        })),
        miniBtn('แก้ชื่อ', '', () => openTaxonomyDialog(`แก้ไขวิชา ${subject.name_th}`, [
          { name: 'name_th', label: 'ชื่อวิชา (ไทย)', value: subject.name_th, required: true, maxlength: 140 },
          { name: 'name_en', label: 'ชื่อวิชา (อังกฤษ)', value: subject.name_en, maxlength: 140 },
          { name: 'color', label: 'สีกลุ่มดาว', type: 'color', value: subject.color || '#2dd4bf' }
        ], async vals => {
          const out = await api('/taxonomy/subjects/' + encodeURIComponent(subject.id), requestOptions('PATCH', vals));
          applyTaxonomyUpdate(out.taxonomy);
        })),
        miniBtn('ลบ', 'is-danger', async () => {
          if (!window.confirm(`ลบวิชา "${subject.name_th}" หรือไม่? (โจทย์ทั้งหมดจะถูกย้ายไปที่คิว "ยังไม่จัดบท" อย่างปลอดภัย)`)) return;
          const out = await api('/taxonomy/subjects/' + encodeURIComponent(subject.id), { method: 'DELETE' });
          if (state.target.subject_id === subject.id) state.target = {};
          applyTaxonomyUpdate(out.taxonomy);
        })
      );
      group.append(sBar);
    }

    group.append(entry('ดูทุกบทในวิชานี้', { subject_id: subject.id }));
    for (const chapter of visibleChapters) {
      const chapterTarget = { subject_id: subject.id, chapter_id: chapter.id };
      const chBtn = entry(chapter.name_th, chapterTarget);
      const bktEntry = state.masteryByChapter?.get?.(String(chapter.id));
      if (bktEntry && window.StemMasteryUI?.renderMasteryMeter) {
        chBtn.append(window.StemMasteryUI.renderMasteryMeter(bktEntry, { compact: true }));
      }
      if (state.taxonomyManageMode) {
        const wrap = node('div', '', 'tax-row-wrap');
        const cTools = node('div', '', 'tax-mini-tools');
        cTools.append(
          miniBtn('แก้', '', () => openTaxonomyDialog(`แก้ไขบท ${chapter.name_th}`, [
            { name: 'name_th', label: 'ชื่อบท (ไทย)', value: chapter.name_th, required: true, maxlength: 160 },
            { name: 'name_en', label: 'ชื่อบท (อังกฤษ)', value: chapter.name_en, maxlength: 160 }
          ], async vals => {
            const out = await api('/taxonomy/chapters/' + encodeURIComponent(chapter.id), requestOptions('PATCH', vals));
            applyTaxonomyUpdate(out.taxonomy);
          })),
          miniBtn('ลบ', 'is-danger', async () => {
            if (!window.confirm(`ลบบท "${chapter.name_th}" หรือไม่? (โจทย์ในบทจะย้ายไปคิว "ยังไม่จัดบท")`)) return;
            const out = await api('/taxonomy/chapters/' + encodeURIComponent(chapter.id), { method: 'DELETE' });
            if (state.target.chapter_id === chapter.id) state.target = { subject_id: subject.id };
            applyTaxonomyUpdate(out.taxonomy);
          })
        );
        wrap.append(chBtn, cTools);
        group.append(wrap);
      } else {
        group.append(chBtn);
      }
      for (const topic of (chapter.subtopics || [])) {
        if (!showAll && (topic.question_count || 0) === 0 && state.target.subtopic_id !== topic.id) continue;
        const subLbl = (topic.question_count || 0) > 0 ? `${topic.name_th} (${topic.question_count})` : topic.name_th;
        group.append(entry(subLbl, { ...chapterTarget, subtopic_id: topic.id }, 'subtopic'));
      }
    }
    nav.append(group);
  }

  const collections = state.taxonomy.collections || [];
  if (collections.length) {
    const colGroup = document.createElement('details');
    colGroup.open = true;
    const colTitle = document.createElement('summary');
    const cSpan = document.createElement('span');
    cSpan.innerHTML = '<span class="dot-inline" style="background:#f59e0b"></span>ชุดข้อสอบ 3PMock & สนามสอบ';
    const cTotal = node('span', String(collections.length), 'hub-count');
    colTitle.append(cSpan, cTotal);
    colGroup.append(colTitle);
    for (const col of collections.slice(0, 20)) {
      const cBtn = button(col.title, () => choose({}, { collection_id: String(col.id), subview: 'sets' }, 'questions'));
      cBtn.dataset.target = 'col:' + col.id;
      const cBadge = node('span', `${col.question_count || 0}`, 'hub-count');
      cBtn.append(cBadge);
      colGroup.append(cBtn);
    }
    nav.append(colGroup);
  }

  const activeKey = state.collectionId
    ? ('col:' + state.collectionId)
    : (state.target.subtopic_id || state.target.chapter_id || state.target.subject_id || 'all');
  for (const entryEl of nav.querySelectorAll('[data-target]')) {
    entryEl.setAttribute('aria-current', String(entryEl.dataset.target === activeKey && !state.uncategorized));
  }
}

async function displayNotes(container, generation, before = '', signal = undefined) {
  let sk = null;
  if (!before && window.StemLoader) {
    sk = window.StemLoader.skeletonList(3, 'กำลังโหลดตำรา MathLaTeX…');
    container.append(sk);
  }
  const result = await api('/notes?' + params({ before }), signal ? { signal } : undefined);
  sk?.remove();
  if (generation !== state.generation) return;
  state.obsidian = result.obsidian_sync;
  if (!before && !result.items.length) {
    const empty = node('section', '', 'empty-studio-cta');
    empty.append(
      node('h2', state.target.chapter_id ? 'บทนี้ยังไม่มีตำรา MathLaTeX' : 'ยังไม่มีตำราในคลังล่าสุด'),
      node('p', 'อัปโหลด PDF โน้ตลายมือ สไลด์ผู้สอน หรือรูปโจทย์เพื่อให้ AI แปลงเป็นตำรา LaTeX สองบานควบคู่ต้นฉบับ', 'hint'),
      (() => {
        const bar = node('div', '', 'tools');
        bar.append(
          button('อัปโหลด PDF / ภาพลายมือ', () => $('add')?.click(), 'primary'),
          button('เปิดศูนย์นำเข้าคลัง', () => openImportCenter())
        );
        return bar;
      })()
    );
    container.append(empty);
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
  addNext(container, result.next_before, next => displayNotes(container, generation, next, signal));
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
  const tocSidebar = node('aside', '', 'note-toc-sidebar');
  tocSidebar.setAttribute('aria-label', 'สารบัญบทนี้');
  tocSidebar.append(node('h3', 'สารบัญบทนี้'));
  const tocList = document.createElement('ol');
  tocList.className = 'note-toc-list';
  article.querySelectorAll('section').forEach((sec, idx) => {
    sec.id = 'note-sec-' + idx;
    const h = sec.querySelector('h3');
    const a = document.createElement('a');
    a.className = 'note-toc-link';
    a.href = '#note-sec-' + idx;
    a.textContent = (idx + 1) + '. ' + (h?.textContent || 'หัวข้อ ' + (idx + 1));
    a.addEventListener('click', e => {
      e.preventDefault();
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const li = document.createElement('li');
    li.append(a);
    tocList.append(li);
  });
  tocSidebar.append(tocList);

  const floatBar = node('div', '', 'note-floating-bar');
  floatBar.append(
    button('กลับสารบัญตำรา', reload),
    button('ฝึกโจทย์บทนี้', () => choose(state.target, {}, 'questions'), 'primary'),
    button('พิมพ์ / PDF', () => window.print())
  );
  article.prepend(tools);
  article.append(floatBar);

  const stage = studio(note, article);
  const layout = node('div', '', 'note-reader-layout');
  layout.append(stage, tocSidebar);
  $('content').replaceChildren(layout);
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
async function launchSingleQuestion(q, extra = {}) {
  if (!window.StemFocusRunner || !q) return;
  let hydrated = { ...q };
  try {
    const reqs = [];
    if (!hydrated.answer_spec || !hydrated.canvas_preset) {
      reqs.push(api('/questions?question_id=' + encodeURIComponent(hydrated.id)).then(r => {
        if (Array.isArray(r?.items) && r.items[0]) hydrated = { ...r.items[0], ...hydrated, diagrams: hydrated.diagrams };
      }).catch(() => {}));
    }
    if (!Array.isArray(hydrated.diagrams) || extra.fromLabQueue) {
      const incSol = extra.fromLabQueue ? '?include_solution=1' : '';
      reqs.push(api('/questions/' + encodeURIComponent(hydrated.id) + '/diagrams' + incSol).then(r => {
        if (Array.isArray(r?.items)) hydrated.diagrams = r.items;
        hydrated.hidden_solution_diagrams = Number(r?.hidden_solution_diagrams || 0);
      }).catch(() => {}));
    }
    if (reqs.length) await Promise.all(reqs);
  } catch {}
  window.__launchStemPracticeSet({
    set: {
      title: extra.title || hydrated.stem_chapter_name || hydrated.title || `ข้อ #${hydrated.id}`,
      runner_mode: 'practice',
      include_solution_diagrams: Boolean(extra.fromLabQueue)
    },
    questions: [hydrated],
    practiceLab: extra.practiceLab,
    forceSplit: extra.forceSplit !== false
  });
}

function displayGlobalLab(container, signal) {
  StemDiagrams.disposeWithin(container);
  const activeTab = ['studio', 'queue', 'manage'].includes(state.labSubView) ? state.labSubView : 'studio';

  const tabBar = node('nav', '', 'lab-studio-tabs');
  tabBar.setAttribute('aria-label', 'แท็บย่อย Lab Studio');
  for (const [tid, lbl] of [
    ['studio', 'คลัง 3D & เครื่องมือ'],
    ['queue', 'คิวสร้าง Lab'],
    ['manage', 'จัดการ & กู้คืน Prebuild']
  ]) {
    const b = button(lbl, () => window.StemStudyHome.navigate('lab', {}, { tab: tid }), 'chip-btn');
    b.setAttribute('aria-pressed', String(activeTab === tid));
    tabBar.append(b);
  }
  const stageHost = node('div', '', '');
  container.replaceChildren(tabBar, stageHost);
  window.StemMotionUX?.bindSlidingIndicator?.(tabBar, 'button');

  if (activeTab === 'queue' && window.StemLabQueue) {
    window.StemLabQueue.render(stageHost, {
      target: state.target,
      api,
      requestOptions,
      message,
      taxonomy: state.taxonomy,
      openImport: typeof openImport === 'function' ? openImport : undefined,
      openPrompt: typeof openPrompt === 'function' ? openPrompt : undefined,
      onLaunchQuestion: q => launchSingleQuestion(q, { fromLabQueue: true, forceSplit: true }),
      onRefresh: () => refreshDashboard().catch(() => {})
    }).catch(err => {
      stageHost.replaceChildren(window.StemLoader
        ? window.StemLoader.errorCard(message(err), () => displayGlobalLab(container, signal))
        : node('p', message(err), 'hint'));
    });
    return;
  }

  if (activeTab === 'manage' && window.StemLabManager) {
    window.StemLabManager.render(stageHost, signal);
    return;
  }

  const registryHost = node('div', '', '');
  if (window.StemResourceStudio) {
    window.StemResourceStudio.mount(registryHost, {
      title: 'คลัง 3D, โมเลกุล, เครื่องมือโต้ตอบ & Notion',
      subject_id: state.target.subject_id || '',
      includeBuiltins: true,
      isAdmin: (typeof engineInfo !== 'undefined' && engineInfo) ? Boolean(engineInfo.is_admin) : (window.engineInfo ? Boolean(window.engineInfo.is_admin) : undefined)
    });
  }

  const starterSection = node('section', '', 'study-courses');
  starterSection.append(node('h2', 'ห้องทดลองจำลองตามรายวิชา (2D / 3D Starters)'));
  const switcher = node('div', '', 'lab-switcher-bar');
  const quickLabs = [
    ['', 'ทุกห้องทดลอง'],
    ['surface_3d', 'พื้นผิวสามมิติ'],
    ['circuit_sim', 'วงจรไฟฟ้ากระแสตรง'],
    ['optics_wave', 'คลื่นและแสง'],
    ['pathway_canvas', 'วิถีเมแทบอลิซึม']
  ];
  for (const [rendererKey, lbl] of quickLabs) {
    const chip = button(lbl, () => {
      state.labRendererFilter = rendererKey;
      displayGlobalLab(container, signal);
    }, 'chip-btn');
    chip.setAttribute('aria-pressed', String((state.labRendererFilter || '') === rendererKey));
    switcher.append(chip);
  }

  const filterBar = node('div', '', 'chip-row');
  const subjectChoices = [['', 'ทุกวิชา'], ['math', 'คณิตศาสตร์'], ['physics', 'ฟิสิกส์'], ['chemistry', 'เคมี'], ['biology', 'ชีววิทยา']];
  for (const [sid, lbl] of subjectChoices) {
    const chip = button(lbl, () => {
      state.labSubjectFilter = sid;
      displayGlobalLab(container, signal);
    }, 'chip-btn');
    chip.setAttribute('aria-pressed', String(state.labSubjectFilter === sid));
    filterBar.append(chip);
  }

  let labs = window.StemStarterLabs ? window.StemStarterLabs.forSubject(state.labSubjectFilter) : [];
  if (state.labRendererFilter) {
    labs = labs.filter(l => l.renderer === state.labRendererFilter);
  }
  const labGrid = node('div', '', 'hub-lab');
  const renderLabCard = lab => {
    const card = node('article', '', 'chapter-card');
    if (lab.question_title) {
      const meta = node('div', '', 'tools');
      const chLabel = window.StemFocusRunner?.formatChapterLabel?.(lab.chapter_id, state.taxonomy) || lab.chapter_id;
      meta.append(node('span', chLabel, 'pill-tag is-subtle'), node('span', lab.question_title, 'hint'));
      card.append(meta);
    }
    StemDiagrams.append(card, lab, { revealed: true, eager: !lab.builtin_3d, viewport: true });
    return card;
  };
  if (window.StemLoader?.mountChunkedList) {
    window.StemLoader.mountChunkedList(labGrid, labs, renderLabCard, {
      initial: 3,
      step: 3,
      autoLoad: true,
      emptyText: 'ไม่มี Lab ที่ตรงกับตัวกรองนี้'
    });
  } else {
    if (!labs.length) labGrid.append(node('p', 'ไม่มี Lab ที่ตรงกับตัวกรองนี้', 'hint'));
    for (const lab of labs) labGrid.append(renderLabCard(lab));
  }

  starterSection.append(switcher, filterBar, labGrid);
  stageHost.replaceChildren(registryHost, starterSection);
}

async function displayQuestions(container, generation, before = '', signal = undefined) {
  if (state.uncategorized && !before) {
    const bar = node('div', '', 'lab-switcher-bar');
    bar.append(
      node('span', 'กำลังแสดงโจทย์ที่ยังไม่จัดบทใน 3PMock / Bulk Import', 'pill-tag'),
      button('ซิงก์เข้าสารบัญอัตโนมัติ', () => window.StemImportCenter ? openImportCenter('sync') : $('hub-import')?.click(), 'primary'),
      button('ล้างตัวกรอง', () => choose({}, {}, 'questions'))
    );
    container.append(bar);
  }
  if (state.collectionId && !before) {
    const colObj = (state.taxonomy?.collections || []).find(c => String(c.id) === String(state.collectionId));
    const bar = node('div', '', 'lab-switcher-bar');
    bar.append(
      node('span', `ชุดข้อสอบ 3PMock: ${colObj?.title || ('#' + state.collectionId)}`, 'pill-tag'),
      button('เริ่มฝึกทำชุดนี้ทันที', () => startQuickPractice({ collection_id: state.collectionId }), 'primary'),
      button('ล้างตัวกรอง', () => choose({}, {}, 'questions'))
    );
    container.append(bar);
  }
  let sk = null;
  if (!before && window.StemLoader) {
    sk = window.StemLoader.skeletonCards(4, { label: 'กำลังดึงโจทย์จากคลัง…' });
    container.append(sk);
  }
  const result = await api('/questions?' + params({
    q: state.search, mode: state.mode, source_pool: state.questionId ? 'all' : 'curated', has_lab: state.archiveLab ? '1' : '', source_id: state.source,
    difficulty_id: state.difficulty,
    diff_min: state.diffMin, diff_max: state.diffMax,
    collection_id: state.collectionId,
    unsolved: state.unsolved ? '1' : '',
    uncategorized: state.uncategorized ? '1' : '',
    question_id: state.questionId, before
  }), signal ? { signal } : undefined);
  sk?.remove();
  if (generation !== state.generation) return;
  const list = document.createElement('ol');
  list.className = 'question-list';
  const totalInChunk = result.items.length;
  result.items.forEach((q, qIndex) => {
    const row = document.createElement('li');
    const meta = node('div', '', 'question-meta');
    meta.append(
      node('span', `ข้อที่ ${qIndex + 1} / ${totalInChunk}`, 'pill-tag tabular-num'),
      node('span', `Q#${q.id}`, 'pill-tag is-subtle tabular-num')
    );
    const attemptStatus = q.attempt_status || 'unattempted';
    const attemptLabel = attemptStatus === 'correct' ? 'ทำถูกแล้ว' : (attemptStatus === 'wrong' ? 'เคยผิด' : 'ยังไม่ทำ');
    const attemptClass = attemptStatus === 'correct' ? 'is-correct' : (attemptStatus === 'wrong' ? 'is-wrong' : 'is-unattempted');
    meta.append(node('span', attemptLabel, `attempt-badge ${attemptClass}`));
    meta.append(node('span', modeLabels[q.stem_format || q.response_mode] || q.response_mode || 'ทั่วไป', 'pill-tag is-subtle'));
    const diffBadge = window.StemExamArena?.renderDifficultyBadge?.(q.difficulty_score);
    if (diffBadge) meta.append(diffBadge);
    if (q.contest_name) meta.append(node('span', q.contest_name, 'pill-tag is-subtle'));
    if (q.canvas_preset && q.canvas_preset !== 'blank') meta.append(node('span', q.canvas_preset, 'pill-tag is-subtle'));
    if (q.lab_queue_status === 'has_lab' || q.has_lab) {
      meta.append(node('span', Number(q.diagram_count || 0) > 0 ? 'Lab ประจำข้อ' : 'มี Dual-Mode Lab', 'pill-tag is-accent'));
    } else if (q.lab_queue_status === 'queued' || q.in_lab_queue) {
      meta.append(node('span', 'อยู่ในคิวแล้ว', 'pill-tag is-subtle'));
    } else if (q.diagram_count) {
      meta.append(node('span', `${q.diagram_count} แผนภาพ`, 'pill-tag is-subtle tabular-num'));
    }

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
    rowTools.append(button(q.has_lab ? 'เปิดคู่กับ Lab' : 'ฝึกข้อนี้', () => launchSingleQuestion(q, { forceSplit: Boolean(q.has_lab) })));
    const qQueueBtn = document.createElement('button');
    if (window.StemLabQueueSync?.bindButton) {
      window.StemLabQueueSync.bindButton(qQueueBtn, q, {
        api,
        requestOptions,
        idleLabel: '+ ส่งเข้าคิว Lab',
        onOpenLab: () => launchSingleQuestion(q, { forceSplit: true }),
        onError: err => { $('status').textContent = message(err); },
        toast: msg => window.StemStudyHome.toast(msg)
      });
    } else {
      qQueueBtn.type = 'button';
      qQueueBtn.textContent = '+ ส่งเข้าคิว Lab';
      qQueueBtn.addEventListener('click', () => {
        api('/lab-queue/enqueue', requestOptions('POST', { question_id: q.id }))
          .then(() => window.StemStudyHome.toast('เพิ่มเข้าคิวสร้าง Lab แล้ว'))
          .catch(err => { $('status').textContent = message(err); });
      });
    }
    rowTools.append(qQueueBtn);
    if (q.stem_chapter_id) {
      rowTools.append(button('สร้าง Lab ด้วย AI (สร้างโมเดล)', () => openPrompt(q, 'interactive_model')));
      rowTools.append(button('นำเข้า HTML Widget', () => openImport({ kind: 'diagram', question_id: q.id })));
    }
    if (rowTools.children.length) row.append(rowTools);
    list.append(row);
  });
  if (!result.items.length && !before) list.textContent = 'ยังไม่พบโจทย์ในหมวดนี้';
  container.append(list);
  addNext(container, result.next_before, next => displayQuestions(container, generation, next, signal));
}

let activeViewAbort = null;
let activeLearnHub = null;
let activeLabStudio = null;
let activeGalaxy = null;
let activePracticeWorkbench = null;
let lastPrimaryRoute = null;

async function reload() {
  const generation = ++state.generation;
  activeViewAbort?.abort?.();
  activeLearnHub?.unmount?.(); activeLearnHub = null;
  activeLabStudio?.unmount?.(); activeLabStudio = null;
  activeGalaxy?.destroy?.(); activeGalaxy = null;
  activePracticeWorkbench?.unmount?.(); activePracticeWorkbench = null;
  if (activePracticeCleanup) {
    try { activePracticeCleanup(); } catch {}
    activePracticeCleanup = null;
  }
  StemDiagrams.disposeWithin($('content'));
  activeViewAbort = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = activeViewAbort?.signal;

  const content = $('content');
  const dashboard = $('hub-dashboard');
  const wbHome = $('workbench-home');
  $('status').textContent = '';

  const primaryRoute = state.tab === 'overview' ? 'overview'
    : state.tab === 'chat' ? 'chat'
    : state.tab === 'dashboard' ? 'dashboard'
    : state.tab === 'practice' ? 'practice'
    : (state.tab === 'lab' && !state.target.chapter_id) ? 'lab'
    : (state.tab === 'questions' && !state.target.chapter_id) ? 'questions'
    : 'chapters';
  const isRouteChange = lastPrimaryRoute !== null && lastPrimaryRoute !== primaryRoute;
  lastPrimaryRoute = primaryRoute;

  const runRender = async () => {
  content.replaceChildren();
  syncTabs();

  const isOverview = state.tab === 'overview';
  document.body.classList.toggle('is-overview', isOverview);
  document.body.classList.toggle('is-dashboard-page', state.tab === 'dashboard');
  document.body.classList.toggle('is-practice-page', state.tab === 'practice');
  document.body.classList.toggle('is-chat-page', state.tab === 'chat');
  document.body.classList.toggle('is-lab-page', state.tab === 'lab');
  document.body.classList.toggle('is-graph-page', state.tab === 'chapters' || state.tab === 'dashboard');
  window.__stemTarget = state.target;
  dashboard.hidden = true;
  wbHome.hidden = true;
  if (state.tab !== 'notes') $('uploads').hidden = true;

  try {
    if (isOverview) {
      activeLearnHub = window.StemLearnHub.mount(content, window.StemStore, {
        api, requestOptions, message, taxonomy: state.taxonomy,
        startPractice: startQuickPractice,
        resume: async () => {
          const saved = window.StemFocusRunner.loadPracticeSession?.();
          if (saved?.questions?.length) return window.StemStudyHome.navigate('practice');
          const entry = window.StemStore.state.summary?.resume;
          if (entry?.kind === 'question' && entry.id) {
            const result = await api('/questions?question_id=' + encodeURIComponent(entry.id));
            if (result.items?.length) return launchSingleQuestion(result.items[0]);
          }
          if (entry?.kind === 'lab') return window.StemStudyHome.navigate('lab', { chapter_id: entry.chapter_id }, { lab_id: entry.id });
          if (entry?.chapter_id) return window.StemStudyHome.navigate('notes', { chapter_id: entry.chapter_id });
          window.StemStudyHome.navigate('questions', {}, { subview: 'sets' });
        },
        navigate: (ws, p) => window.StemStore.actions.navigate(ws, p),
        openNotes: target => choose(target, {}, 'notes')
      });
    } else if (state.tab === 'chat' && window.StemChatStudio) {
      const initialPrompt = state.prompt || '';
      state.prompt = '';
      await window.StemChatStudio.render(content, {
        api,
        requestOptions,
        message,
        target: state.target,
        initialChapterId: state.target?.chapter_id || '',
        initialPrompt,
        questionId: state.questionId,
        taxonomy: state.taxonomy,
        onStartPractice: opts => startQuickPractice(opts),
        onNavigate: (view, target, filters) => window.StemStudyHome.navigate(view, target, filters)
      });
    } else if (state.tab === 'dashboard' && window.StemDashboardView) {
      await window.StemDashboardView.render(content, {
        api,
        requestOptions,
        message,
        taxonomy: state.taxonomy,
        dashboard: state.dashboard,
        activeTarget: state.target,
        onSelectChapter: (target, tab) => choose(target, {}, tab),
        onSelectCollection: colId => choose({}, { collection_id: String(colId), subview: 'sets' }, 'questions'),
        onOpenTab: tab => window.StemStudyHome.navigate(tab),
        onOpenCopilot: (target, label) => window.StemStudyHome.navigate('chat', target || {}, label ? { prompt: `ช่วยสรุปและติวบท ${label}` } : {}),
        onOpenCandidates: subjId => choose(subjId ? { subject_id: subjId } : {}, { subview: 'bank' }, 'questions'),
        onTaxonomyUpdate: applyTaxonomyUpdate,
        onStartPractice: opts => startQuickPractice(opts),
        onNavigate: (view, target, filters) => window.StemStudyHome.navigate(view, target, filters)
      });
    } else if (state.tab === 'practice' && window.StemFocusRunner) {
      let payload = pendingPracticePayload;
      pendingPracticePayload = null;
      let initialState = null;

      if (!payload && (state.questionId || state.collectionId || state.target.chapter_id || state.target.subject_id)) {
        if (state.questionId) {
          const qRes = await api('/questions?question_id=' + encodeURIComponent(state.questionId));
          if (qRes?.items?.length) {
            payload = {
              set: { title: qRes.items[0].title || `ข้อ #${state.questionId}`, runner_mode: 'practice' },
              questions: [qRes.items[0]],
              forceSplit: Boolean(qRes.items[0].has_lab)
            };
          }
        } else {
          const genRes = await api('/sets/generate', requestOptions('POST', {
            chapter_id: state.target.chapter_id || '',
            subject_id: state.target.chapter_id ? '' : (state.target.subject_id || ''),
            collection_id: state.collectionId || '',
            mode: state.practiceMode || '',
            count: 10,
            runner_mode: 'practice',
            source_pool: 'curated',
            unsolved_only: false
          }));
          if (genRes?.questions?.length) {
            payload = { set: genRes.set, questions: genRes.questions, forceSplit: false };
          }
        }
      }

      if (!payload) {
        const saved = window.StemFocusRunner.loadPracticeSession?.();
        if (saved && Array.isArray(saved.questions) && saved.questions.length) {
          payload = { set: saved.set || {}, questions: saved.questions, forceSplit: Boolean(saved.forceSplit) };
          initialState = saved;
        }
      }

      if (generation !== state.generation) return;

      if (payload && Array.isArray(payload.questions) && payload.questions.length) {
        const handle = window.StemFocusRunner.launchSet({
          set: payload.set || {},
          questions: payload.questions,
          practiceLab: payload.practiceLab,
          forceSplit: Boolean(payload.forceSplit),
          initialState,
          mountContainer: content,
          onExit: () => window.StemStudyHome.navigate('questions', {}, { subview: 'sets' }),
          api,
          requestOptions,
          message,
          openPrompt: typeof openPrompt === 'function' ? openPrompt : undefined,
          openImport: typeof openImport === 'function' ? openImport : undefined,
          onNextSet: payload.onNextSet,
          onDone: () => {
            if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
            window.dispatchEvent(new CustomEvent('3pstem:data-changed', { detail: { source: 'practice' } }));
            window.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'practice' } }));
          }
        });
        activePracticeCleanup = handle?.dispose || null;
      } else {
        const empty = node('section', '', 'empty-studio-cta');
        empty.append(
          node('h2', 'ยังไม่มีชุดข้อสอบที่เปิดค้างไว้'),
          node('p', 'เลือกชุดฝึกจากคลังข้อสอบ หรือกดเริ่มฝึก 10 ข้ออัจฉริยะเพื่อเข้าสู่ห้องฝึกเต็มจอทันที', 'hint')
        );
        const bar = node('div', '', 'tools');
        bar.append(
          button('เริ่มฝึกด่วน 10 ข้อ', () => startQuickPractice({ count: 10, title: 'ชุดฝึกด่วน STEM' }), 'primary'),
          button('เลือกชุดข้อสอบในคลัง', () => window.StemStudyHome.navigate('questions', {}, { subview: 'sets' })),
          button('เปิดแดชบอร์ด & Neural Graph', () => window.StemStudyHome.navigate('dashboard'))
        );
        empty.append(bar);
        content.append(empty);
      }
    } else if (state.tab === 'chapters') {
      activeGalaxy = window.StemGalaxy.mount(content, {
        api, requestOptions, message, taxonomy: state.taxonomy, dashboard: state.dashboard,
        activeTarget: state.target, defaultMode: 'neural',
        onSelectChapter: (target, tab) => choose(target, {}, tab),
        onSelectCollection: colId => choose({}, { collection_id: String(colId), subview: 'sets' }, 'questions'),
        onOpenTab: tab => window.StemStudyHome.navigate(tab),
        onOpenCopilot: (target, label) => window.StemStore.actions.openCopilot({ target, label }),
        onOpenCandidates: subjId => choose({ subject_id: subjId }, { subview: 'bank' }, 'questions'),
        onTaxonomyUpdate: applyTaxonomyUpdate, onStartPractice: opts => startQuickPractice(opts)
      });
    } else if (state.tab === 'lab-manager') {
      window.StemLabManager.render(content,signal);
    } else if (state.tab === 'notes') {
      refreshUploads().catch(() => {});
      const sheetHost = node('div');
      const existingHost = node('div');
      content.append(sheetHost, existingHost);
      if (state.target.chapter_id) {
        const chapter = state.target.chapter_id;
        sheetHost.append(button('อ่าน PDF คู่กับ Lab', () => openChapterPdfPair(chapter),'primary'));
        window.StemSheets.notes(sheetHost, chapter, api, signal, state.target.subtopic_id);
      }
      if (state.target.chapter_id && typeof loadChapterPanel === 'function') {
        const linked = node('div', '', 'tools');
        await Promise.all([
          displayNotes(existingHost, generation, '', signal).catch(err => {
            if (err?.name !== 'AbortError' && generation === state.generation) {
              existingHost.replaceChildren(window.StemLoader
                ? window.StemLoader.errorCard(message(err) || 'ยังโหลดตำราล่าสุดไม่ได้', () => reload())
                : node('p', 'ยังโหลดตำราล่าสุดไม่ได้', 'hint'));
            }
          }),
          loadChapterPanel(linked, generation, 'notes').catch(() => {})
        ]);
        if (generation === state.generation && linked.children.length) content.append(linked);
      } else {
        await displayNotes(existingHost, generation, '', signal).catch(err => {
          if (err?.name !== 'AbortError' && generation === state.generation) {
            existingHost.replaceChildren(window.StemLoader
              ? window.StemLoader.errorCard(message(err) || 'ยังโหลดตำราล่าสุดไม่ได้', () => reload())
              : node('p', 'ยังโหลดตำราล่าสุดไม่ได้', 'hint'));
          }
        });
      }
    } else if (state.tab === 'lab') {
      if (state.labSubView === 'queue' || state.labSubView === 'manage') {
        displayGlobalLab(content, signal);
      } else {
        activeLabStudio = window.StemLabStudio.mount(content, window.StemStore, {
          api, requestOptions, message, taxonomy: state.taxonomy, target: state.target,
          requestedLabId: state.requestedLabId,
          labContext: item => labContext(item, { subject_id: item.subject_id, chapter_id: item.chapter_id }),
          scope: state.target.subject_id && !window.StemLabStudio.isCoreStemSubject(state.target.subject_id) ? 'all' : 'stem'
        });
      }
    } else if (state.tab === 'questions') {
      const renderLegacySubview = async (bankHost, requestedView, subSignal) => {
        const signal = subSignal || activeViewAbort?.signal;
      if (state.questionSubView === 'errors') {
        const errBox = node('section', '', 'callout is-warning');
        errBox.append(
          node('h2', 'ทบทวนข้อผิดพลาด & ศูนย์ตกผลึก'),
          node('p', 'ดึงเฉพาะข้อที่คุณเคยตอบผิดมาฝึกซ้ำแบบเต็มจอ หรือเปิดศูนย์ตกผลึกเพื่อทบทวนตามตาราง FSRS-6', 'hint')
        );
        const bar = node('div', '', 'tools');
        bar.append(
          button('เริ่มซ่อมข้อผิดพลาดใน /practice', () => startQuickPractice({ error_drill: true, count: 10, title: 'ซ่อมข้อผิดพลาด (Error Drill)' }), 'primary')
        );
        const extLink = document.createElement('a');
        extLink.className = 'button';
        extLink.href = 'https://mock.tpwork.site/crystallization';
        extLink.target = '_blank';
        extLink.rel = 'noopener noreferrer';
        extLink.textContent = 'เปิดศูนย์ตกผลึกเต็มระบบ';
        bar.append(extLink);
        errBox.append(bar);
        bankHost.append(errBox);
      } else if (state.questionSubView === 'sets' && !state.questionId && !state.uncategorized && window.StemFocusRunner) {
        const setsHost = node('div', '', '');
        bankHost.append(setsHost);
        await window.StemFocusRunner.renderSetsHub(setsHost, {
          target: { ...state.target, collection_id: state.collectionId },
          api,
          requestOptions,
          message,
          taxonomy: state.taxonomy,
          openPrompt: typeof openPrompt === 'function' ? openPrompt : undefined,
          openImport: typeof openImport === 'function' ? openImport : undefined,
          onRefresh: () => {
            refreshDashboard().catch(() => {});
            window.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'sets' } }));
          }
        });
      } else if (state.questionSubView === 'papers' && window.StemMockPaper) {
        const paperHost = node('div', '', '');
        bankHost.append(paperHost);
        await window.StemMockPaper.renderList(paperHost, {
          target: state.target,
          api,
          requestOptions,
          message,
          taxonomy: state.taxonomy,
          onRefresh: () => refreshDashboard().catch(() => {})
        });
      } else if (state.questionSubView === 'arena' && window.StemExamArena) {
        const arenaHost = node('div', '', '');
        bankHost.append(arenaHost);
        await window.StemExamArena.renderArena(arenaHost, {
          api,
          requestOptions,
          message,
          taxonomy: state.taxonomy,
          onPracticeQuestion: q => {
            state.questionSubView = 'bank';
            choose(q.stem_chapter_id ? { subject_id: q.canonical_subject || q.stem_subject_id || q.stem_chapter_id.split('.')[0], chapter_id: q.stem_chapter_id } : {}, { question_id: String(q.id), subview: 'bank' }, 'questions');
          },
          onRefresh: () => {
            refreshDashboard().catch(() => {});
            window.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'arena' } }));
          }
        });
      } else if (state.questionSubView === 'archive' && window.StemExamArena) {
        const archHost = node('div', '', '');
        bankHost.append(archHost);
        await window.StemExamArena.renderArchive(archHost, {
          api,
          requestOptions,
          message,
          taxonomy: state.taxonomy,
          initialQuery: state.search,
          initialHasLab: state.archiveLab,
          signal,
          onLaunchQuestion: (q, forceSplit) => launchSingleQuestion(q, { forceSplit }),
          onPromoted: () => {
            refreshDashboard().catch(() => {});
            window.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'archive-promote' } }));
          }
        });
      } else {
        if (state.questionSubView === 'freehand' && !state.mode) {
          state.mode = 'freehand';
        }
        // Button Diet: 1 compact toolbar row + Native <dialog> Advanced Filters Drawer
        const form = document.createElement('form');
        form.className = 'kl-bank-toolbar';
        const qIn = document.createElement('input');
        qIn.type = 'search';
        qIn.name = 'q';
        qIn.placeholder = 'ค้นหาโจทย์ในคลัง…';
        qIn.setAttribute('aria-label', 'ค้นหาโจทย์');
        qIn.value = state.search;

        const diffQuick = document.createElement('select');
        diffQuick.name = 'difficulty';
        diffQuick.setAttribute('aria-label', 'ระดับความยาก');
        diffQuick.append(new Option('ทุกระดับความยาก', ''));
        for (const item of (state.taxonomy.difficulties || [])) diffQuick.append(new Option(item.name_th, item.id));
        diffQuick.value = state.difficulty;

        const submitBtn = node('button', 'ค้นหา', 'primary');
        submitBtn.type = 'submit';

        const activeAdvCount = [state.mode, state.source, state.diffMin || state.diffMax, state.unsolved ? '1' : ''].filter(Boolean).length;
        const advBtn = node('button', '', 'chip-btn');
        advBtn.type = 'button';
        advBtn.append(document.createTextNode('ตัวกรองเพิ่มเติม'));
        if (activeAdvCount > 0) advBtn.append(node('span', String(activeAdvCount), 'kl-filter-badge'));

        const openFilterDrawer = () => {
          const dlg = document.createElement('dialog');
          dlg.className = 'kl-filter-drawer';
          dlg.setAttribute('aria-label', 'ตัวกรองเพิ่มเติมคลังโจทย์');
          const dHead = node('div', '', 'kl-drawer-head');
          dHead.append(node('h2', 'ตัวกรองเพิ่มเติม'));
          const closeD = button('ปิด', () => {
            window.StemMotionUX?.closeModalMotion ? window.StemMotionUX.closeModalMotion(dlg, 'drawer', advBtn) : dlg.close();
          }, 'btn-quiet');
          dHead.append(closeD);

          const dBody = node('div', '', 'kl-drawer-body');
          const modeSel = document.createElement('select');
          modeSel.append(new Option('ทุกรูปแบบ', ''), ...Object.entries(modeLabels).map(([id, label]) => new Option(label, id)));
          modeSel.value = state.mode;
          const modeLbl = document.createElement('label');
          modeLbl.textContent = 'รูปแบบโจทย์';
          modeLbl.append(modeSel);

          const srcSel = document.createElement('select');
          srcSel.append(new Option('ทุกแหล่งข้อสอบ', ''), ...(state.taxonomy.sources || []).map(item => new Option(item.name, item.id)));
          srcSel.value = state.source;
          const srcLbl = document.createElement('label');
          srcLbl.textContent = 'แหล่งที่มา';
          srcLbl.append(srcSel);

          let draftMin = state.diffMin;
          let draftMax = state.diffMax;
          const diffTiers = [
            ['', '', 'ทุกช่วงคะแนน'],
            ['1.0', '3.5', '1.0–3.5 พื้นฐาน'],
            ['3.6', '5.5', '3.6–5.5 มาตรฐาน'],
            ['5.6', '7.5', '5.6–7.5 แข่งขัน / สมาคม'],
            ['7.6', '9.0', '7.6–9.0 สอวน. / AIME'],
            ['9.1', '10.0', '9.1–10.0 TMO / IMO']
          ];
          const tierWrap = node('div', '', 'diff-tier-bar');
          for (const [dMin, dMax, lbl] of diffTiers) {
            const ch = button(lbl, () => {
              draftMin = dMin;
              draftMax = dMax;
              tierWrap.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
              ch.setAttribute('aria-pressed', 'true');
            }, 'chip-btn');
            ch.setAttribute('aria-pressed', String(draftMin === dMin && draftMax === dMax));
            tierWrap.append(ch);
          }
          const tierLbl = node('div', '');
          tierLbl.append(node('p', 'ช่วงคะแนนความยาก', 'hint'), tierWrap);

          const unsolChk = document.createElement('input');
          unsolChk.type = 'checkbox';
          unsolChk.checked = state.unsolved;
          const unsolLbl = node('label', '', 'inline-check');
          unsolLbl.append(unsolChk, document.createTextNode('เฉพาะข้อที่ยังไม่เคยตอบถูก'));

          dBody.append(modeLbl, srcLbl, tierLbl, unsolLbl);

          const dFoot = node('div', '', 'kl-drawer-foot');
          const resetBtn = button('ล้างตัวกรอง', () => {
            state.mode = '';
            state.source = '';
            state.diffMin = '';
            state.diffMax = '';
            state.unsolved = false;
            dlg.close();
            reload().catch(error => { $('status').textContent = message(error); });
          }, 'btn-quiet');
          const applyBtn = button('ใช้ตัวกรอง', () => {
            state.questionId = '';
            state.mode = modeSel.value;
            state.source = srcSel.value;
            state.diffMin = draftMin;
            state.diffMax = draftMax;
            state.unsolved = unsolChk.checked;
            dlg.close();
            reload().catch(error => { $('status').textContent = message(error); });
          }, 'primary');
          dFoot.append(resetBtn, applyBtn);
          dlg.append(dHead, dBody, dFoot);
          document.body.append(dlg);
          dlg.addEventListener('close', () => { dlg.remove(); advBtn.focus(); }, { once: true });
          dlg.addEventListener('cancel', ev => {
            ev.preventDefault();
            window.StemMotionUX?.closeModalMotion ? window.StemMotionUX.closeModalMotion(dlg, 'drawer', advBtn) : dlg.close();
          });
          if (window.StemMotionUX?.openModalMotion) window.StemMotionUX.openModalMotion(dlg, 'drawer', advBtn);
          else dlg.showModal();
        };
        advBtn.addEventListener('click', openFilterDrawer);

        form.append(qIn, diffQuick, submitBtn, advBtn);
        form.addEventListener('submit', event => {
          event.preventDefault();
          state.questionId = '';
          state.search = qIn.value.trim();
          state.difficulty = diffQuick.value;
          reload().catch(error => { $('status').textContent = message(error); });
        });
        diffQuick.addEventListener('change', () => {
          state.questionId = '';
          state.difficulty = diffQuick.value;
          reload().catch(error => { $('status').textContent = message(error); });
        });

        const hasQuestionFilters = Boolean(state.search || state.mode || state.source || state.difficulty ||
          state.diffMin || state.diffMax || state.unsolved);
        if (window.StemFocusRunner && !state.uncategorized && !state.questionId &&
          (!state.target.chapter_id || hasQuestionFilters)) {
          const launchFilteredBtn = button('เริ่มทำทีละข้อ (10 ข้อ)', async self => {
            self.disabled = true;
            try {
              const res = await api('/sets/generate', requestOptions('POST', {
                ...state.target,
                q: state.search,
                source_pool: 'curated',
                has_lab: state.archiveLab ? '1' : '',
                collection_id: state.collectionId,
                mode: state.mode,
                source_id: state.source,
                difficulty_id: state.difficulty,
                diff_min: state.diffMin || null,
                diff_max: state.diffMax || null,
                unsolved_only: state.unsolved,
                count: 10,
                runner_mode: 'practice'
              }));
              if (res.questions?.length) {
                window.__launchStemPracticeSet({
                  set: res.set,
                  questions: res.questions
                });
              } else {
                $('status').textContent = 'ไม่พบข้อสอบที่ตรงกับตัวกรอง';
              }
            } finally {
              self.disabled = false;
            }
          }, state.target.chapter_id ? 'launch-filtered-practice' : 'primary');
          form.append(launchFilteredBtn);
        }

        if (state.questionSubView === 'bank' && !state.target.chapter_id) {
          form.append(button('+ สร้างโจทย์', () => openCreate(), 'btn-quiet'));
        }
        bankHost.append(form);
        if (state.target.chapter_id && typeof openCandidates === 'function') bankHost.append(button('นำโจทย์ที่ยังไม่เข้าบทมาจัดหมวด', () => openCandidates()));
        if (state.questionId) bankHost.append(button('กลับไปดูโจทย์ทั้งหมด', () => { state.questionId = ''; return reload(); }));
        await displayQuestions(bankHost, generation, '', signal);
      }
      };
      if (window.StemPracticeWorkbench?.mount && !state.questionId && !state.uncategorized && !(state.collectionId && state.questionSubView === 'sets')) {
        activePracticeWorkbench = window.StemPracticeWorkbench.mount(content, window.StemStore, {
          api, requestOptions, message, taxonomy: state.taxonomy, target: state.target,
          subview: state.questionSubView, collectionId: state.collectionId, search: state.search,
          archiveLab: state.archiveLab, startPractice: startQuickPractice, launchSingleQuestion,
          openPrompt: typeof openPrompt === 'function' ? openPrompt : undefined,
          openImport: typeof openImport === 'function' ? openImport : undefined,
          onRefresh: () => refreshDashboard().catch(() => {}),
          onNavigateSubview: view => window.StemStudyHome.navigate('questions', {}, { subview: view }),
          renderSubview: renderLegacySubview
        });
      } else {
        // Preserve scoped bank and collection deep links.
        const mounted = window.StemBankView?.mountShell(content, {
          api, activeSubView: state.questionSubView,
          onSelectSubView: view => window.StemStudyHome.navigate('questions', {}, { subview: view })
        });
        await renderLegacySubview(mounted?.subHost || content, state.questionSubView, signal);
      }
    }
    if (generation === state.generation) $('status').textContent = '';
  } catch (err) {
    if (err?.name === 'AbortError' || generation !== state.generation) return;
    $('status').textContent = message(err);
    content.replaceChildren(window.StemLoader ? window.StemLoader.errorCard(message(err), () => reload()) : node('p', message(err), 'hint'));
  }
  };

  if (window.StemMotionUX?.transitionRoute) {
    await window.StemMotionUX.transitionRoute(content, runRender, { isRouteChange });
  } else {
    await runRender();
  }
}

let uploadTimer;
let readyJobs = '';
async function refreshUploads() {
  clearTimeout(uploadTimer);
  const filter = params();
  const result = await api('/resources?' + filter);
  if (state.tab !== 'notes' || filter !== params()) return;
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
      row.append(button('ซ่อนรายการนี้', async () => {
        await api('/resources/' + job.id, { method: 'DELETE' });
        await refreshUploads();
        if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
      }, 'btn-quiet'));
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
  populateUploadTargets();
  $('upload-chapter').textContent = state.target.chapter_id ? $('chapter').textContent : 'เลือกวิชาและบทเรียนปลายทาง';
  $('upload-status').textContent = '';
  $('upload').showModal();
});
$('close').addEventListener('click', () => $('upload').close());
$('upload-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.elements.file.files[0];
  const submit = form.querySelector('button[type="submit"]');
  const chosenSub = form.elements.subject_id?.value || state.target.subject_id || '';
  const chosenChap = form.elements.chapter_id?.value || state.target.chapter_id || '';
  if (!chosenChap) {
    $('upload-status').textContent = 'กรุณาเลือกหรือสร้างบทเรียนปลายทางก่อนอัปโหลด';
    return;
  }
  submit.disabled = true;
  $('upload-status').textContent = 'กำลังอัปโหลด…';
  try {
    await api('/resources?' + new URLSearchParams(Object.entries({
      subject_id: chosenSub,
      chapter_id: chosenChap,
      subtopic_id: chosenChap === state.target.chapter_id ? (state.target.subtopic_id || '') : '',
      type: form.elements.type.value,
      filename: file.name,
      pages: form.elements.pages.value.trim(),
      preset: form.elements.preset.value,
      tools: JSON.stringify(uploadFlags())
    }).filter(([, value]) => value)).toString(), {
      method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file
    });
    form.reset();
    $('upload').close();
    await refreshUploads();
  } catch (error) { $('upload-status').textContent = message(error); }
  finally { submit.disabled = false; }
});

$('sections').addEventListener('click', event => {
  const link = event.target.closest('a[data-workspace], a[data-view]');
  if (!link || !state.taxonomy || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const view = link.dataset.view || window.StemStore?.WORKSPACE_TO_TAB?.[link.dataset.workspace] || 'overview';
  window.StemStudyHome.navigate(view);
});

const managementButton = $('study-utility');
const managementPanel = $('study-manage-panel');
function manage(open) {
  if (window.StemAdminSheet?.toggle) {
    if (open) window.StemAdminSheet.open();
    else window.StemAdminSheet.close();
    return;
  }
  managementButton?.setAttribute('aria-expanded', String(open));
  if (managementPanel) managementPanel.hidden = !open;
}
managementButton?.addEventListener('click', () => {
  if (window.StemAdminSheet?.toggle) window.StemAdminSheet.toggle();
  else manage(Boolean(managementPanel?.hidden));
});
$('ai-key-pill')?.addEventListener('click', () => {
  if (window.StemAdminSheet?.open) window.StemAdminSheet.open('ai');
  else if (typeof window.openEngine === 'function') window.openEngine().catch(() => {});
});
document.addEventListener('click', event => {
  if (managementPanel && !managementPanel.hidden && !managementPanel.contains(event.target) && !managementButton?.contains(event.target)) manage(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && managementPanel && !managementPanel.hidden) { manage(false); managementButton?.focus(); }
});
managementPanel?.addEventListener('click', event => { if (event.target.closest('button')) manage(false); });
window.addEventListener('3pstem:route-change', event => {
  const detail = event?.detail || {};
  const mappedView = detail.legacyTab || window.StemStore?.WORKSPACE_TO_TAB?.[detail.workspace] || 'overview';
  const p = detail.params || {};
  const nextTarget = {};
  if (p.subject_id) nextTarget.subject_id = p.subject_id;
  if (p.chapter_id) nextTarget.chapter_id = p.chapter_id;
  if (p.subtopic_id) nextTarget.subtopic_id = p.subtopic_id;
  choose(nextTarget, p, mappedView, { fromLocation: true });
  if (p.open_admin && window.StemAdminSheet?.open) {
    queueMicrotask(() => window.StemAdminSheet.open(p.open_admin));
  }
});
for (const [id, view, subview] of [
  ['study-lab-manager', 'lab-manager', ''], ['study-lab-queue', 'lab', 'queue'], ['study-pdf-import', 'questions', 'arena'],
  ['study-papers', 'questions', 'papers'], ['study-sets', 'questions', 'sets'], ['study-bank', 'questions', 'bank']
]) {
  $(id).addEventListener('click', () => {
    if (state.taxonomy) window.StemStudyHome.navigate(view, id === 'study-sets' ? state.target : {}, { subview });
  });
}

function collapseStudyShelf() {
  $('workspace').classList.add('study-shelf-auto');
  $('workspace').classList.remove('is-drawer-open');
  $('sidebar-toggle').setAttribute('aria-expanded', 'false');
}
window.addEventListener('stem:focus-layout',collapseStudyShelf);

function labContext(item, target = state.target, question) {
  const chapter = state.taxonomy?.subjects.flatMap(subject => subject.chapters)
    .find(entry => entry.id === (target?.chapter_id || item.chapter_id));
  const subject = state.taxonomy?.subjects.find(entry =>
    entry.id === (target?.subject_id || item.subject_id) || entry.chapters.includes(chapter));
  if (!chapter || !subject) return null;
  const topicId = target?.subtopic_id || question?.stem_subtopic_id;
  const topic = chapter.subtopics?.find(entry => entry.id === topicId);
  const scope = { subject_id:subject.id, chapter_id:chapter.id };
  if (topic) scope.subtopic_id = topic.id;
  return {
    subject:subject.name_th, chapter:topic?.name_th || chapter.name_th,
    back:() => window.StemStudyHome.navigate('lab',scope,{lab_id:String(item.id || '')}),
    pdf:() => window.StemSheets.openPair({chapter:chapter.id,api,lab:item}),
    practice:async()=>{
      let selected=question;
      const query = new URLSearchParams({chapter_id:chapter.id,limit:'12'});
      if (!selected && item.question_title) {
        const exact = await api('/questions?'+new URLSearchParams({chapter_id:chapter.id,limit:'12',q:item.question_title}));
        for (const candidate of exact.items || []) {
          const diagrams=await api('/questions/'+encodeURIComponent(candidate.id)+'/diagrams');
          if (diagrams.items?.some(entry=>String(entry.id)===String(item.id))) { selected=candidate; break; }
        }
      }
      if (!selected && topic) {
        const topicQuery = new URLSearchParams(query);
        topicQuery.set('subtopic_id', topic.id);
        selected = (await api('/questions?' + topicQuery)).items?.[0];
      }
      if (!selected) selected=(await api('/questions?'+query)).items?.[0];
      if (!selected) throw new Error('บทนี้ยังไม่มีโจทย์ที่พร้อมฝึก');
      return () => launchSingleQuestion(selected,{forceSplit:true,practiceLab:item});
    }
  };
}

async function openChapterPdfPair(chapter) {
  const available=window.StemStarterLabs?.forChapter(chapter)||[];
  let diagrams=[];
  try{diagrams=(await api('/chapters/'+encodeURIComponent(chapter)+'/hub')).diagrams||[];}catch{}
  const options=[...available,...diagrams.filter(item=>item.visibility==='always')];
  const lab=options.find(item=>String(item.id)===String(state.requestedLabId)) ||
    options.find(item=>String(item.id).startsWith('showcase-')) || options[0];
  window.StemSheets.openPair({chapter,api,lab});
}

$('tax-add-subject')?.addEventListener('click', () => {
  openTaxonomyDialog('เพิ่มรายวิชา STEM ใหม่', [
    { name: 'name_th', label: 'ชื่อวิชา (ไทย)', required: true, maxlength: 140, placeholder: 'เช่น ดาราศาสตร์ / วิศวกรรมซอฟต์แวร์' },
    { name: 'name_en', label: 'ชื่อวิชา (อังกฤษ)', maxlength: 140, placeholder: 'เช่น Astronomy' },
    { name: 'color', label: 'สีกลุ่มดาว', type: 'color', value: '#a78bfa' }
  ], async vals => {
    const out = await api('/taxonomy/subjects', requestOptions('POST', vals));
    applyTaxonomyUpdate(out.taxonomy);
  });
});

$('hub-practice-now').addEventListener('click', async event => {
  const trigger=event.currentTarget;
  trigger.disabled=true;
  try { await startQuickPractice({forceSplit:true}); }
  finally { trigger.disabled=false; }
});
$('chapter-scratch').addEventListener('click', () => openSandbox());
$('chapter-ai').addEventListener('click', () => {
  if (window.StemStudyHome?.navigate) {
    window.StemStudyHome.navigate('chat', state.target || {});
  } else {
    window.__stemCopilot?.toggle();
  }
});

$('tax-show-empty')?.addEventListener('click', el => {
  state.showEmptyTopics = !state.showEmptyTopics;
  el.currentTarget.setAttribute('aria-pressed', String(state.showEmptyTopics));
  buildTaxonomy();
});

$('tax-manage-toggle')?.addEventListener('click', el => {
  state.taxonomyManageMode = !state.taxonomyManageMode;
  el.currentTarget.setAttribute('aria-pressed', String(state.taxonomyManageMode));
  buildTaxonomy();
});

$('tax-uncategorized')?.addEventListener('click', () => openUncategorizedQueue());

window.__stemCopilot = window.StemCopilot?.mountSlideOver(window.StemStore, {
  api,
  requestOptions,
  message,
  getTaxonomy: () => state.taxonomy,
  onExamCommitted: chapterId => {
    if (typeof refreshDashboard === 'function') refreshDashboard().catch(() => {});
    if (state.target.chapter_id === chapterId && state.tab === 'questions') reload().catch(() => {});
  }
});
function toggleHeaderCopilot() {
  if (window.StemStore?.actions?.toggleCopilot && window.__stemCopilot) {
    window.StemStore.actions.toggleCopilot();
    const expanded = Boolean(window.StemStore.state?.copilot?.open);
    $('copilot-toggle')?.setAttribute('aria-expanded', String(expanded));
  } else if (window.__stemCopilot?.toggle) {
    window.__stemCopilot.toggle();
    const isOpen = Boolean($('copilot-drawer') && !$('copilot-drawer').hidden);
    $('copilot-toggle')?.setAttribute('aria-expanded', String(isOpen));
  } else if (window.StemStudyHome?.navigate) {
    window.StemStudyHome.navigate('chat', state.target || {});
  }
}
$('copilot-toggle')?.addEventListener('click', toggleHeaderCopilot);
$('study-quick-copilot')?.addEventListener('click', toggleHeaderCopilot);
$('copilot-close')?.addEventListener('click', () => {
  if (window.StemStore?.actions?.closeCopilot) {
    window.StemStore.actions.closeCopilot();
  }
  $('copilot-toggle')?.setAttribute('aria-expanded', 'false');
});

if (window.StemStore?.subscribe) {
  window.StemStore.subscribe((storeState, storeMeta) => {
    if (typeof window.syncKeyPill === 'function') {
      window.syncKeyPill(storeMeta?.readyKeys, storeMeta?.totalKeys);
    }
    const copilotBtn = $('copilot-toggle');
    if (copilotBtn) copilotBtn.setAttribute('aria-expanded', String(Boolean(storeState?.copilot?.open)));
  });
}

async function loadMasteryOverview() {
  try {
    const resp = await fetch('/bff/learning/mastery', { credentials: 'same-origin' });
    if (!resp.ok) return;
    const data = await resp.json().catch(() => null);
    if (!data || !Array.isArray(data.items)) return;
    state.masteryItems = data.items;
    if (window.StemMasteryUI?.buildChapterMasteryMap) {
      state.masteryByChapter = window.StemMasteryUI.buildChapterMasteryMap(data.items, state.taxonomy);
    }
    if (state.taxonomy) buildTaxonomy();
    if (state.tab === 'chapters' && typeof reload === 'function') reload().catch(() => {});
  } catch {
    // Non-blocking: degrade silently if mastery endpoint is unavailable
  }
}

async function bootTaxonomy() {
  window.StemStore?.actions?.init?.().catch(() => {});
  const cached = loadTaxonomyCache();
  if (cached && !state.taxonomy) {
    state.taxonomy = cached;
    if (window.StemStore?.state) window.StemStore.state.taxonomy = cached;
    buildTaxonomy();
    window.StemStudyHome.showLocation();
    window.StemStudyHome.refreshBadge();
    loadMasteryOverview();
    window.StemLoader?.setTopLoading?.(false);
    api('/taxonomy?source_pool=curated').then(fresh => {
      if (!fresh) return;
      state.taxonomy = fresh;
      if (window.StemStore?.state) window.StemStore.state.taxonomy = fresh;
      saveTaxonomyCache(fresh);
      if (state.masteryItems.length && window.StemMasteryUI?.buildChapterMasteryMap) {
        state.masteryByChapter = window.StemMasteryUI.buildChapterMasteryMap(state.masteryItems, fresh);
      }
      buildTaxonomy();
      if (['overview', 'chapters'].includes(state.tab)) reload().catch(() => {});
    }).catch(() => {});
    return;
  }

  if (window.StemLoader) {
    $('taxonomy').replaceChildren(window.StemLoader.skeletonSidebar(3));
    $('content').replaceChildren(window.StemLoader.skeletonCards(3, { hero: true, label: 'กำลังเชื่อมต่อคลัง 3PSTEM และจัดเตรียมบทเรียน…' }));
  }
  try {
    const taxonomy = await api('/taxonomy?source_pool=curated');
    state.taxonomy = taxonomy;
    if (window.StemStore?.state) window.StemStore.state.taxonomy = taxonomy;
    saveTaxonomyCache(taxonomy);
    buildTaxonomy();
    window.StemStudyHome.showLocation();
    window.StemStudyHome.refreshBadge();
    loadMasteryOverview();
  } catch (error) {
    $('taxonomy').replaceChildren(node('p', 'โหลดสารบัญไม่สำเร็จ', 'hint'));
    $('status').textContent = message(error);
    $('content').replaceChildren(window.StemLoader
      ? window.StemLoader.errorCard(message(error), () => bootTaxonomy(), 'เชื่อมต่อใหม่')
      : node('p', message(error), 'hint'));
    window.StemLoader?.setTopLoading?.(false);
  }
}

window.addEventListener('DOMContentLoaded', bootTaxonomy, { once: true });
