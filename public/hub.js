const hubPresets = {
  solution_bundle_v2: 'Schema v2 · เฉลยทีละขั้น + Lab',
  lesson: 'Deep Interactive Lesson',
  parallel: 'Generate Parallel Hard Problems',
  diagnose: 'Diagnose Chapter Weaknesses',
  synthesis: 'External Textbook Synthesis',
  interactive_model: 'Interactive AI Widget (Per-Question)'
};

const errorTypes = {
  concept: 'แนวคิด',
  algebra: 'พีชคณิต',
  condition_missed: 'พลาดเงื่อนไข',
  diagram_misread: 'อ่านแผนภาพผิด',
  unclassified: 'ยังไม่ได้จัดประเภท'
};

const modeLabels = {
  mcq: 'ปรนัย',
  short: 'ตอบสั้น',
  true_false: 'ถูก/ผิด',
  matching: 'จับคู่',
  freehand: 'แสดงวิธีทำ',
  canvas_draw: 'กระดานวาดอิสระ',
  circuit_sim: 'จำลองวงจรไฟฟ้า',
  geometry_board: 'กระดานเรขาคณิต',
  coordinate_plot: 'กราฟพิกัด',
  fbd_physics: 'แผนภาพแรง FBD',
  chem_sketch: 'โครงสร้างเคมี',
  pathway_annotate: 'แผนผังชีววิทยา'
};

const CANVAS_PRESET_LABELS = [
  ['blank', 'กระดาษเปล่า (Blank)'],
  ['lined', 'กระดาษมีเส้น (Lined Proof)'],
  ['dot', 'จุดกริด (Dot Grid)'],
  ['grid', 'ตาราง (Square Grid)'],
  ['coordinate_plane', 'ระบบพิกัด (x-y)'],
  ['geometry_board', 'กระดานเรขาคณิต'],
  ['circuit_sim', 'แผงวงจรไฟฟ้า DC'],
  ['fbd_physics', 'แรงและเวกเตอร์ (FBD)'],
  ['chem_sketch', 'โครงสร้างและสมการเคมี'],
  ['pathway_canvas', 'วิถีเมแทบอลิซึม / ชีววิทยา'],
  ['diagram_overlay', 'วาดทับรูปโจทย์']
];

let dashboardRequest = 0;

function drawer(title) {
  const dialog = document.createElement('dialog');
  dialog.className = 'hub-dialog';
  dialog.setAttribute('aria-label', title);
  const header = node('div', '', 'dialog-title');
  header.append(node('h2', title), button('ปิด', () => dialog.close()));
  const body = node('div');
  dialog.append(header, body);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
  return { dialog, body };
}

function field(parent, label, element) {
  const wrapper = node('label', label);
  wrapper.append(element);
  parent.append(wrapper);
  return element;
}

function input(type = 'text', value = '') {
  const control = document.createElement('input');
  control.type = type;
  control.value = value;
  return control;
}

function dropdown(values, initial = '') {
  const control = document.createElement('select');
  control.append(...values.map(([id, label]) => new Option(label, id)));
  if (initial) control.value = initial;
  return control;
}

function targetPicker(parent, init = state.target, {chapterOnly=false} = {}) {
  const row = node('div', '', 'upload-controls');
  const metadata = chapterOnly ? document.createDocumentFragment() : row;
  const subject = field(row, 'วิชา', dropdown([['', 'เลือกวิชา'], ...state.taxonomy.subjects.map(s => [s.id, s.name_th])], init.subject_id));
  const chapter = field(row, 'บทเรียน', dropdown([['', 'เลือกบทเรียน']]));
  const topic = field(metadata, 'หัวข้อย่อย', dropdown([['', 'ทั้งบท']]));
  const difficulty = field(metadata, 'ความยาก', dropdown([['', 'ทุกระดับ'], ...state.taxonomy.difficulties.map(d => [d.id, d.name_th])]));
  const chapters = () => state.taxonomy.subjects.find(item => item.id === subject.value)?.chapters || [];
  function updateTopics(selected) {
    const value = chapters().find(item => item.id === chapter.value);
    topic.replaceChildren(new Option('ทั้งบท', ''), ...(value?.subtopics || []).map(t => new Option(t.name_th, t.id)));
    if (selected) topic.value = selected;
  }
  function updateChapters(selected) {
    chapter.replaceChildren(new Option('เลือกบทเรียน', ''), ...chapters().map(c => new Option(c.name_th, c.id)));
    if (selected) chapter.value = selected;
  }
  subject.addEventListener('change', () => { updateChapters(); updateTopics(); });
  chapter.addEventListener('change', () => updateTopics());
  updateChapters(init.chapter_id);
  updateTopics(init.subtopic_id);
  parent.append(row);
  return {
    row, subject, chapter, topic,
    read: () => ({ subject_id: subject.value, chapter_id: chapter.value, subtopic_id: topic.value, difficulty_id: difficulty.value })
  };
}

function metricBadge(row) {
  const empty = value => value == null ? '–' : String(value);
  return node('span', empty(row.notes) + ' / ' + empty(row.questions) + ' / ' + empty(row.errors), 'hub-count');
}

let dashboardAbort = null;

async function refreshDashboard() {
  const sequence = ++dashboardRequest;
  dashboardAbort?.abort?.();
  dashboardAbort = typeof AbortController === 'function' ? new AbortController() : null;
  let data;
  try {
    data = await api('/hub/dashboard', dashboardAbort ? { signal: dashboardAbort.signal } : undefined);
  } catch (err) {
    if (err?.name === 'AbortError') return;
    throw err;
  }
  if (sequence !== dashboardRequest) return;
  state.dashboard = data;
  const nav = $('taxonomy');
  for (const subject of data.subjects) {
    const records = [subject, ...subject.chapters];
    for (const entry of records) {
      const element = nav.querySelector('[data-count-target="' + CSS.escape(entry.id) + '"]');
      if (element) {
        element.textContent = metricBadge(entry).textContent;
        element.setAttribute('title', 'ตำรา / โจทย์ / ข้อผิดพลาดค้าง');
      }
    }
  }
  window.dispatchEvent(new CustomEvent('3pstem:data-changed', { detail: { dashboard: data } }));
}

function paintDashboard(data) {
  const host = $('hub-dashboard');
  const wbHome = $('workbench-home');
  if (!host) return;
  const safeData = data || state.dashboard;

  // Toggle between Orbital Knowledge Galaxy and Fast Chapter Grid
  if (state.overviewView === 'grid') {
    host.hidden = true;
    if (wbHome) {
      wbHome.hidden = false;
      loadOverview(state.generation).catch(() => {});
    }
    return;
  }
  if (wbHome) wbHome.hidden = true;
  host.hidden = false;

  const modeBar = node('div', '', 'overview-mode-bar');
  for (const [vid, lbl] of [['path', 'เส้นทางการเรียน'], ['galaxy', 'แผนผังบทเรียน'], ['grid', 'ตารางบทเรียน']]) {
    const btn = button(lbl, () => {
      state.overviewView = vid;
      paintDashboard(state.dashboard);
    }, 'chip-btn');
    btn.setAttribute('aria-pressed', String((state.overviewView || 'path') === vid));
    modeBar.append(btn);
  }

  const stageMount = node('div', '', 'galaxy-mount');
  const children = [modeBar, stageMount];

  if (safeData) {
    const cards = node('div', '', 'kpi-grid');
    const modeDetail = Object.entries(safeData.modes || {})
      .map(([key, number]) => (modeLabels[key] || key) + ' ' + number)
      .join(' · ');
    const totalQ = safeData.total_questions ?? Object.values(safeData.modes || {}).reduce((n, x) => n + x, 0);
    const uncat = safeData.uncategorized_total ?? 0;

    for (const [label, value, detail, actionBtn] of [
      ['ตำราทั้งหมด', safeData.notes ?? '—', '', null],
      ['โจทย์ STEM', totalQ.toLocaleString('th-TH'), modeDetail, null],
      ['ยังไม่จัดบท', uncat.toLocaleString('th-TH'), 'พร้อมซิงก์จาก 3PMock / CSV', uncat > 0 ? button('เปิดคิวจัดหมวด', () => {
        if (typeof openUncategorizedQueue === 'function') return openUncategorizedQueue();
      }, 'btn-quiet') : null],
      ['รอตรวจวิธีทำ', safeData.pending ?? 0, '', null],
      ['ข้อผิดพลาดค้าง', safeData.errors ?? 0, '', null],
      ['งบ AI Engine', '฿' + price(safeData.budget?.used || 0), 'จาก ฿' + price(safeData.budget?.monthly_cap || 40), null]
    ]) {
      const card = node('article', '', 'hub-kpi');
      card.append(node('h3', label), node('strong', String(value)));
      if (detail) card.append(node('small', detail, 'hint'));
      if (actionBtn) card.append(actionBtn);
      cards.append(card);
    }

    const activity = node('section', '', 'hub-activity');
    activity.append(node('h2', 'กิจกรรมและงานตรวจล่าสุด'));
    const statusLabel = { ready: 'เสร็จแล้ว', failed: 'ล้มเหลว', paused: 'พักไว้', pending: 'รอคิว', running: 'กำลังทำงาน', grading: 'กำลังตรวจ', needs_review: 'รอตรวจทาน' };
    for (const job of (safeData.jobs || [])) {
      const row = node('div', '', 'activity-row');
      row.append(node('span', job.filename + ' · ' + (statusLabel[job.status] || job.status)));
      if (job.error) row.append(node('small', job.error, 'hint'));
      if (job.note_id) row.append(button('เปิดตำรา', () => openNote(job.note_id)));
      row.append(button('Execution trace', () => {
        const view = drawer(job.filename);
        return showTrace(job, view.body).catch(error => view.body.textContent = message(error));
      }));
      if (['failed', 'paused'].includes(job.status)) {
        row.append(button('ซ่อน', async () => {
          await api('/resources/' + job.id, { method: 'DELETE' });
          await Promise.all([refreshDashboard(), typeof refreshUploads === 'function' ? refreshUploads().catch(() => {}) : Promise.resolve()]);
        }, 'btn-quiet'));
      }
      activity.append(row);
    }
    for (const review of (safeData.reviews || [])) {
      const row = node('div', '', 'activity-row');
      row.append(node('span', review.title + ' · ' + (statusLabel[review.status] || review.status)),
        button('เปิดผลตรวจ', () => {
          const view = drawer(review.title);
          return showGrading(review.id, view.body).catch(error => view.body.textContent = message(error));
        }));
      activity.append(row);
    }
    if (!safeData.jobs?.length && !safeData.reviews?.length) activity.append(node('p', 'ไม่มีงานค้างในระบบ', 'hint'));

    children.push(cards, activity);
  } else if (window.StemLoader) {
    children.push(window.StemLoader.skeletonCards(4, { label: 'กำลังอัปเดตตัวเลข KPI ล่าสุด…' }));
  }

  host.replaceChildren(...children);

  if (state.overviewView === 'path' && window.StemLearningPath && state.taxonomy) {
    window.StemLearningPath.mount(stageMount, {
      taxonomy: state.taxonomy,
      dashboard: safeData,
      activeTarget: state.target,
      onSelectChapter: (target, nextTab) => choose(target, {}, nextTab),
      onStartPractice: ({ subject_id, chapter_id, subtopic_id }) => openPracticeSetup({ subject_id, chapter_id, subtopic_id }, ''),
      onOpenArena: () => {
        state.questionSubView = 'arena';
        choose({}, {}, 'questions');
      },
      onOpenArchive: () => {
        state.questionSubView = 'archive';
        choose({}, {}, 'questions');
      }
    });
  } else if (window.StemGalaxy && state.taxonomy) {
    window.StemGalaxy.mount(stageMount, {
      api,
      requestOptions,
      message,
      taxonomy: state.taxonomy,
      dashboard: safeData,
      activeTarget: state.target,
      onSelectChapter: (target, nextTab) => choose(target, {}, nextTab),
      onSelectCollection: colId => choose({}, { collection_id: String(colId), subview: 'sets' }, 'questions'),
      onOpenTab: nextTab => switchHubTab(nextTab),
      onOpenCopilot: (target, label) => {
        window.__stemCopilot?.setContext(target, label);
        window.__stemCopilot?.open();
      },
      onOpenCandidates: subjectId => openCandidates(subjectId),
      onTaxonomyUpdate: nextTaxonomy => applyTaxonomyUpdate(nextTaxonomy),
      onStartPractice: ({ subject_id, chapter_id, subtopic_id }) => openPracticeSetup({ subject_id, chapter_id, subtopic_id }, ''),
      onSwitchView: nextView => {
        state.overviewView = nextView;
        paintDashboard(state.dashboard);
      }
    });
  }
}

function hubRoute(suffix, target = state.target, extra = {}) {
  const query = new URLSearchParams(Object.entries({ subject_id: target.subject_id, subtopic_id: target.subtopic_id, ...extra }).filter(([, value]) => value));
  return '/chapters/' + encodeURIComponent(target.chapter_id) + '/' + suffix + '?' + query;
}

async function loadChapterPanel(container, generation, tab) {
  const target = { ...state.target };
  const loaderHost = window.StemLoader ? window.StemLoader.skeletonCards(3, { label: 'กำลังโหลดข้อมูลบทเรียน…' }) : node('p', 'กำลังโหลด…', 'hint');
  if (tab !== 'notes') container.replaceChildren(loaderHost);
  let data;
  try {
    data = await api(hubRoute('hub', target));
  } catch (err) {
    if (generation !== state.generation) return null;
    if (tab !== 'notes') {
      const errNode = window.StemLoader
        ? window.StemLoader.errorCard(message(err), () => loadChapterPanel(container, generation, tab))
        : node('p', message(err), 'hint');
      container.replaceChildren(errNode);
    }
    return null;
  }
  if (generation !== state.generation) return data;
  if (tab !== 'notes') container.replaceChildren();

  if (tab === 'lab') {
    const head = node('div', '', 'tools');
    head.append(node('h2', 'Lab และโมเดลประจำบท'), button('อ่าน PDF คู่กับ Lab', () => openChapterPdfPair(target.chapter_id)));
    head.append(button('+ สร้างพรอมต์ Lab ประจำบท', () => window.StemLabManager.openPromptBuilder(target,()=>reload())));
    if (typeof openImport === 'function') {
      head.append(button('+ นำเข้า Lab จากไฟล์ HTML', () => openImport({ kind: 'diagram' })));
    }
    container.append(head);

    const starters = window.StemStarterLabs ? window.StemStarterLabs.forChapter(target.chapter_id) : [];
    const importedId = String(state.requestedLabId || state.importedDiagramId || '');
    state.importedDiagramId = null;
    const imported = [...data.diagrams, ...starters].find(diagram => String(diagram.id) === importedId);
    starters.sort((a,b) => Number(String(b.id).startsWith('showcase-')) - Number(String(a.id).startsWith('showcase-')));
    const combined = imported
      ? [imported, ...[...data.diagrams, ...starters].filter(diagram => diagram !== imported)]
      : [...starters, ...data.diagrams];
    if (!combined.length) container.append(node('p', 'บทนี้ยังไม่มีแผนภาพ', 'hint'));

    const labList = node('div', '', 'hub-lab');
    const renderDiagramTile = diagram => {
      const tile = node('article', '', 'chapter-card');
      if (diagram.question_title) tile.append(node('p', diagram.question_title, 'hint'));
      StemDiagrams.append(tile, diagram, {
        fullscreenContext: labContext(diagram,target),
        canManage: !diagram.starter && Boolean(engineInfo?.is_admin),
        viewport: diagram !== imported,
        eager: diagram === imported,
        onOpen: () => window.StemStudyHome.remember({
          ...target, kind: 'lab', id: String(diagram.id), view: 'lab',
          label: diagram.spec?.title || diagram.question_title || 'Lab ประจำบท'
        }),
        onVisibilityChange: async (diag, vis) => {
          await api('/diagrams/' + diag.id, requestOptions('PATCH', { visibility: vis }));
        },
        onDelete: async diag => {
          await api('/diagrams/' + diag.id, { method: 'DELETE' });
        }
      });
      if (diagram.spec?.url) {
        const href = document.createElement('a');
        href.href = diagram.spec.url; href.target = '_blank'; href.rel = 'noopener noreferrer';
        href.textContent = 'เปิดต้นฉบับภายนอก';
        tile.append(href);
      }
      return tile;
    };
    if (window.StemLoader?.mountChunkedList) {
      window.StemLoader.mountChunkedList(labList, combined, renderDiagramTile, { initial: 4, step: 4, autoLoad: true });
    } else {
      for (const d of combined) labList.append(renderDiagramTile(d));
    }
    container.append(labList);
  }

  return data;
}

function switchHubTab(tab) {
  choose(state.target, {}, tab);
}

function openCandidates(subjectId = state.target.subject_id) {
  const { body } = drawer('จัดโจทย์ที่ยังไม่เข้าบท');
  const picker = targetPicker(body, { subject_id: subjectId, chapter_id: state.target.chapter_id, subtopic_id: state.target.subtopic_id });
  const items = node('div');
  let turn = 0;
  async function list(before = '') {
    const target = picker.read();
    const seq = ++turn;
    if (!target.chapter_id) { items.textContent = 'เลือกบทปลายทางเพื่อดูโจทย์'; return; }
    if (!before) items.replaceChildren(window.StemLoader ? window.StemLoader.spinner('กำลังโหลดรายการโจทย์…', { compact: true }) : node('p', 'กำลังโหลด…', 'hint'));
    const data = await api(hubRoute('uncategorized', target, { before }));
    if (seq !== turn) return;
    if (!before) items.replaceChildren();
    for (const item of data.items) {
      const row = node('article', '', 'activity-row');
      row.append(node('span', (item.title || item.content) + ' · ' + (modeLabels[item.mode] || item.mode)));
      if (item.can_bind) {
        row.append(button('เพิ่มเข้าบทนี้', async el => {
          el.disabled = true;
          try {
            await api(hubRoute('bind-question', target), requestOptions('POST', { id: item.id }));
            row.remove();
            refreshDashboard().catch(() => {});
            if (state.target.chapter_id === target.chapter_id && state.tab === 'questions') await reload();
          } finally { el.disabled = false; }
        }));
      } else row.append(node('small', 'ผู้ดูแลหรือเจ้าของโจทย์จัดหมวดได้', 'hint'));
      items.append(row);
    }
    if (!before && !data.items.length) items.textContent = 'ไม่มีโจทย์ที่รอจัดเข้าบทสำหรับวิชานี้';
    addNext(items, data.next_before, list);
  }
  body.append(items);
  picker.row.addEventListener('change', () => list().catch(error => items.textContent = message(error)));
  return list().catch(error => items.textContent = message(error));
}

let netlinkNotesDownUntil = 0;

function pickDefaultPromptTarget(question) {
  const subjects = state.taxonomy?.subjects || [];
  if (question) {
    const subj = subjects.find(s => (s.chapters || []).some(ch => ch.id === question.stem_chapter_id));
    if (subj && question.stem_chapter_id) return { subject_id: subj.id, chapter_id: question.stem_chapter_id };
  }
  if (state.target?.chapter_id) return state.target;
  for (const s of subjects) {
    if (state.target?.subject_id && s.id !== state.target.subject_id) continue;
    const pop = (s.chapters || []).find(ch => (ch.question_count || 0) > 0 || ch.has_content) || (s.chapters || [])[0];
    if (pop) return { subject_id: s.id, chapter_id: pop.id };
  }
  const firstSub = subjects[0];
  const firstChap = firstSub?.chapters?.[0];
  return firstSub && firstChap ? { subject_id: firstSub.id, chapter_id: firstChap.id } : {};
}

function openPrompt(question, defaultPreset = '') {
  const { body, dialog } = drawer('สร้าง Lab ด้วย AI · สร้างเนื้อหา & โมเดลด้วย AI ภายนอก');
  const initTarget = pickDefaultPromptTarget(question);
  const target = targetPicker(body, initTarget);
  const controls = node('div', '', 'upload-controls');
  const preset = field(controls, 'รูปแบบ', dropdown(Object.entries(hubPresets), defaultPreset || (question ? 'interactive_model' : 'lesson')));
  const groundingScope = field(controls,'Vault Grounding',dropdown([['personal_vault','Personal Vault'],['shared','Shared']], 'personal_vault'));
  groundingScope.parentElement.hidden=preset.value!=='solution_bundle_v2';
  preset.addEventListener('change',()=>{groundingScope.parentElement.hidden=preset.value!=='solution_bundle_v2';});
  const count = field(controls, 'จำนวนโจทย์', input('number', '5')); count.min = '1'; count.max = '20';
  const syncCount=()=>{count.max=preset.value==='solution_bundle_v2'?'5':'20';if(Number(count.value)>Number(count.max))count.value=count.max;};
  preset.addEventListener('change',syncCount);syncCount();
  const textbook = field(controls, 'ตำราที่จะส่ง', dropdown([['', 'ไม่ส่งตำรา']]));
  body.append(controls);
  const assets = node('div', '', 'tools');
  const tricks = field(assets, 'รวมเทคนิคจากครู', input('checkbox'));
  const errors = field(assets, 'รวมข้อผิดพลาดค้าง', input('checkbox'));
  body.append(assets);
  const blocks = node('fieldset', '', 'hub-selection');
  blocks.hidden = true;
  body.append(blocks);
  const previewLoad = node('div', '', '');
  const prompt = document.createElement('textarea'); prompt.readOnly = true; prompt.rows = 14; prompt.className = 'mono-input';
  field(body, 'Live Prompt Preview (ตรวจความเรียบร้อยก่อนคัดลอกไปวางใน Claude / Gemini / ChatGPT)', prompt);
  const status = node('p', 'กำลังเตรียม Prompt Preview…', 'hint tabular-num'); status.setAttribute('role', 'status');
  const copy = button('คัดลอก Prompt', async () => {
    await navigator.clipboard.writeText(prompt.value);
    status.textContent = 'คัดลอกแล้ว · เมื่อได้ผลลัพธ์ JSON หรือ HTML กด "นำเข้าโมเดล / AI" เพื่อพรีวิวได้เลย';
  }, 'primary');
  copy.disabled = true;
  const retryBtn = button('ลองสร้างใหม่', () => rebuildNow());
  retryBtn.hidden = true;
  const actionRow = node('div', '', 'tools');
  actionRow.append(copy, retryBtn);
  body.append(previewLoad, status, actionRow);

  let delay, revision = 0, noteSequence = 0;
  let promptAbort = null;
  let notesAbort = null;

  dialog.addEventListener('close', () => {
    clearTimeout(delay);
    promptAbort?.abort?.();
    notesAbort?.abort?.();
  }, { once: true });

  const setLoading = (active, label = 'กำลังสร้าง Live Prompt…') => {
    if (!active) { previewLoad.replaceChildren(); return; }
    previewLoad.replaceChildren(window.StemLoader ? window.StemLoader.spinner(label, { compact: true }) : node('span', label, 'hint'));
  };

  const runBuild = async () => {
    const previous = ++revision;
    promptAbort?.abort?.();
    promptAbort = typeof AbortController === 'function' ? new AbortController() : null;
    copy.disabled = true;
    retryBtn.hidden = true;
    const scope = target.read();
    if (!scope.chapter_id) {
      setLoading(false);
      prompt.value = '';
      status.textContent = 'เลือกวิชาและบทเรียนด้านบนเพื่อสร้าง Prompt';
      return;
    }
    setLoading(true);
    status.textContent = 'กำลังสร้าง Live Prompt…';
    try {
      const checked = [...blocks.querySelectorAll('input:checked')].map(input => Number(input.value));
      const result = await api('/hub/prompt', requestOptions('POST', {
        ...scope, preset: preset.value, ...(preset.value==='solution_bundle_v2'?{schema_version:2,visibility_scope:groundingScope.value}:{}), count: Number(count.value) || 5,
        question_id: question?.id, include_tricks: tricks.checked, include_errors: errors.checked,
        note_id: textbook.value || undefined, blocks: checked
      }, promptAbort ? { signal: promptAbort.signal } : {}));
      if (previous !== revision) return;
      setLoading(false);
      prompt.value = result.prompt;
      copy.disabled = false;
      retryBtn.hidden = true;
      status.textContent = result.characters.toLocaleString('th-TH') + ' อักขระ · ประมาณ ' + result.estimated_tokens.toLocaleString('th-TH') + ' tokens';
    } catch (error) {
      if (error?.name === 'AbortError' || previous !== revision) return;
      setLoading(false);
      prompt.value = '';
      retryBtn.hidden = false;
      status.textContent = message(error);
    }
  };

  const rebuild = () => {
    clearTimeout(delay);
    delay = setTimeout(runBuild, 150);
  };
  const rebuildNow = () => {
    clearTimeout(delay);
    runBuild();
  };

  async function listNotes() {
    const index = ++noteSequence;
    notesAbort?.abort?.();
    textbook.replaceChildren(new Option('ไม่ส่งตำรา', ''));
    blocks.replaceChildren(); blocks.hidden = true;
    const scope = target.read();
    if (!scope.chapter_id || Date.now() < netlinkNotesDownUntil) return;
    notesAbort = typeof AbortController === 'function' ? new AbortController() : null;
    try {
      const data = await api('/notes?chapter_id=' + encodeURIComponent(scope.chapter_id), notesAbort ? { signal: notesAbort.signal } : undefined);
      if (index === noteSequence && Array.isArray(data?.items)) {
        textbook.append(...data.items.map(note => new Option(note.title, note.id)));
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && (err?.httpStatus === 502 || err?.httpStatus === 503 || err?.message === 'NETLINK_UNAVAILABLE')) {
        netlinkNotesDownUntil = Date.now() + 30000;
      }
    }
  }
  textbook.addEventListener('change', async () => {
    const index = ++noteSequence;
    blocks.replaceChildren(); blocks.hidden = !textbook.value;
    rebuildNow();
    if (!textbook.value) return;
    try {
      const { note } = await api('/notes/' + textbook.value);
      if (index !== noteSequence) return;
      blocks.append(node('legend', 'เลือกบล็อกตำรา'));
      note.blocks.slice(0, 20).forEach((block, i) => field(blocks, block.title || block.kind, input('checkbox', String(i))));
      rebuildNow();
    } catch {}
  });
  target.subject.addEventListener('change', () => listNotes().catch(() => {}));
  target.chapter.addEventListener('change', () => listNotes().catch(() => {}));
  body.addEventListener('input', rebuild);
  body.addEventListener('change', rebuild);
  listNotes().catch(() => {});
  rebuildNow();
}

// =========================================================================
// Importer: Supports Questions/Notes AND Sandboxed Interactive HTML / Diagrams
// =========================================================================
function normalizeExternalImport(input, { diagramMode = false, title = '', questionId = '', visibility = 'always' } = {}) {
  const raw = input.trim();
  const fence = /(?:^|\n)[\t ]*```(html|json)?[\t ]*\r?\n([\s\S]+?)\r?\n[\t ]*```(?=\s|$)/i;
  const block = /^[\[{]|^Model:/i.test(raw) ? null : fence.exec(raw);
  const source = block ? block[2].trim() : raw;
  const html = /^(?:<!--[\s\S]*?-->\s*)*<(?:!doctype\s+html\b|[a-z][\w-]*(?=[\s/>]))/i.test(source);
  const target = diagramMode && questionId ? { question_id: Number(questionId) } : {};
  let diagram;
  if (html) {
    const documentTitle = /<title\b[^>]*>([^<]{1,120})<\/title\s*>/i.exec(source)?.[1].trim();
    diagram = { renderer: 'interactive_html', spec: { title: title || documentTitle || 'สื่อทดลอง HTML', html: source } };
  } else {
    try { diagram = JSON.parse(source); } catch { return { source }; }
  }
  if (diagram?.renderer) {
    diagram = { schema_version: 1, kind: 'diagram', model: 'External AI', items: [diagram] };
  }
  if (diagram?.kind !== 'diagram' || !Array.isArray(diagram.items)) return { source };
  diagram.items = diagram.items.map(item => item && typeof item === 'object' && !Array.isArray(item)
    ? { ...item, visibility: item.visibility || visibility }
    : item);
  return { ...target, kind: 'diagram', source: JSON.stringify(diagram) };
}

function openLabScope(item, mode, onSave) {
  const { body, dialog } = drawer(mode === 'template' ? 'ผูก Lab กับข้อที่คล้ายกัน' : 'จัด Lab ประจำบท');
  const status = node('p', '', 'hint');
  status.setAttribute('role', 'status');
  let payload;
  if (mode === 'template') {
    const ids = field(body, 'รหัสโจทย์ที่จะใช้ Lab นี้ (คั่นด้วยช่องว่างหรือจุลภาค)', input('text'));
    payload = () => {
      const question_ids = ids.value.trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (!question_ids.length || question_ids.some(id => !Number.isSafeInteger(id) || id < 1)) {
        throw new Error('ใส่รหัสโจทย์ที่ต้องการผูก');
      }
      return { scope: 'template_reusable', question_ids };
    };
  } else {
    const chapter = state.taxonomy.subjects.find(subject => subject.chapters.some(entry => entry.id === item.chapter_id));
    const picker = targetPicker(body, { subject_id: chapter?.id, chapter_id: item.chapter_id });
    payload = () => {
      if (!picker.chapter.value) throw new Error('เลือกบทที่จะเผยแพร่ Lab');
      return { scope: 'chapter_shared', chapter_id: picker.chapter.value };
    };
    if (!item.question_id && !item.chapter_id) {
      body.append(button('ช่วยจัดหมวดจากชื่อ Lab', el => save(el, () => ({ scope: 'chapter_shared', auto_classify: true }))));
    }
  }
  async function save(el, fields) {
    el.disabled = true;
    try {
      const result = await api('/diagrams/' + item.id, requestOptions('PATCH', fields()));
      dialog.close();
      onSave?.(result.item);
      refreshDashboard().catch(() => {});
    } catch (error) {
      status.textContent = error.message === 'LAB_CHAPTER_MATCH_REQUIRED'
        ? 'ยังระบุบทจากชื่อ Lab ไม่ได้ ลองเลือกบทด้านบน' : message(error);
      el.disabled = false;
    }
  }
  body.append(button('บันทึก', el => save(el, payload), 'primary'), status);
}

async function openUnassignedLabs(selectedId) {
  const { body, dialog } = drawer('Lab ที่ยังไม่จัดบท');
  const list = node('div', '', 'diagram-list');
  body.append(list);
  async function load(before) {
    try {
      const params = before ? '?before=' + before : '';
      const { items, next_before } = await api('/diagrams/unassigned' + params);
      if (!dialog.open) return;
      list.querySelector('button[data-more]')?.remove();
      if (!items.length && !before) list.append(node('p', 'ไม่มี Lab ที่ยังไม่จัดบท', 'hint'));
      items.sort((a,b) => Number(b.id === selectedId) - Number(a.id === selectedId));
      for (const item of items) {
        const card = node('article', '', 'chapter-card');
        const stage = StemDiagrams.append(card, item, { revealed: true, viewport: true });
        card.append(button('จัดเข้าบทเรียน', () => openLabScope(item, 'chapter', () => {
          stage?.dispose?.();
          card.remove();
        })), button('ผูกกับข้อที่คล้ายกัน', () => openLabScope(item, 'template')));
        list.append(card);
      }
      if (next_before) {
        const more = button('ดูเพิ่มเติม', () => load(next_before));
        more.dataset.more = '';
        list.append(more);
      }
    } catch (error) {
      if (dialog.open) list.append(node('p', message(error), 'hint'));
    }
  }
  await load();
}

function openImport(init = {}) {
  const { body, dialog } = drawer('นำเข้าโมเดล / โจทย์ / ตำราจาก AI ภายนอก');
  const initialChapter = init.chapter_id
    ? state.taxonomy.subjects.find(subject => subject.chapters.some(chapter => chapter.id === init.chapter_id))
    : null;
  const target = targetPicker(body, init.question_id ? {} : initialChapter
    ? { subject_id: initialChapter.id, chapter_id: init.chapter_id } : state.target);
  body.append(node('p', 'เว้นบทไว้เพื่อบันทึกในกลุ่มยังไม่จัดบท Lab ที่ผูกโจทย์จะใช้บทของโจทย์โดยอัตโนมัติ', 'hint'));
  const topOpts = node('div', '', 'upload-controls');
  const kindSelect = field(topOpts, 'ชนิดข้อมูลที่นำเข้า', dropdown([
    ['auto', 'ตรวจชนิดอัตโนมัติ (HTML, JSON หรือ Markdown)'],
    ['diagram', 'Interactive Model / HTML Sandbox Widget (รายข้อหรือบท)']
  ], init.kind === 'diagram' ? 'diagram' : 'auto'));
  const qIdInput = field(topOpts, 'ผูกกับรหัสโจทย์ (ไม่บังคับ)', input('number', init.question_id ? String(init.question_id) : ''));
  const titleInput = field(topOpts, 'ชื่อโมเดล (กรณีวางโค้ด HTML)', input('text', ''));
  const visInput = field(topOpts, 'สิทธิ์การแสดงผลโมเดล', dropdown([
    ['always', 'แสดงระหว่างทำโจทย์ (always)'],
    ['solution_only', 'แสดงเฉพาะหลังตรวจแล้ว (solution_only)'],
    ['hint', 'คำใบ้กดเปิดดู (hint)']
  ], 'always'));
  body.append(topOpts);

  const source = document.createElement('textarea');
  source.rows = 11;
  source.className = 'mono-input';
  source.spellcheck = false;
  source.value = init.source || '';
  field(body, 'วางโค้ด JSON / Markdown / Interactive HTML', source);
  const file = field(body, 'หรืออัปโหลดไฟล์ .json / .md / .html', input('file'));
  file.accept = '.json,.md,.txt,.html,.htm';

  const previewHost = node('div', '', 'diagram-list');
  const results = node('div', '', 'import-results');
  const status = node('p', '', 'hint'); status.setAttribute('role', 'status');
  const actions = node('div', '', 'tools');

  const syncVisibility = () => {
    const isDiagram = kindSelect.value === 'diagram';
    qIdInput.parentElement.hidden = !isDiagram;
    titleInput.parentElement.hidden = !isDiagram;
    visInput.parentElement.hidden = !isDiagram;
    source.placeholder = isDiagram
      ? 'วาง JSON ({ renderer: "surface_3d"|"interactive_html"|..., visibility, spec }) หรือวาง <!doctype html>... สำหรับ Sandbox Widget'
      : 'วาง HTML แบบไฟล์เดียว, JSON หรือ Markdown จาก สร้าง Lab ด้วย AI';
  };
  kindSelect.addEventListener('change', syncVisibility);
  syncVisibility();

  const buildPayload = () => ({
    ...target.read(),
    ...normalizeExternalImport(source.value, {
      diagramMode: kindSelect.value === 'diagram',
      title: titleInput.value.trim(),
      questionId: qIdInput.value,
      visibility: visInput.value
    })
  });

  let reviewed = '', reviewedKind = '', requestId = '';
  let runtimeGate=null, previews=[];
  function disposePreviews(){for(const preview of previews)preview.dispose();previews=[];runtimeGate=null;}
  dialog.addEventListener('close',disposePreviews,{once:true});
  function copyRepair(label,text){
    if(text)results.append(button(label,()=>navigator.clipboard.writeText(text),'primary'));
  }
  const reset = () => {
    disposePreviews(); reviewed = ''; reviewedKind = ''; requestId = ''; commit.disabled = true;
    results.replaceChildren(); previewHost.replaceChildren();
    status.textContent = source.value.trim() ? 'รับข้อมูลแล้ว กดตรวจตัวอย่างเพื่อพรีวิว' : '';
  };

  async function run(action, el) {
    el.disabled = true;
    try {
      const payload = buildPayload(), snapshot = JSON.stringify(payload);
      if (action === 'commit' && (snapshot !== reviewed || (runtimeGate && !runtimeGate.allowed))) throw new Error('ตรวจตัวอย่างอีกครั้งหลังปรับข้อมูล');
      if (!payload.source.trim()) throw new Error('วางโค้ดหรือเลือกไฟล์ก่อนนำเข้า');
      if (action === 'preview') {
        disposePreviews();
        requestId = crypto.randomUUID();
        reviewed = '';
        commit.disabled = true;
      }
      const pendingId = requestId;
      status.textContent = action === 'preview' ? 'กำลังตรวจข้อมูล…' : 'กำลังบันทึก…';
      const result = await api('/hub/import/' + action, requestOptions('POST', { ...payload, request_id: pendingId }));
      if (!dialog.open || requestId !== pendingId || JSON.stringify(buildPayload()) !== snapshot) return;
      results.replaceChildren(...result.rows.map(row => {
        const item = node('p', 'แถว ' + row.row + ' · ' + ({ valid: 'ผ่าน', duplicate: 'ซ้ำ', invalid: 'ต้องแก้' }[row.status] || row.status) +
          (row.title ? ' · ' + row.title : '') + (row.hint ? ' · ' + row.hint : ''));
        item.dataset.state = row.status;
        return item;
      }));
      if (action === 'preview') {
        reviewed = snapshot;
        if(result.schema_version===2){
          const rows=result.rows||[], sourceItems=StemBundle.items(payload.source);
          runtimeGate=StemBundle.gate(rows);
          const currentGate=runtimeGate;
          reviewedKind=result.kind;
          commit.disabled=!result.ok||!currentGate.allowed;
          status.textContent='Schema v2 · ตรวจรูปแบบ '+result.valid_count+' / '+rows.length+' แถว';
          previewHost.replaceChildren();
          copyRepair('คัดลอก Repair Prompt ส่งให้ AI แก้',result.repair_prompt);
          for(const error of result.errors||[])results.append(node('p',error.path+' · '+error.code+' · '+error.message,'callout is-warning'));
          for(const row of rows){
            const authored=sourceItems[row.row-1];
            const panel=node('section','','callout');
            panel.append(node('h3','Q#'+(authored?.question_id||'?')+' · '+(row.title||'Solution Bundle')));
            panel.append(node('p',(authored?.localization?.thai_statement?'แปลไทย · ':'')+
              (authored?.vault_grounding?.length||0)+' Vault citations · '+(authored?.solution_steps?.length||0)+' ขั้น · '+(row.lab?.renderer||'ไม่มี Lab'),'hint'));
            previewHost.append(panel);
            if(currentGate.states.get(row.row)!=='pending')continue;
            const mount=node('div'); const stateLine=node('p','กำลังตรวจ Runtime…','hint');
            panel.append(stateLine,mount);
            const update=(state,error)=>{
              if(!dialog.open||requestId!==pendingId||runtimeGate!==currentGate)return;
              currentGate.update(row.row,state);
              stateLine.textContent=state==='verified'?'Runtime verified':error.message;
              stateLine.dataset.state=state;
              if(error)panel.append(button('คัดลอก Runtime Repair Prompt',()=>navigator.clipboard.writeText(StemBundle.repair(authored,row.lab,error))));
              commit.disabled=!result.ok||!currentGate.allowed||JSON.stringify(buildPayload())!==reviewed;
            };
            const instance=StemSandbox.mountV2(mount,row.lab.renderer,row.lab.spec,{
              onRendered:msg=>{update('verified');if(msg.fallback_schematic&&stateLine.dataset.state==='verified')stateLine.textContent='Runtime verified · schematic (GLB not installed)';},onError:error=>update('runtime_error',error)
            });
            previews.push(instance);
          }
          return;
        }
        reviewedKind = result.kind;
        commit.disabled = result.rows.some(row => row.status === 'invalid') || !result.rows.some(row => row.status === 'valid');
        status.textContent = 'ตรวจแล้ว ' + result.rows.length + ' แถว';
        previewHost.replaceChildren();
        if (result.kind === 'diagram' && !commit.disabled) {
          try {
            const parsed = JSON.parse(payload.source);
            for (const item of parsed.items) StemDiagrams.append(previewHost, item, { revealed: true });
          } catch {}
        }
      } else {
        status.textContent = 'บันทึก ' + result.ids.length + ' รายการเรียบร้อย';
        const kind = result.kind || reviewedKind;
        disposePreviews();
        reviewed = '';
        if(kind==='solution_bundle' && result.bundles?.length){
          results.append(button('เปิดโจทย์ที่บันทึก',()=>{const id=result.bundles[0].question_id;dialog.close();choose({}, {question_id:String(id),subview:'bank'},'questions');},'primary'));
        }
        if (result.ids.length && kind === 'notes') {
          results.append(button('เปิดฉบับร่าง', async () => { await openNote(result.ids[0]); dialog.close(); }));
        }
        if (result.ids.length && ['diagram', 'questions'].includes(kind)) {
          const importedDiagram = result.diagrams?.[0];
          const attachedQuestion = importedDiagram?.question_id || payload.question_id;
          results.append(button(kind === 'diagram' ? 'เปิดสื่อที่นำเข้า' : 'เปิดโจทย์ที่นำเข้า', () => {
            const next = {
              subject_id: payload.subject_id, chapter_id: payload.chapter_id, subtopic_id: payload.subtopic_id
            };
            dialog.close();
            if (kind === 'questions' || attachedQuestion) {
              choose(attachedQuestion ? {} : next, { question_id: String(attachedQuestion || result.ids[0]), subview: 'bank' }, 'questions');
            } else if (!importedDiagram?.chapter_id && !payload.chapter_id) {
              openUnassignedLabs(result.ids[0]);
            } else {
              state.labSubView = 'tools';
              state.importedDiagramId = result.ids[0];
              choose(next, {}, 'lab');
            }
          }, 'primary'));
        }
        if (kind === 'questions' && !payload.chapter_id && result.ids.length) {
          results.append(button('ช่วยจัดหมวดโจทย์ที่นำเข้า', async el => {
            el.disabled = true;
            try {
              const synced = await api('/taxonomy/auto-sync', requestOptions('POST', {
                question_ids: result.ids, create_missing: false, prefer_canonical: true
              }));
              status.textContent = synced.synced
                ? 'จัดบทแล้ว ' + synced.synced + ' ข้อ' : 'ยังไม่พบบทจากข้อมูลโจทย์ที่นำเข้า';
              refreshDashboard().catch(() => {});
            } catch (error) { status.textContent = message(error); }
            finally { el.disabled = false; }
          }));
        }
        refreshDashboard().catch(() => {});
        if (state.target.chapter_id === payload.chapter_id) reload().catch(() => {});
      }
    } catch (error) {
      status.textContent = message(error);
      if(error.data?.repair_prompt)copyRepair('คัดลอก Repair Prompt ส่งให้ AI แก้',error.data.repair_prompt);
      if (action === 'commit') commit.disabled = JSON.stringify(buildPayload()) !== reviewed || (runtimeGate && !runtimeGate.allowed);
    } finally {
      if (action === 'preview') el.disabled = false;
    }
  }

  const commit = button('บันทึกข้อมูล', el => run('commit', el), 'primary');
  commit.disabled = true;
  const previewButton=button('ตรวจตัวอย่าง & พรีวิว', el => run('preview',el));
  actions.append(previewButton, commit);
  source.addEventListener('input', reset);
  target.row.addEventListener('change', reset);
  topOpts.addEventListener('input', reset);
  topOpts.addEventListener('change', reset);
  file.addEventListener('change', async () => {
    const selected = file.files[0]; if (!selected) return;
    if (selected.size > 3500000) { status.textContent = 'ไฟล์ต้องมีขนาดไม่เกิน 3.5 MB'; return; }
    try {
      const value = await selected.text();
      if (!dialog.open || file.files[0] !== selected) return;
      source.value = value;
      reset();
    } catch {
      status.textContent = 'เปิดไฟล์ไม่ได้ ลองเลือกไฟล์อีกครั้ง';
    }
  });
  body.append(actions, status, results, previewHost);
  if(init.source)queueMicrotask(()=>{if(dialog.open)run('preview',previewButton);});
}

// =========================================================================
// Multi-Format STEM Question Creator (12 Formats + 11 Canvas Presets)
// =========================================================================
function openCreate() {
  const { body, dialog } = drawer('สร้างโจทย์ STEM หลายรูปแบบ');
  const target = targetPicker(body);
  const form = document.createElement('form');
  const title = field(form, 'ชื่อโจทย์', input());
  const mode = field(form, 'รูปแบบโจทย์ (12 รูปแบบ)', dropdown(Object.entries(modeLabels)));
  const preset = field(form, 'รูปแบบกระดานคำตอบ (Canvas Preset)', dropdown(CANVAS_PRESET_LABELS));
  const content = field(form, 'โจทย์ · รองรับ LaTeX และ \\ce{...}', document.createElement('textarea'));
  const choices = field(form, 'ตัวเลือก · หนึ่งตัวเลือกต่อบรรทัด (หรือคู่จับคู่ แบบ ซ้าย | ขวา)', document.createElement('textarea'));
  const answer = field(form, 'เฉลย', input());
  const rubric = field(form, 'เกณฑ์ตรวจวิธีทำ / วงจร / ภาพวาด (Rubric)', document.createElement('textarea'));
  const explanation = field(form, 'คำอธิบายเฉลย', document.createElement('textarea'));
  const file = field(form, 'ภาพประกอบ PNG / JPEG / WebP', input('file')); file.accept = 'image/png,image/jpeg,image/webp';
  const status = node('p', '', 'hint'); status.setAttribute('role', 'status');
  title.required = true; content.required = true;
  const save = node('button', 'บันทึกโจทย์', 'primary'); save.type = 'submit';

  function display() {
    const m = mode.value;
    const isDrawn = DRAWN_SET.has(m);
    preset.parentElement.hidden = !isDrawn;
    choices.parentElement.hidden = !['mcq', 'matching'].includes(m);
    rubric.parentElement.hidden = !isDrawn;
    rubric.required = isDrawn;
    choices.required = ['mcq', 'matching'].includes(m);
    answer.parentElement.hidden = m === 'matching';
    answer.required = !isDrawn && m !== 'matching';
    if (m === 'mcq') answer.placeholder = 'เลขตัวเลือก เช่น 2';
    else if (m === 'true_false') answer.placeholder = 'true หรือ false';
    else answer.placeholder = 'คำตอบ';
    if (m === 'matching') choices.placeholder = 'ใส่คู่ละบรรทัดคั่นด้วย | เช่น กฎของโอห์ม | V = IR';
    else choices.placeholder = 'ใส่ตัวเลือก ก-ง ทีละบรรทัด';
    if (m === 'circuit_sim') preset.value = 'circuit_sim';
    else if (m === 'geometry_board') preset.value = 'geometry_board';
    else if (m === 'coordinate_plot') preset.value = 'coordinate_plane';
    else if (m === 'fbd_physics') preset.value = 'fbd_physics';
    else if (m === 'chem_sketch') preset.value = 'chem_sketch';
    else if (m === 'pathway_annotate') preset.value = 'pathway_canvas';
  }
  mode.addEventListener('change', display);

  let requestId = '', previous = '';
  form.addEventListener('submit', async event => {
    event.preventDefault();
    save.disabled = true;
    try {
      const m = mode.value;
      const q = {
        mode: m,
        title: title.value,
        content: content.value,
        explanation: explanation.value,
        answer: m === 'mcq' ? Number(answer.value) : (m === 'matching' ? 'matching' : answer.value)
      };
      if (DRAWN_SET.has(m)) {
        q.canvas_preset = preset.value;
        q.rubric = { version: 'v1', criteria: rubric.value };
      }
      if (m === 'mcq') q.choices = choices.value.split(/\r?\n/).filter(line => line.trim());
      if (m === 'matching') {
        const pairs = choices.value.split(/\r?\n/).filter(l => l.includes('|')).map(line => {
          const [left, ...rest] = line.split('|');
          return { left: left.trim(), right: rest.join('|').trim() };
        });
        if (pairs.length < 2) throw new Error('ต้องมีอย่างน้อย 2 คู่ (คั่นด้วย | )');
        q.answer_spec = { pairs };
      }
      if (file.files[0]) {
        if (file.files[0].size > 1048576) throw new Error('ภาพต้องมีขนาดไม่เกิน 1 MB');
        q.figure_data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file.files[0]);
        });
      }
      const scope = target.read();
      const fingerprint = JSON.stringify({ scope, q });
      if (fingerprint !== previous) { requestId = crypto.randomUUID(); previous = fingerprint; }
      const result = await api('/hub/questions', requestOptions('POST', { ...scope, question: q, request_id: requestId }));
      if (!result.ids.length) { status.textContent = result.rows[0]?.hint || 'โจทย์ซ้ำ'; return; }
      dialog.close();
      choose({ subject_id: scope.subject_id, chapter_id: scope.chapter_id, subtopic_id: scope.subtopic_id }, { question_id: result.ids[0] }, 'questions');
      refreshDashboard().catch(() => {});
    } catch (error) { status.textContent = message(error); }
    finally { save.disabled = false; }
  });

  form.append(save, status);
  body.append(form);
  display();
}

function openSandbox() {
  const { dialog, body } = drawer('กระดานวาด & วงจรไฟฟ้า Sandbox');
  let sandboxMode = 'canvas';
  let active, simCtrl, tool = 'pen';

  const modeSwitch = node('div', '', 'tools');
  const stageArea = node('div', '', '');
  const canvasBtn = button('กระดานวาด STEM (11 รูปแบบ)', () => { sandboxMode = 'canvas'; mountSandbox(); }, 'chip-btn');
  const circuitBtn = button('แผงจำลองวงจรไฟฟ้า DC (Level 2)', () => { sandboxMode = 'circuit'; mountSandbox(); }, 'chip-btn');
  modeSwitch.append(canvasBtn, circuitBtn);
  body.append(modeSwitch, stageArea);

  dialog.addEventListener('close', () => simCtrl?.destroy?.(), { once: true });

  function mountSandbox() {
    canvasBtn.setAttribute('aria-pressed', String(sandboxMode === 'canvas'));
    circuitBtn.setAttribute('aria-pressed', String(sandboxMode === 'circuit'));
    simCtrl?.destroy?.();
    simCtrl = null;

    if (sandboxMode === 'circuit' && window.StemCircuitSim) {
      dialog.classList.add('is-fullscreen');
      const wrap = node('div', '', '');
      const dlRow = node('div', '', 'tools');
      simCtrl = StemCircuitSim.mount(wrap, StemCircuitMNA.PRESET_CIRCUITS.voltage_divider);
      dlRow.append(button('ดาวน์โหลด PNG วงจร', () => {
        const link = document.createElement('a');
        link.href = simCtrl.exportPngDataUrl();
        link.download = '3pstem-circuit.png';
        link.click();
      }, 'primary'));
      stageArea.replaceChildren(dlRow, wrap);
      return;
    }

    dialog.classList.remove('is-fullscreen');
    const toolbar = node('div', '', 'canvas-tools');
    const holder = node('div', '', 'sandbox-board');
    const background = dropdown([['', 'ไม่มีรูปพื้นหลัง'], ['triangle', 'สามเหลี่ยมเรขาคณิต']]);
    const pattern = dropdown(CANVAS_PRESET_LABELS);
    const ink = dropdown([['#163a55', 'น้ำเงิน'], ['#d81e35', 'แดง'], ['#167c52', 'เขียว'], ['#713baf', 'ม่วง']]);
    const width = dropdown([[2, '2 px'], [4, '4 px'], [8, '8 px'], [12, '12 px']], '4');
    for (const [label, control] of [['พื้นหลัง', background], ['ลายกระดาษ', pattern], ['สีปากกา', ink], ['ความหนา', width]]) {
      control.setAttribute('aria-label', label);
      toolbar.append(control);
    }
    const sample = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640"><path d="M200 470 L760 470 L430 150 Z" fill="none" stroke="#879ca0" stroke-width="4"/></svg>');
    function create() {
      const board = document.createElement('canvas'); board.setAttribute('aria-label', 'กระดานวาด Sandbox');
      holder.replaceChildren(board);
      active = StemCanvas.create(board, background.value === 'triangle' ? sample : '');
      configure();
    }
    function configure() {
      Object.assign(active.settings, { tool, width: Number(width.value), color: ink.value, paper: pattern.value });
      active.refresh();
    }
    for (const [key, label] of [['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้นตรง'], ['arrow', 'ลูกศร'], ['rect', 'สี่เหลี่ยม'], ['circle', 'วงกลม'], ['text', 'ข้อความ'], ['eraser', 'ยางลบ']]) {
      const control = button(label, el => {
        tool = key;
        toolbar.querySelectorAll('[data-sandbox-tool]').forEach(btn => btn.setAttribute('aria-pressed', String(btn === el)));
        configure();
      });
      control.dataset.sandboxTool = key; control.setAttribute('aria-pressed', String(tool === key)); toolbar.append(control);
    }
    const snapBtn = button('Snap กริด', el => {
      active.settings.snapGrid = !active.settings.snapGrid;
      el.setAttribute('aria-pressed', String(active.settings.snapGrid));
    }, 'btn-quiet');
    snapBtn.setAttribute('aria-pressed', 'false');
    toolbar.append(snapBtn, button('ย้อนกลับ', () => active.undo()), button('ทำซ้ำ', () => active.redo()), button('ล้างเส้น', () => active.clear()),
      button('ดาวน์โหลด PNG', async () => {
        const link = document.createElement('a'), url = URL.createObjectURL(await active.png());
        link.href = url; link.download = '3pstem-sandbox.png'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }));
    background.addEventListener('change', () => {
      if (active.hasInk() && !window.confirm('เปลี่ยนพื้นหลังและเริ่มกระดานใหม่หรือไม่')) { background.value = holder.dataset.background || ''; return; }
      holder.dataset.background = background.value;
      create();
    });
    for (const control of [pattern, ink, width]) control.addEventListener('change', configure);
    stageArea.replaceChildren(toolbar, holder);
    create();
  }

  mountSandbox();
}

function openImportCenter(initialTab = 'bulk') {
  if (window.StemImportCenter) {
    window.StemImportCenter.open({
      initialTab,
      api,
      requestOptions,
      message,
      getTaxonomy: () => state.taxonomy,
      onImported: nextTax => {
        if (nextTax) {
          state.taxonomy = nextTax;
          if (typeof buildTaxonomy === 'function') buildTaxonomy();
        }
        refreshDashboard().catch(() => {});
        if (state.tab === 'questions' || state.tab === 'overview') reload().catch(() => {});
      },
      onOpenManual: () => openCreate(),
      onOpenPdf: () => $('add')?.click(),
      onOpenAiImport: () => openImport()
    });
    return;
  }
  openImport();
}

for (const [id, action] of [['hub-create', openCreate], ['hub-import', () => openImportCenter()], ['hub-prompt', () => openPrompt()], ['hub-sandbox', openSandbox]]) {
  $(id)?.addEventListener('click', () => { if (id === 'hub-sandbox' || state.taxonomy) action(); });
}
