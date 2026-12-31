(function (host) {
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? ''));
  const renderMath = markdown => (host.StemMath
    ? host.StemMath.render(markdown || '', part => part
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>'))
    : esc(markdown));

  const DRAWN_FORMATS = new Set([
    'freehand', 'canvas_draw', 'circuit_sim', 'geometry_board',
    'coordinate_plot', 'fbd_physics', 'chem_sketch', 'pathway_annotate'
  ]);

  const FORMAT_LABELS = {
    mcq: 'ปรนัย', short: 'ตอบสั้น', true_false: 'ถูก/ผิด', matching: 'จับคู่',
    freehand: 'แสดงวิธีทำ', canvas_draw: 'วาดอิสระ', circuit_sim: 'วงจรไฟฟ้า',
    geometry_board: 'เรขาคณิต', coordinate_plot: 'กราฟพิกัด',
    fbd_physics: 'แผนภาพแรง FBD', chem_sketch: 'โครงสร้างเคมี', pathway_annotate: 'แผนผังชีววิทยา'
  };

  const LETTERS = ['ก', 'ข', 'ค', 'ง', 'จ'];

  function questionFormat(question) {
    for (const value of [question.stem_format, question.response_mode, question.question_type]) {
      if (value === 'short_answer') return 'short';
      if (value === 'subjective') return 'freehand';
      if (Object.hasOwn(FORMAT_LABELS, value)) return value;
    }
    return question.choices?.length >= 2 ? 'mcq' : 'short';
  }

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function renderRichBody(content, tableMd = '') {
    let text = String(content || '').trim();
    if (tableMd && tableMd.includes('|') && !text.includes(tableMd)) {
      text = text ? `${text}\n\n${tableMd}` : tableMd;
    }
    return renderMath(text);
  }

  function figureUrl(q) {
    if (typeof q.figure_img === 'string' && /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(q.figure_img)) return q.figure_img;
    if ((q.has_figure || q.figure_asset_id || q.figure_url || q.figure_img) && /^\d+$/.test(String(q.id))) {
      return '/bff/questions/' + encodeURIComponent(q.id) + '/figure';
    }
    return '';
  }

  function needsReview(res) {
    return res?.status === 'needs_review' || res?.verdict === 'needs_review';
  }

  function toRunnerGradeResult(q, res, defaultStatus = 'wrong') {
    const verdict = needsReview(res) ? 'needs_review' : res.verdict ||
      (['correct', 'partial', 'wrong', 'incorrect', 'pending', 'grading'].includes(res.status) ? res.status : (res.is_correct ? 'correct' : defaultStatus));
    const status = verdict === 'correct'
      ? 'correct'
      : verdict === 'partial'
        ? 'partial'
        : verdict === 'needs_review'
          ? 'needs_review'
          : ['pending', 'grading'].includes(verdict) ? verdict : 'wrong';
    return {
      status,
      is_correct: verdict === 'needs_review' ? false : verdict === 'correct' || Boolean(res.is_correct),
      verdict,
      score: verdict === 'needs_review' ? null : res.score ?? res.score_awarded ?? (res.is_correct ? 1 : 0),
      resolved_at_step: res.resolved_at_step ?? 2,
      tokens_used: Number(res.tokens_used || 0),
      error_tags: !needsReview(res) && Array.isArray(res.error_tags) ? res.error_tags : [],
      error_tag_labels: !needsReview(res) && Array.isArray(res.error_tag_labels) ? res.error_tag_labels : [],
      key_suspected: Boolean(res.key_suspected),
      first_error_step: needsReview(res) ? null : res.first_error_step || null,
      step_trace: res.step_trace || null,
      feedback_th: res.feedback_th || '',
      rubric_steps: Array.isArray(res.rubric_steps) ? res.rubric_steps : [],
      confidence_rating: res.confidence_rating ?? null,
      is_high_confidence_miss: Boolean(res.is_high_confidence_miss),
      correct_answer: needsReview(res) ? '' : res.correct_answer || q.answer || '',
      explanation: res.explanation || '',
      explanation_th: res.explanation_th || '',
      solution_diagrams: res.solution_diagrams
    };
  }


  const SCAFFOLDING_LABELS_TH = {
    LOW_FLOOR_WORKED: 'ฝึกพื้นฐาน',
    HIGH_CEILING_FADED_QPOCER: 'เริ่มคล่อง',
    WIDE_WALLS_PF_CER: 'ประยุกต์ได้',
    MASTERED_TRANSFER_FSRS: 'ชำนาญ'
  };

  const SUBJECT_LABELS_TH = {
    math: 'คณิตศาสตร์',
    physics: 'ฟิสิกส์',
    chemistry: 'เคมี',
    biology: 'ชีววิทยา',
    social: 'สังคมศึกษา',
    economics: 'เศรษฐศาสตร์',
    geography: 'ภูมิศาสตร์',
    astronomy: 'ดาราศาสตร์',
    english: 'ภาษาอังกฤษ'
  };

  const CHAPTER_LABELS_TH = {
    'math.algebra': 'คณิตศาสตร์ · พีชคณิต',
    'math.calculus': 'คณิตศาสตร์ · แคลคูลัส',
    'math.geometry': 'คณิตศาสตร์ · เรขาคณิต',
    'math.trigonometry': 'คณิตศาสตร์ · ตรีโกณมิติ',
    'math.vectors': 'คณิตศาสตร์ · เวกเตอร์และเมทริกซ์',
    'math.probability': 'คณิตศาสตร์ · ความน่าจะเป็นและสถิติ',
    'math.number_theory': 'คณิตศาสตร์ · ทฤษฎีจำนวน',
    'physics.mechanics': 'ฟิสิกส์ · กลศาสตร์',
    'physics.waves': 'ฟิสิกส์ · คลื่นและแสง',
    'physics.electricity': 'ฟิสิกส์ · ไฟฟ้าและแม่เหล็ก',
    'physics.thermo': 'ฟิสิกส์ · อุณหพลศาสตร์และของไหล',
    'physics.modern': 'ฟิสิกส์ · ฟิสิกส์ยุคใหม่',
    'chemistry.structure': 'เคมี · โครงสร้างอะตอมและพันธะ',
    'chemistry.stoichiometry': 'เคมี · ปริมาณสารสัมพันธ์',
    'chemistry.kinetics': 'เคมี · จลนพลศาสตร์และสมดุล',
    'chemistry.organic': 'เคมี · เคมีอินทรีย์',
    'biology.cell': 'ชีววิทยา · เซลล์และพันธุศาสตร์',
    'biology.physiology': 'ชีววิทยา · สรีรวิทยาและระบบนิเวศ'
  };

  function formatScaffoldingLabel(mode) {
    return SCAFFOLDING_LABELS_TH[mode] || SCAFFOLDING_LABELS_TH.LOW_FLOOR_WORKED;
  }

  function formatChapterLabel(chapterId, taxonomy = null) {
    const raw = String(chapterId || '').trim();
    if (!raw) return '';
    const tax = taxonomy || host.state?.taxonomy;
    if (tax && Array.isArray(tax.subjects)) {
      for (const subj of tax.subjects) {
        const ch = (subj.chapters || []).find(item => item.id === raw);
        if (ch) return `${subj.name_th || subj.id} · ${ch.name_th || ch.id}`;
      }
    }
    if (Object.hasOwn(CHAPTER_LABELS_TH, raw)) return CHAPTER_LABELS_TH[raw];
    const [subjKey, chKey] = raw.split('.');
    if (subjKey && Object.hasOwn(SUBJECT_LABELS_TH, subjKey)) {
      return chKey ? `${SUBJECT_LABELS_TH[subjKey]} · ${chKey.replace(/[_-]+/g, ' ')}` : SUBJECT_LABELS_TH[subjKey];
    }
    return raw.replace(/[._-]+/g, ' ');
  }

  function formatDifficultyLabel(score) {
    if (score === null || score === undefined || score === '') return '';
    const num = Number(score);
    if (!Number.isFinite(num) || num <= 0) return '';
    const normalized = num > 5 ? Math.min(5, Math.max(1, Math.round((num / 2) * 10) / 10)) : Math.min(5, Math.max(1, Math.round(num * 10) / 10));
    const display = Number.isInteger(normalized) ? String(normalized) : String(normalized);
    return `ระดับความยาก ${display}/5`;
  }

  function renderDifficultyPill(score) {
    const label = formatDifficultyLabel(score);
    if (!label) return null;
    const num = Number(score);
    const tier = num >= 4.5 ? 'is-t5' : num >= 3.5 ? 'is-t4' : num >= 2.5 ? 'is-t3' : num >= 1.5 ? 'is-t2' : 'is-t1';
    return el('span', `diff-badge ${tier} tabular-num`, label);
  }

  function resolveQpcerAutoState(scaffoldingMode) {
    const allowed = ['LOW_FLOOR_WORKED', 'HIGH_CEILING_FADED_QPOCER', 'WIDE_WALLS_PF_CER', 'MASTERED_TRANSFER_FSRS'];
    const mode = allowed.includes(scaffoldingMode) ? scaffoldingMode : 'LOW_FLOOR_WORKED';
    // Phase 5.2 Button Diet: collapsed by default so stem & choices stay uninterrupted; manual toggle expands on demand
    const expanded = false;
    return { mode, expanded };
  }

  function resolveQpcerDisplayState(scaffoldingMode, manualOverride) {
    const auto = resolveQpcerAutoState(scaffoldingMode);
    if (typeof manualOverride === 'boolean') {
      return { mode: auto.mode, expanded: manualOverride, overridden: true };
    }
    return { mode: auto.mode, expanded: auto.expanded, overridden: false };
  }

  const PRACTICE_SESSION_KEY = '3pstem:practice-session';

  function savePracticeSession(snapshot) {
    try {
      if (typeof sessionStorage === 'undefined') return;
      if (!snapshot) sessionStorage.removeItem(PRACTICE_SESSION_KEY);
      else sessionStorage.setItem(PRACTICE_SESSION_KEY, JSON.stringify(snapshot));
    } catch {}
  }

  function loadPracticeSession() {
    try {
      if (typeof sessionStorage === 'undefined') return null;
      const raw = sessionStorage.getItem(PRACTICE_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function selectLabVersion(versions, selectedKey) {
    const available = versions.filter(item => item.review_status !== 'archived');
    return available.find(item => item.lab_key === selectedKey) || available.find(item => item.is_primary) || null;
  }

  function launchSet({
    set = {}, questions = [], api, requestOptions, message,
    onDone, onNextSet, forceSplit = false, practiceLab, openPrompt, openImport,
    mountContainer = null, onExit = null, initialState = null
  }) {
    if (!Array.isArray(questions) || !questions.length) {
      return null;
    }

    const isPageMode = Boolean(mountContainer);
    const runnerMode = set.runner_mode === 'exam' ? 'exam' : 'practice';
    const dialog = document.createElement(isPageMode ? 'section' : 'dialog');
    dialog.className = isPageMode ? 'focus-runner-page' : 'focus-runner-dialog';
    dialog.setAttribute('aria-label', set.title || 'หน้าฝึกโจทย์');
    document.body.dataset.focusRunner = '1';

    let idx = Number.isInteger(initialState?.idx)
      ? Math.max(0, Math.min(questions.length - 1, initialState.idx))
      : 0;
    let totalSec = Number.isFinite(initialState?.totalSec)
      ? Number(initialState.totalSec)
      : (runnerMode === 'exam' ? Math.max(60, (Number(set.duration_min) || 30) * 60) : 0);
    let paused = false;
    let splitOpen = false;
    let paletteOpen = false;
    let finished = false;
    let submittingExam = false;
    let examSnapshot = null;
    const examRequestId = Date.now() + '-' + Math.random().toString(36).slice(2);
    let timerId = null;

    const timings = new Map(Array.isArray(initialState?.timings) ? initialState.timings : []);
    const answers = new Map(Array.isArray(initialState?.answers) ? initialState.answers : []);
    const results = new Map(Array.isArray(initialState?.results) ? initialState.results : []);
    const flagged = new Set(Array.isArray(initialState?.flagged) ? initialState.flagged : []);
    const widgets = new Map();
    const scratches = new Map();
    const activeLabIds = new Map();
    const deletedLabIds = new Set();
    const leftModes = new Map(); // q.id -> 'custom' | 'auto' | 'canvas'
    const rightTabs = new Map(); // q.id -> 'solve' | 'notes' | 'lab'
    const langModes = new Map(); // q.id -> 'th' | 'en'
    const solLangModes = new Map(); // q.id -> 'th' | 'en'
    const chapterHubCache = new Map();
    const uploadedProofs = new Map(); // q.id -> File
    const writtenTexts = new Map(); // q.id -> string
    const crystallizedIds = new Set();
    const bktMasteryByTopic = new Map();
    const qpcerOverrides = new Map(); // q.id -> boolean
    const readerSegStates = new Map(); // q.id -> boolean
    const socraticDrafts = new Map(); // q.id -> string
    const socraticThreads = new Map(); // q.id -> thread_id
    const socraticModes = new Map(); // q.id -> mode
    const socraticDepths = new Map(); // q.id -> depth
    const confidenceRatings = new Map(); // q.id -> 1..5
    let masteryLoaded = false;
    const microRest = (runnerMode !== 'exam' && host.StemMasteryUI?.createMicroRestController)
      ? host.StemMasteryUI.createMicroRestController({ focusSec: 2100, breakSec: 300, snoozeSec: 600, enabled: true })
      : null;
    let activeLeftInstance = null;
    let sheetViewer = null;
    const clearSheet = () => { sheetViewer?.dispose(); sheetViewer = null; };
    let disposed = false;
    let lastRecordedQuestion = '';

    // Non-blocking BKT mastery fetch to drive 5E-QPOCER scaffolding automatically
    if (typeof api === 'function') {
      Promise.resolve()
        .then(() => fetch('/bff/learning/mastery', { credentials: 'same-origin' }))
        .then(r => (r && r.ok ? r.json() : null))
        .then(data => {
          if (!data || !Array.isArray(data.items)) return;
          for (const it of data.items) {
            if (it?.topic_id) bktMasteryByTopic.set(String(it.topic_id), it);
          }
          masteryLoaded = true;
        })
        .catch(() => {});
    }

    // HUD Bar
    const hud = el('header', 'fr-hud');
    const hudLeft = el('div', 'fr-hud-group');
    const modePill = el('span', 'pill-tag', runnerMode === 'exam' ? 'สอบจับเวลาจริง' : 'ฝึกทีละข้อ');
    const titleEl = el('strong', 'fr-title', set.title || 'ชุดฝึก 3PSTEM');
    hudLeft.append(modePill, titleEl);

    const hudRight = el('div', 'fr-hud-group');
    const counterPill = el('span', 'pill-tag is-subtle tabular-num', `ข้อ 1 / ${questions.length}`);
    const timerPill = el('span', 'pill-tag is-subtle tabular-num fr-timer', fmtSec(totalSec));
    const pauseBtn = el('button', 'btn-quiet', 'พักเวลา');
    pauseBtn.type = 'button';
    const labSplitBtn = el('button', 'chip-btn', 'เปิดคู่กับ Lab (L)');
    labSplitBtn.type = 'button';
    labSplitBtn.setAttribute('aria-pressed', 'false');
    const scratchBtn = el('button', 'chip-btn', 'กระดาษทด (S)');
    scratchBtn.type = 'button';
    scratchBtn.setAttribute('aria-pressed', 'false');
    const navToggleBtn = el('button', 'chip-btn', 'กระดาษคำตอบ');
    navToggleBtn.type = 'button';
    const exitBtn = el('button', 'btn-quiet', 'ออก');
    exitBtn.type = 'button';
    hudRight.append(counterPill, timerPill, pauseBtn, labSplitBtn, scratchBtn, navToggleBtn, exitBtn);
    if (host.StemSheets && runnerMode !== 'exam') {
      const readPdf=el('button','chip-btn','PDF');
      readPdf.type='button';
      readPdf.setAttribute('aria-label','เปิด PDF คู่กับโจทย์');
      readPdf.addEventListener('click',()=>setSplitState(true,'pdf'));
      hudRight.insertBefore(readPdf,navToggleBtn);
    }
    hud.append(hudLeft, hudRight);

    const paletteDrawer = el('div', 'fr-palette');
    paletteDrawer.hidden = true;
    paletteDrawer.id = 'fr-answer-sheet';
    paletteDrawer.setAttribute('role', 'region');
    paletteDrawer.setAttribute('aria-label', 'กระดาษคำตอบ');
    navToggleBtn.setAttribute('aria-expanded', 'false');
    navToggleBtn.setAttribute('aria-controls', paletteDrawer.id);

    // Adaptive Split Body: Centered Single Card OR Left Visual Stage (58%) + Right 3-Tab Panel (42%)
    const bodyWrap = el('div', 'fr-body');
    const dockPane = el('aside', 'fr-dock-pane');
    dockPane.hidden = true;
    const dockHead = el('div', 'copilot-docked-head');
    const dockLabel = el('strong', '', 'STEM Copilot');
    const dockClose = el('button', 'btn-quiet', 'ปิด');
    dockClose.type = 'button';
    dockHead.append(dockLabel, dockClose);
    const dockHost = el('div', 'fr-copilot-dock');
    dockPane.append(dockHead, dockHost);
    const dockBtn = el('button', 'chip-btn fr-dock-toggle', 'ถาม AI');
    dockBtn.type = 'button';
    dockBtn.setAttribute('aria-pressed', 'false');
    if (runnerMode !== 'exam') hudRight.insertBefore(dockBtn, exitBtn);
    let docked = null, dockQuestion = null;
    function setDockState(open, q = questions[idx], prompt = '') {
      if (runnerMode === 'exam' || disposed || finished) return;
      dockPane.hidden = !open;
      bodyWrap.classList.toggle('has-dock', open);
      dockBtn.setAttribute('aria-pressed', String(open));
      if (!open) return;
      if (docked && dockQuestion === q.id) { if (prompt) docked.setPrompt(prompt); return; }
      docked?.unmount();
      dockQuestion = q.id;
      const label = 'Q#' + q.id + ' · ' + (q.title || 'โจทย์');
      docked = host.StemCopilot?.mountDocked(dockHost, host.StemStore, {
        api, requestOptions, message, target: { chapter_id: q.stem_chapter_id, question_id: q.id },
        questionId: q.id, initialPrompt: prompt, label
      });
    }
    dockBtn.addEventListener('click', () => setDockState(dockPane.hidden));
    dockClose.addEventListener('click', () => setDockState(false));

    const visualStage = el('aside', 'fr-visual-stage');
    visualStage.hidden = true;
    const vsHead = el('div', 'fr-vs-head');
    const vsModes = el('div', 'tools fr-vs-modes');
    const vsActions = el('div', 'tools fr-vs-actions');
    vsHead.append(vsModes, vsActions);
    const vsMount = el('div', 'fr-vs-mount');
    visualStage.append(vsHead, vsMount);

    const stageScroll = el('div', 'fr-stage');
    const cardHost = el('div', 'fr-card-host');
    stageScroll.append(cardHost);

    const divider = el('div', 'fr-divider');
    divider.tabIndex = 0;
    divider.hidden = true;
    divider.setAttribute('role', 'separator');
    divider.setAttribute('aria-label', 'ปรับสัดส่วน Lab และโจทย์');
    divider.setAttribute('aria-orientation', 'vertical');
    divider.setAttribute('aria-valuemin', '30');
    divider.setAttribute('aria-valuemax', '70');
    const presets = el('select', 'fr-split-presets');
    presets.setAttribute('aria-label', 'สัดส่วน Lab และโจทย์');
    presets.hidden = true;
    const splitPresets = [['50', '50/50'], ['40', '40/60'], ['70', 'เน้น Lab'], ['30', 'เน้นโจทย์']];
    presets.add(new Option('สัดส่วนจอ', ''));
    for (const [value, label] of splitPresets) presets.add(new Option(label, value));
    hudRight.insertBefore(presets, scratchBtn);
    let splitRatio = 50;
    function resizeSplit(value) {
      splitRatio = Math.round(Math.max(30, Math.min(70, value)));
      bodyWrap.style.setProperty('--study-split', splitRatio + '%');
      bodyWrap.style.setProperty('--study-dock-fraction', splitRatio + 'fr');
      bodyWrap.style.setProperty('--study-question-fraction', (100 - splitRatio) + 'fr');
      divider.setAttribute('aria-valuenow', String(splitRatio));
      presets.value = splitPresets.some(([key]) => Number(key) === splitRatio) ? String(splitRatio) : '';
    }
    resizeSplit(50);
    presets.addEventListener('change', () => { if (presets.value) resizeSplit(Number(presets.value)); });
    divider.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      divider.setPointerCapture(event.pointerId);
      divider.focus();
    });
    divider.addEventListener('pointermove', event => {
      if (!divider.hasPointerCapture(event.pointerId)) return;
      const bounds = bodyWrap.getBoundingClientRect();
      const width = bounds.width - (dockPane.hidden ? 0 : dockPane.offsetWidth);
      if (width) resizeSplit(100 * (event.clientX - bounds.left) / width);
    });
    divider.addEventListener('pointerup', () => {
      const nearest = splitPresets.map(([key]) => Number(key))
        .find(value => Math.abs(value - splitRatio) <= 3);
      if (nearest) resizeSplit(nearest);
    });
    divider.addEventListener('keydown', event => {
      const step = { ArrowLeft: splitRatio - 5, ArrowRight: splitRatio + 5, Home: 30, End: 70 }[event.key];
      if (step == null) return;
      event.preventDefault();
      resizeSplit(step);
    });
    bodyWrap.append(visualStage, divider, stageScroll, dockPane);

    // Sticky Bottom Bar (3PApply Style)
    const foot = el('footer', 'fr-foot fr-footer');
    const prevBtn = el('button', 'fr-nav-btn', '← ข้อก่อนหน้า');
    prevBtn.type = 'button';
    const centerBtn = el('button', 'primary fr-primary-btn', 'ตรวจคำตอบข้อนี้ + เก็บสถิติ');
    centerBtn.type = 'button';
    const nextBtn = el('button', 'fr-nav-btn', 'ข้อถัดไป →');
    nextBtn.type = 'button';
    foot.append(prevBtn, centerBtn, nextBtn);

    const persistSession = () => {
      if (!isPageMode) return;
      if (finished) {
        savePracticeSession(null);
        return;
      }
      savePracticeSession({
        set,
        questions,
        forceSplit,
        idx,
        totalSec,
        timings: Array.from(timings.entries()),
        answers: Array.from(answers.entries()).filter(([, v]) => v !== '__file__'),
        results: Array.from(results.entries()),
        flagged: Array.from(flagged),
        updated_at: Date.now()
      });
    };

    const restBanner = el('div', 'fr-micro-rest-banner');
    restBanner.hidden = true;
    restBanner.setAttribute('role', 'status');
    dialog.append(hud, restBanner, paletteDrawer, bodyWrap, foot);
    if (isPageMode) {
      mountContainer.replaceChildren(dialog);
    } else {
      document.body.append(dialog);
      dialog.showModal();
    }
    if (host.StemSheets) host.dispatchEvent(new Event('stem:focus-layout'));

    const cleanup = () => {
      if (disposed) return;
      persistSession();
      disposed = true;
      docked?.unmount();
      host.StemThaiReader?.stopSpeaking?.();
      try { if (typeof host.speechSynthesis !== 'undefined') host.speechSynthesis.cancel(); } catch {}
      clearSheet();
      if (timerId) clearInterval(timerId);
      timerId = null;
      microRest?.reset?.();
      activeLeftInstance?.destroy?.();
      activeLeftInstance = null;
      host.StemDiagrams?.disposeWithin?.(dialog);
      delete document.body.dataset.focusRunner;
      window.removeEventListener('keydown', onKeyDown);
      dialog.remove();
    };
    const closeRunner = ({ clearSaved = false } = {}) => {
      if (clearSaved) savePracticeSession(null);
      if (isPageMode) {
        cleanup();
        onExit?.();
      } else {
        dialog.close();
      }
    };
    if (!isPageMode) {
      dialog.addEventListener('close', cleanup, { once: true });
    }

    const isDrawn = q => DRAWN_FORMATS.has(questionFormat(q));
    const hasCustomAlwaysLab = q => Array.isArray(q.diagrams) && q.diagrams.some(d => (d.visibility || 'always') !== 'solution_only');

    // Refresh the primary selection even when resuming a locally saved session.
    const loadedDiagramIds = new Set(initialState ? [] : questions.filter(q => q._freshLabResponse).map(q => q.id));
    const versionRefreshPending = new Set(questions.filter(q => !loadedDiagramIds.has(q.id) &&
      (q.lab_version_count || Array.isArray(q.dual_labs?.versions) || (initialState && q.has_lab))).map(q => q.id));

    async function ensureQuestionDiagrams(q) {
      if (!q || !api || loadedDiagramIds.has(q.id)) return;
      loadedDiagramIds.add(q.id);
      try {
        const incSol = set.include_solution_diagrams ? '?include_solution=1' : '';
        const tasks = [
          Number(q.diagram_count || 0) > 0 ? api('/questions/' + encodeURIComponent(q.id) + '/diagrams' + incSol).catch(() => null) : Promise.resolve(null),
          api('/questions/' + encodeURIComponent(q.id) + '/labs').catch(() => null)
        ];
        const [res, dualRes] = await Promise.all(tasks);
        if (Array.isArray(res?.items)) {
          q.diagrams = res.items;
        }
        q.hidden_solution_diagrams = Number(res?.hidden_solution_diagrams || 0);
        if (dualRes?.ok) {
          versionRefreshPending.delete(q.id);
          q.dual_labs = {
            ...dualRes,
            question_labs: Array.isArray(dualRes.question_labs) ? dualRes.question_labs : (Array.isArray(dualRes.items) ? dualRes.items : []),
            chapter_labs: Array.isArray(dualRes.chapter_labs) ? dualRes.chapter_labs : [],
            chapter_diagrams: Array.isArray(dualRes.chapter_diagrams) ? dualRes.chapter_diagrams : []
          };
        }
        if (!dualRes?.ok) loadedDiagramIds.delete(q.id);
        if (questions[idx]?.id === q.id && !finished && !disposed) {
          const hasQLab = Boolean(q.dual_labs?.versions?.length || q.diagrams?.length || q.dual_labs?.question_labs?.length);
          const hasChLab = Boolean(q.dual_labs?.chapter_labs?.length || q.dual_labs?.chapter_diagrams?.length);
          if (hasQLab && !['pdf', 'canvas'].includes(leftModes.get(q.id)) && (q.dual_labs?.versions?.length || q.verified_labs?.length || hasCustomAlwaysLab(q) || q.dual_labs?.question_labs?.length || set.include_solution_diagrams)) {
            leftModes.set(q.id, 'question_lab');
            setSplitState(true, 'question_lab');
          } else if (splitOpen) {
            if (hasChLab && !hasQLab && leftModes.get(q.id) !== 'canvas' && leftModes.get(q.id) !== 'pdf') {
              leftModes.set(q.id, 'chapter_lab');
            }
            renderVisualStage(q);
          }
          if (rightTabs.get(q.id) === 'lab') widgets.get(q.id)?.refreshLabControlsPane?.();
        }
      } catch {}
    }

    function ensureScratch(q) {
      if (scratches.has(q.id)) return scratches.get(q.id);
      const wrap = el('div', 'fr-scratch-slot');
      const tools = el('div', 'canvas-tools');
      const board = document.createElement('canvas');
      board.setAttribute('aria-label', `กระดาษทดข้อ ${q.id}`);
      let ctrl = null;
      ctrl = host.StemCanvas
        ? host.StemCanvas.create(board, figureUrl(q), () => {
          if (!ctrl || !isDrawn(q)) return;
          if (ctrl.hasInk()) answers.set(q.id, '__canvas__');
          else if (answers.get(q.id) === '__canvas__') answers.delete(q.id);
          syncBottomActions();
          renderPalette();
        })
        : null;
      if (ctrl) {
        ctrl.settings.paper = q.canvas_preset || (isDrawn(q) ? 'lined' : 'dot');
        ctrl.refresh();
        for (const [tId, tLbl] of [['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้น'], ['arrow', 'ลูกศร'], ['eraser', 'ยางลบ']]) {
          const tb = el('button', 'btn-quiet', tLbl);
          tb.type = 'button';
          tb.dataset.tool = tId;
          tb.setAttribute('aria-pressed', String(tId === 'pen'));
          tb.addEventListener('click', () => {
            ctrl.settings.tool = tId;
            tools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b === tb)));
          });
          tools.append(tb);
        }
        const presetSel = document.createElement('select');
        presetSel.className = 'compact-select';
        for (const pid of (host.StemCanvas.CANVAS_PRESETS || ['dot', 'lined', 'grid', 'blank', 'coordinate_plane', 'geometry_board'])) {
          presetSel.append(new Option(pid, pid));
        }
        presetSel.value = ctrl.settings.paper;
        presetSel.addEventListener('change', () => {
          ctrl.settings.paper = presetSel.value;
          ctrl.refresh();
        });
        const undoB = el('button', 'btn-quiet', 'ย้อน');
        undoB.type = 'button'; undoB.addEventListener('click', () => ctrl.undo());
        const clearB = el('button', 'btn-quiet', 'ล้าง');
        clearB.type = 'button'; clearB.addEventListener('click', () => ctrl.clear());
        tools.append(presetSel, undoB, clearB);
        if (runnerMode !== 'exam') {
          const gradeCanvasBtn = el('button', 'primary', 'ส่งลายมือบนกระดานทดให้ AI ตรวจ (Step 3–4)');
          gradeCanvasBtn.type = 'button';
          gradeCanvasBtn.addEventListener('click', () => submitCanvasFor4Step(q, gradeCanvasBtn));
          tools.append(gradeCanvasBtn);
        }
      } else {
        wrap.append(el('p', 'hint', 'ไม่สามารถโหลดกระดานวาดได้ในขณะนี้'));
      }
      wrap.append(tools, board);
      const item = { wrap, ctrl };
      scratches.set(q.id, item);
      return item;
    }

    function setSplitState(open, preferredMode = '') {
      if (disposed) return;
      splitOpen = Boolean(open);
      bodyWrap.classList.toggle('is-split', splitOpen);
      visualStage.hidden = !splitOpen;
      divider.hidden = !splitOpen;
      presets.hidden = !splitOpen;
      if (!splitOpen) {
        clearSheet();
        activeLeftInstance?.destroy?.();
        activeLeftInstance = null;
        host.StemDiagrams?.disposeWithin?.(vsMount);
        vsMount.replaceChildren();
      }
      const curQ = questions[idx];
      if (curQ && preferredMode) leftModes.set(curQ.id, preferredMode);
      const curMode = curQ ? (leftModes.get(curQ.id) || 'auto') : 'auto';
      labSplitBtn.setAttribute('aria-pressed', String(splitOpen && curMode !== 'canvas'));
      scratchBtn.setAttribute('aria-pressed', String(splitOpen && curMode === 'canvas'));
      if (splitOpen && curQ && !finished) renderVisualStage(curQ);
    }

    function renderVisualStage(q, overrideAutoSpec = null) {
      clearSheet();
      activeLeftInstance?.destroy?.();
      activeLeftInstance = null;
      host.StemDiagrams?.disposeWithin?.(vsMount);

      const unlocked = results.has(q.id);
      const resDiagrams = unlocked ? (results.get(q.id)?.solution_diagrams || []) : [];
      const verified = (source, id) => !set.verified_lab_only || q.verified_labs?.some(item => item.source === source && String(item.id) === String(id));
      const diagrams = [...(practiceLab ? [practiceLab] : []), ...(q.diagrams || []), ...resDiagrams]
        .filter(item => verified('diagram', item.id));
      const seen = new Set(deletedLabIds);
      const qDiagrams = diagrams.filter(diagram => {
        const id = String(diagram.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const questionDualLabs = (q.dual_labs?.question_labs || q.dual_labs?.items || [])
        .filter(item => verified('resource', item.id));
      const chapterDualLabs = Array.isArray(q.dual_labs?.chapter_labs) ? q.dual_labs.chapter_labs : [];
      const chapterDiagrams = Array.isArray(q.dual_labs?.chapter_diagrams) ? q.dual_labs.chapter_diagrams : [];
      const versions = versionRefreshPending.has(q.id) ? [] : Array.isArray(q.dual_labs?.versions)
        ? q.dual_labs.versions.filter(item => item.review_status !== 'archived') : null;
      const qLabCount = versions ? versions.length : qDiagrams.length + questionDualLabs.length;
      const chLabCount = chapterDualLabs.length + chapterDiagrams.length;
      const fmt = questionFormat(q);

      let mode = overrideAutoSpec ? 'custom_plot' : leftModes.get(q.id);
      if (mode === 'custom') mode = 'question_lab';
      if (mode === 'auto') mode = qLabCount ? 'question_lab' : (chLabCount ? 'chapter_lab' : 'question_lab');
      if (!mode) {
        if (qLabCount) mode = 'question_lab';
        else if (chLabCount) mode = 'chapter_lab';
        else if (isDrawn(q)) mode = 'canvas';
        else mode = 'question_lab';
        leftModes.set(q.id, mode);
      }

      vsModes.replaceChildren();
      const modeChoices = [
        ['question_lab', !versions && qLabCount ? `แล็บประจำข้อ (${qLabCount})` : 'แล็บประจำข้อ'],
        ['chapter_lab', chLabCount ? `แล็บประจำบท (${chLabCount})` : 'แล็บประจำบท'],
        ['canvas', isDrawn(q) ? 'กระดาษแสดงวิธีทำ' : 'กระดานทด (Canvas)']
      ];

      for (const [mId, mLbl] of modeChoices) {
        const b = el('button', 'chip-btn', mLbl);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(mode === mId));
        b.addEventListener('click', () => {
          leftModes.set(q.id, mId);
          labSplitBtn.setAttribute('aria-pressed', String(splitOpen && mId !== 'canvas'));
          scratchBtn.setAttribute('aria-pressed', String(splitOpen && mId === 'canvas'));
          renderVisualStage(q);
        });
        vsModes.append(b);
      }

      vsActions.replaceChildren();
      if (!qLabCount && !versionRefreshPending.has(q.id)) {
        const queueBtn = el('button', 'btn-quiet', '+ ใส่คิวทำ Lab');
        if (host.StemLabQueueSync?.bindButton) {
          host.StemLabQueueSync.bindButton(queueBtn, q, {
            api,
            requestOptions,
            idleLabel: '+ ใส่คิวทำ Lab',
            onOpenLab: () => setSplitState(true, 'question_lab'),
            toast: msg => host.StemStudyHome?.toast?.(msg)
          });
        } else {
          queueBtn.type = 'button';
          queueBtn.disabled = Boolean(q._queuedLab);
          queueBtn.addEventListener('click', async () => {
            queueBtn.disabled = true;
            try {
              await api('/lab-queue/enqueue', requestOptions('POST', { question_id: q.id }));
              q._queuedLab = true;
              queueBtn.textContent = 'อยู่ในคิวแล้ว';
            } catch {
              queueBtn.disabled = false;
            }
          });
        }
        vsActions.append(queueBtn);
      }
      const hideBtn = el('button', 'btn-quiet', 'ซ่อน Lab');
      hideBtn.type = 'button';
      hideBtn.addEventListener('click', () => setSplitState(false));
      vsActions.append(hideBtn);
      if (host.StemSheets && runnerMode !== 'exam') {
        const pdfButton = el('button', 'chip-btn', mode === 'pdf' ? 'กลับไปที่ Lab' : 'เปิด PDF คู่กับโจทย์');
        pdfButton.type = 'button';
        pdfButton.addEventListener('click', () => setSplitState(true, mode === 'pdf' ? (qLabCount ? 'question_lab' : 'chapter_lab') : 'pdf'));
        vsActions.append(pdfButton);
      }

      vsMount.replaceChildren();
      if (!qLabCount && Number(q.hidden_solution_diagrams || 0) > 0 && !unlocked) {
        const hintBanner = el('div', 'fr-vs-banner');
        hintBanner.append(el('span', 'hint', `ข้อนี้มี Lab เฉลย ${q.hidden_solution_diagrams} ตัวที่จะปลดล็อกหลังตรวจคำตอบ (ระหว่างนี้ใช้แล็บประจำบทหรือกระดานทดได้)`));
        vsMount.append(hintBanner);
      }

      const renderStrictEmptyState = () => {
        const chLabel = q.stem_chapter_id ? formatChapterLabel(q.stem_chapter_id) : 'บทเรียนนี้';
        const emptyBox = el('section', 'fr-lab-empty');
        emptyBox.append(
          el('h4', '', 'ยังไม่มีแล็บประจำข้อและแล็บประจำบทสำหรับบทนี้'),
          el('p', '', `บทปัจจุบัน: ${chLabel} · ระบบจะไม่สุ่มเครื่องมือข้ามวิชาหรือข้ามบทมาแสดง เพื่อรักษาความตรงประเด็น คุณสามารถสร้างแล็บใหม่ให้ตรงข้อหรือตรงบท หรือสลับไปกระดานทดได้ทันที`)
        );
        const ctaRow = el('div', 'tools');
        if (host.StemAiLabStudio?.open) {
          const mkQLab = el('button', 'primary', '+ สร้าง Lab ประจำข้อ');
          mkQLab.type = 'button';
          mkQLab.addEventListener('click', () => host.StemAiLabStudio.open({
            scope: 'question',
            question_id: q.id,
            subject_id: q.stem_subject_id || '',
            chapter_id: q.stem_chapter_id || '',
            question: q
          }, async () => {
            loadedDiagramIds.delete(q.id);
            await ensureQuestionDiagrams(q);
          }));
          const mkChLab = el('button', '', '+ สร้าง Lab ประจำบท');
          mkChLab.type = 'button';
          mkChLab.addEventListener('click', () => host.StemAiLabStudio.open({
            scope: 'chapter',
            question_id: null,
            subject_id: q.stem_subject_id || '',
            chapter_id: q.stem_chapter_id || '',
            concept: chLabel
          }, async () => {
            loadedDiagramIds.delete(q.id);
            await ensureQuestionDiagrams(q);
          }));
          ctaRow.append(mkQLab, mkChLab);
        }
        const goCanvas = el('button', 'chip-btn', 'สลับไปกระดานทด (Canvas)');
        goCanvas.type = 'button';
        goCanvas.addEventListener('click', () => setSplitState(true, 'canvas'));
        // The stage toolbar already owns the queue action and its live status.
        ctaRow.append(goCanvas);
        emptyBox.append(ctaRow);
        vsMount.append(emptyBox);
      };

      try {
        if (mode === 'pdf' && host.StemSheets) {
          sheetViewer = host.StemSheets.mount(vsMount, { chapter: q.stem_chapter_id, api });
        } else if (mode === 'custom_plot' && overrideAutoSpec) {
          const toolBadge = el('div', 'fr-vs-banner');
          toolBadge.append(
            el('span', 'pill-tag is-subtle', overrideAutoSpec.label || 'Custom Equation Plotter'),
            el('span', 'hint', 'พล็อตสมการตามที่คุณระบุ · สลับกลับได้ทุกเมื่อ')
          );
          const stageHost = el('div', 'fr-vs-interactive-box');
          vsMount.append(toolBadge, stageHost);
          if (host.StemDiagrams?.mountRenderer) {
            activeLeftInstance = host.StemDiagrams.mountRenderer(stageHost, overrideAutoSpec.renderer, overrideAutoSpec.spec, { eager: true, inline: true });
          }
        } else if (mode === 'question_lab') {
          if (versionRefreshPending.has(q.id)) {
            vsMount.append(el('p', 'hint', 'กำลังโหลดเวอร์ชัน Lab หลัก…'));
          }
          if (versions?.length) {
            const selected = selectLabVersion(versions, activeLabIds.get(q.id));
            const tools = el('div', 'tools fr-version-controls');
            if (versions.length > 1 || !selected) {
              const picker = el('select');
              picker.setAttribute('aria-label', 'เวอร์ชัน Lab');
              if (!selected) picker.add(new Option('เลือกเวอร์ชัน', ''));
              for (const item of versions) {
                const name = 'v' + item.version_no + (item.is_primary ? ' · หลัก' : '');
                const option = new Option(name, item.lab_key, false, item === selected);
                option.title = item.title;
                picker.add(option);
              }
              picker.addEventListener('change', () => {
                activeLabIds.set(q.id, picker.value);
                renderVisualStage(q);
                vsMount.querySelector('.fr-version-controls select')?.focus();
              });
              tools.append(picker);
            }
            if (runnerMode !== 'exam') {
              const manage = el('a', 'button', 'จัดการเวอร์ชัน');
              manage.href = '/?workspace=manage&question_id=' + encodeURIComponent(q.id);
              manage.addEventListener('click', event => {
                if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                if (!host.StemStore?.actions) return;
                event.preventDefault();
                if (!isPageMode) dialog.close();
                host.StemStore.actions.navigate('manage', { question_id: q.id });
              });
              tools.append(manage);
            }
            vsMount.append(tools);
            if (!selected) {
              vsMount.append(el('p', 'hint', 'Lab หลักยังเปิดไม่ได้สำหรับข้อนี้'));
            } else {
              const title = el('h3', 'fr-version-title', selected.title);
              const stage = el('div', 'fr-version-stage');
              vsMount.append(title, stage);
              if (selected.lab_source === 'resource') {
                activeLeftInstance = host.StemResourceStudio?.launchResourceViewer?.(selected, stage, {
                  managed: false, solutionUnlocked: Boolean(q.dual_labs.solution_unlocked)
                });
              } else if (selected.spec) {
                host.StemDiagrams?.append(stage, selected, { questionId: q.id, revealed: set.verified_lab_only || selected.visibility !== 'hint', eager: true, viewport: false });
              }
            }
          }
          if (!versions && questionDualLabs.length && host.StemResourceStudio?.launchResourceViewer) {
            const dlWrap = el('div', 'fr-vs-dual-list');
            const dlHead = el('div', 'fr-vs-banner');
            dlHead.append(
              el('span', 'pill-tag is-accent', questionDualLabs[0].title || 'แล็บประจำข้อ'),
              el('span', 'hint', q.dual_labs?.solution_unlocked ? 'ปลดล็อก Solution Lab แล้ว' : 'โหมด Workbench สำรวจโจทย์')
            );
            const dlSlot = el('div', '');
            dlWrap.append(dlHead, dlSlot);
            vsMount.append(dlWrap);
            activeLeftInstance = host.StemResourceStudio.launchResourceViewer(questionDualLabs[0], dlSlot, {
              managed: false, solutionUnlocked: Boolean(q.dual_labs?.solution_unlocked)
            });
          }
          if (!versions && qDiagrams.length && host.StemDiagrams) {
            const wrap = el('div', 'diagram-list fr-vs-diagrams');
            vsMount.append(wrap);
            const selectedId = activeLabIds.get(q.id);
            const current = qDiagrams.find(item => String(item.id) === selectedId) || qDiagrams[0];
            activeLabIds.set(q.id, String(current.id));
            const switcher = el('nav', 'lab-switcher-bar fr-lab-switcher');
            switcher.setAttribute('aria-label', 'สลับ Lab ประจำข้อ');
            if (qDiagrams.length > 1) {
              qDiagrams.forEach((item, index) => {
                const tab = el('button', 'chip-btn', item.lab_code || item.spec?.title || 'Lab ' + (index + 1));
                tab.type = 'button';
                tab.title = item.spec?.title || item.renderer;
                tab.setAttribute('aria-pressed', String(item === current));
                tab.addEventListener('click', () => {
                  if (item === current) return;
                  activeLabIds.set(q.id, String(item.id));
                  renderVisualStage(q);
                  vsMount.querySelector('.fr-lab-switcher [aria-pressed="true"]')?.focus();
                });
                switcher.append(tab);
              });
              wrap.append(switcher);
            }
            const canManage = current.can_manage ?? (typeof engineInfo !== 'undefined' && engineInfo?.is_admin);
            if (runnerMode !== 'exam' && canManage && Number.isSafeInteger(Number(current.id)) && !current.starter && host.StemLabManager) {
              const actions = el('div', 'tools fr-lab-tools');
              const remove = el('button', 'btn-quiet is-danger', 'ลบ Lab นี้');
              remove.type = 'button';
              const status = el('span', 'hint');
              status.setAttribute('role', 'status');
              actions.append(remove, status);
              wrap.append(actions);
              remove.addEventListener('click', async () => {
                remove.disabled = true;
                try {
                  if (!await host.StemLabManager.confirmDelete([current])) return;
                  await api('/diagrams/' + current.id, { method: 'DELETE' });
                  const id = String(current.id);
                  deletedLabIds.add(id);
                  for (const entry of questions) {
                    if (Array.isArray(entry.diagrams)) entry.diagrams = entry.diagrams.filter(item => String(item.id) !== id);
                    const result = results.get(entry.id);
                    if (Array.isArray(result?.solution_diagrams)) result.solution_diagrams = result.solution_diagrams.filter(item => String(item.id) !== id);
                    widgets.get(entry.id)?.refreshLabControlsPane();
                  }
                  host.StemLabManager.notifyChange();
                  if (!disposed && questions[idx]?.id === q.id && splitOpen) renderVisualStage(q);
                } catch (error) { status.textContent = message ? message(error) : error.message; }
                finally { remove.disabled = false; }
              });
            }
            host.StemDiagrams.append(wrap, current, {
              questionId: q.id,
              fullscreenContext: runnerMode === 'exam' ? null : host.StemStudyHome?.focusedLabContext(current, q, dialog),
              revealed: set.verified_lab_only || current.visibility !== 'hint', eager: true, viewport: false
            });
          }
          if (!qLabCount && !versionRefreshPending.has(q.id)) {
            if (chLabCount) {
              const tip = el('div', 'fr-vs-banner');
              const switchChBtn = el('button', 'chip-btn', `เปิดแล็บประจำบท (${chLabCount})`);
              switchChBtn.type = 'button';
              switchChBtn.addEventListener('click', () => setSplitState(true, 'chapter_lab'));
              tip.append(el('span', 'hint', 'ข้อนี้ยังไม่มีแล็บประจำข้อ แต่มีแล็บประจำบทพร้อมใช้'), switchChBtn);
              vsMount.append(tip);
            }
            renderStrictEmptyState();
          }
        } else if (mode === 'chapter_lab') {
          if (chapterDualLabs.length && host.StemDualLabViewer?.mount) {
            const chHead = el('div', 'fr-vs-banner');
            chHead.append(
              el('span', 'pill-tag is-subtle', `แล็บประจำบท · ${formatChapterLabel(q.stem_chapter_id)}`),
              el('span', 'hint', 'ตรงกับบทเรียนนี้โดยตรง')
            );
            const chSlot = el('div', '');
            vsMount.append(chHead, chSlot);
            activeLeftInstance = host.StemDualLabViewer.mount(chSlot, {
              ...chapterDualLabs[0],
              solution_unlocked: Boolean(q.dual_labs?.solution_unlocked)
            });
          } else if (chapterDiagrams.length && host.StemDiagrams) {
            const wrap = el('div', 'diagram-list fr-vs-diagrams');
            vsMount.append(wrap);
            host.StemDiagrams.append(wrap, chapterDiagrams[0], {
              questionId: q.id,
              fullscreenContext: runnerMode === 'exam' ? null : host.StemStudyHome?.focusedLabContext(chapterDiagrams[0], q, dialog),
              revealed: true, eager: true, viewport: false
            });
          } else {
            renderStrictEmptyState();
          }
        } else if (mode === 'canvas') {
          if (fmt === 'circuit_sim' && host.StemCircuitSim) {
            const initSpec = (q.canvas_config && typeof q.canvas_config === 'object')
              ? q.canvas_config
              : { grid: { cols: 14, rows: 9 }, components: [], wires: [] };
            const simMount = el('div', 'paper-circuit-mount');
            vsMount.append(simMount);
            const simCtrl = host.StemCircuitSim.mount(simMount, initSpec, {
              blank: !initSpec.components?.length,
              autoRun: false,
              onChange: () => {
                if (simCtrl.hasWork()) answers.set(q.id, '__circuit__');
                syncBottomActions();
                renderPalette();
              }
            });
            scratches.set(q.id, { simCtrl });
          } else {
            const sc = ensureScratch(q);
            vsMount.append(sc.wrap);
            setTimeout(() => sc.ctrl?.refresh(), 10);
          }
        }
      } catch (err) {
        const errBox = el('div', 'callout is-warning');
        errBox.append(el('strong', '', 'ไม่สามารถแสดงผล Lab บนโหมดนี้ได้: '), el('span', 'hint', err?.message || 'Unknown error'));
        const fbBtn = el('button', 'chip-btn', 'สลับไปกระดานทด (Canvas)');
        fbBtn.type = 'button';
        fbBtn.addEventListener('click', () => {
          leftModes.set(q.id, 'canvas');
          renderVisualStage(q);
        });
        errBox.append(' ', fbBtn);
        vsMount.append(errBox);
      }

      labSplitBtn.setAttribute('aria-pressed', String(splitOpen && mode !== 'canvas'));
      scratchBtn.setAttribute('aria-pressed', String(splitOpen && mode === 'canvas'));
    }

    function buildQuestionCard(q, qIdx) {
      if (widgets.has(q.id)) return widgets.get(q.id);
      const card = el('article', 'fr-card');
      const fmt = questionFormat(q);

      const meta = el('div', 'fr-card-meta');
      const mLeft = el('div', 'question-meta');
      const reference = host.StemLabManager?.questionRef(q.id);
      if (reference) mLeft.append(reference);
      mLeft.append(el('span', 'pill-tag', FORMAT_LABELS[fmt] || fmt));
      const dBadge = renderDifficultyPill(q.difficulty_score);
      if (dBadge) mLeft.append(dBadge);
      if (q.contest_name) mLeft.append(el('span', 'pill-tag is-subtle', q.contest_name));
      if (q.stem_chapter_id) mLeft.append(el('span', 'pill-tag is-subtle', formatChapterLabel(q.stem_chapter_id)));

      const mRight = el('div', 'question-meta');
      const qTimerEl = el('span', 'hint tabular-num', `ใช้เวลาข้อนี้ ${timings.get(q.id) || 0}s`);
      const flagBtn = el('button', 'chip-btn', flagged.has(q.id) ? 'ติดธงแล้ว' : 'ปักธง');
      flagBtn.type = 'button';
      flagBtn.setAttribute('aria-pressed', String(flagged.has(q.id)));
      flagBtn.addEventListener('click', () => {
        if (flagged.has(q.id)) flagged.delete(q.id);
        else flagged.add(q.id);
        flagBtn.setAttribute('aria-pressed', String(flagged.has(q.id)));
        flagBtn.textContent = flagged.has(q.id) ? 'ติดธงแล้ว' : 'ปักธง';
        renderPalette();
      });
      mRight.append(qTimerEl, flagBtn);
      meta.append(mLeft, mRight);

      // Right Panel 3-Tab Header (Solve | Notes & Solution | Lab & Controls)
      const tabBar = el('div', 'fr-right-tabs');
      if (!rightTabs.has(q.id)) rightTabs.set(q.id, 'solve');
      const tabButtons = {};
      const paneSolve = el('div', 'fr-tab-pane');
      const paneNotes = el('div', 'fr-tab-pane');
      const paneLab = el('div', 'fr-tab-pane');

      const switchRightTab = tKey => {
        rightTabs.set(q.id, tKey);
        for (const [k, btn] of Object.entries(tabButtons)) {
          btn.setAttribute('aria-pressed', String(k === tKey));
        }
        paneSolve.hidden = tKey !== 'solve';
        paneNotes.hidden = tKey !== 'notes';
        paneLab.hidden = tKey !== 'lab';
        if (tKey === 'notes') refreshNotesAndSolutionPane();
        if (tKey === 'lab') refreshLabControlsPane();
      };

      for (const [tKey, tLbl] of [['solve', '1. โจทย์ & ตอบ'], ['notes', '2. เนื้อหา & เฉลย'], ['lab', '3. Lab & เครื่องมือ']]) {
        const tb = el('button', 'chip-btn', tLbl);
        tb.type = 'button';
        tb.addEventListener('click', () => switchRightTab(tKey));
        tabButtons[tKey] = tb;
        tabBar.append(tb);
      }

      // ---- TAB 1: SOLVE (Contextual Stage-1 Translation + Freehand Toggle + Answer Input + Feedback) ----
      const hasQuestionTh = Boolean(q.translation?.content_th);
      if (!langModes.has(q.id)) langModes.set(q.id, hasQuestionTh ? 'th' : 'en');

      const solveTopBar = el('div', 'fr-utility-dock');
      const trQuestionBtn = el('button', 'chip-btn', hasQuestionTh
        ? (langModes.get(q.id) === 'th' ? 'แสดงต้นฉบับ (EN)' : 'ดูฉบับแปล (ไทย)')
        : 'แปลไทย');
      trQuestionBtn.type = 'button';

      const trStatus = el('span', 'hint');
      const segBtn = el('button', 'chip-btn', 'แบ่งคำไทย');
      segBtn.type = 'button';
      segBtn.setAttribute('aria-pressed', String(Boolean(readerSegStates.get(q.id))));
      const speakBtn = el('button', 'chip-btn', 'อ่านโจทย์');
      speakBtn.type = 'button';
      solveTopBar.append(trQuestionBtn, segBtn, speakBtn);

      const stemDiv = el('div', 'fr-stem');
      const answerBox = el('div', 'fr-answer-box');
      const answerTitle = el('h4', 'fr-answer-title', 'คำตอบ · ' + FORMAT_LABELS[fmt]);
      answerTitle.id = 'fr-answer-' + q.id;
      answerBox.setAttribute('role', 'group');
      answerBox.setAttribute('aria-labelledby', answerTitle.id);
      const feedbackBox = el('div', 'fr-feedback');
      feedbackBox.hidden = true;

      const renderStemText = () => {
        const useTh = langModes.get(q.id) === 'th' && q.translation?.content_th;
        const bodyTxt = useTh ? q.translation.content_th : q.content;
        const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ');
        const distinctTitle = q.title && normalize(q.title) !== normalize(bodyTxt);
        stemDiv.innerHTML = (distinctTitle ? `<h3>${renderMath(q.title)}</h3>` : '') +
          (q.group_context ? `<p class="callout">${renderMath(q.group_context)}</p>` : '') +
          `<div class="fr-stem-text">${renderRichBody(bodyTxt, q.table_markdown)}</div>`;
        const src = figureUrl(q);
        if (src) {
          const figure = el('figure');
          const image = el('img');
          image.src = src; image.alt = 'รูปประกอบโจทย์'; image.loading = 'lazy';
          figure.append(image); stemDiv.append(figure);
        }
      };

      let readValue = async () => answers.get(q.id) ?? null;
      let selectMcqByIndex = null;
      const lockedInputs = [];

      const renderAnswerWidget = () => {
        answerBox.replaceChildren(answerTitle);
        lockedInputs.length = 0;
        selectMcqByIndex = null;

        if (isDrawn(q)) {
          const uploadWrap = el('div', 'fr-freehand-box');
          uploadWrap.append(el('p', 'hint', 'พิมพ์คำตอบ/แสดงวิธีทำ หรือเขียนบนกระดานฝั่งซ้าย หรือแนบภาพ/PDF ลายมือของข้อนี้:'));

          const textInput = document.createElement('textarea');
          textInput.className = 'fr-written-textarea';
          textInput.rows = 4;
          textInput.setAttribute('aria-label', 'พิมพ์คำตอบหรือแสดงวิธีทำ ข้อ ' + (qIdx + 1));
          textInput.placeholder = runnerMode === 'practice'
            ? 'พิมพ์คำตอบ แนวคิด หรือวิธีทำ... (กด Enter ขึ้นบรรทัดใหม่ · กด Ctrl/Cmd+Enter เพื่อตรวจ)'
            : 'พิมพ์คำตอบ แนวคิด หรือแสดงวิธีทำ... (กด Enter ขึ้นบรรทัดใหม่)';
          textInput.value = writtenTexts.get(q.id) || '';
          textInput.addEventListener('input', () => {
            const v = textInput.value.trim();
            if (v) {
              writtenTexts.set(q.id, textInput.value);
              answers.set(q.id, v);
            } else {
              writtenTexts.delete(q.id);
              if (uploadedProofs.has(q.id)) answers.set(q.id, '__file__');
              else if (scratches.get(q.id)?.ctrl?.hasInk()) answers.set(q.id, '__canvas__');
              else answers.delete(q.id);
            }
            syncBottomActions();
            renderPalette();
          });
          textInput.addEventListener('keydown', e => {
            if (!e || e.isComposing || e.keyCode === 229) return;
            // Multi-line textarea: bare Enter inserts newline; only Ctrl/Cmd+Enter submits in practice mode
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && runnerMode === 'practice' && !results.has(q.id)) {
              e.preventDefault();
              handleCenterAction();
            }
          });
          lockedInputs.push(textInput);

          const openPadBtn = el('button', 'chip-btn', 'เปิดกระดานเขียนวิธีทำฝั่งซ้าย');
          openPadBtn.type = 'button';
          openPadBtn.addEventListener('click', () => setSplitState(true, 'canvas'));

          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.accept = 'image/png,image/jpeg,image/webp,application/pdf';
          fileInput.setAttribute('aria-label', 'อัปโหลดรูปลายมือหรือ PDF');
          const fileStatus = el('span', 'hint', uploadedProofs.has(q.id) ? 'แนบไฟล์แล้ว: ' + uploadedProofs.get(q.id).name : '');
          fileInput.addEventListener('change', () => {
            const f = fileInput.files?.[0];
            if (!f) return;
            uploadedProofs.set(q.id, f);
            if (!writtenTexts.get(q.id)?.trim()) answers.set(q.id, '__file__');
            fileStatus.textContent = `แนบไฟล์แล้ว: ${f.name}`;
            syncBottomActions();
            renderPalette();
          });
          lockedInputs.push(fileInput);
          uploadWrap.append(textInput, openPadBtn, fileInput, fileStatus);

          if (runnerMode === 'practice' && !q.has_rubric) {
            const sgRow = el('div', 'tools fr-selfgrade-row');
            sgRow.append(el('span', 'hint', 'ประเมินวิธีทำหลังตรวจเฉลย:'));
            for (const [vId, vLbl, cls] of [
              ['correct', 'ทำได้ถูกต้อง', 'primary'],
              ['partial', 'ถูกบางส่วน', ''],
              ['wrong', 'ยังไม่ถูก (เก็บ Error Log)', 'btn-quiet']
            ]) {
              const b = el('button', cls, vLbl);
              b.type = 'button';
              b.addEventListener('click', () => submitSelfGrade(q, vId));
              sgRow.append(b);
            }
            uploadWrap.append(sgRow);
          }
          answerBox.append(uploadWrap);

          readValue = async () => {
            const text = String(writtenTexts.get(q.id) || '').trim();
            const file = uploadedProofs.get(q.id) || null;
            const sc = scratches.get(q.id);
            let canvasPart = null;
            if (sc?.simCtrl?.hasWork()) {
              canvasPart = { input_source: 'canvas_draw', request_id: `fr-${Date.now()}-${q.id}`, ...sc.simCtrl.exportSubmission() };
            } else if (sc?.ctrl?.hasInk()) {
              canvasPart = {
                input_source: 'canvas_draw',
                request_id: `fr-${Date.now()}-${q.id}`,
                png_data_url: await sc.ctrl.toDataURL(),
                structured_json: sc.ctrl.exportTelemetry()
              };
            }
            if (!text && !file && !canvasPart) return null;
            return {
              ...(canvasPart || {}),
              ...(file ? { file, input_source: canvasPart ? canvasPart.input_source : 'file_upload' } : {}),
              ...(text ? { text } : {})
            };
          };
          return;
        }

        if (fmt === 'matching' && q.answer_spec?.left_items?.length) {
          const mGrid = el('div', 'matching-grid');
          const picks = [];
          for (const leftItem of q.answer_spec.left_items) {
            const row = el('div', 'matching-row');
            const lbl = el('span'); lbl.innerHTML = renderMath(leftItem.text);
            const sel = document.createElement('select');
            sel.append(new Option('เลือกคู่...', ''));
            for (const opt of (q.answer_spec.right_items || [])) sel.append(new Option(opt, opt));
            sel.value = answers.get(q.id)?.[leftItem.text] ?? '';
            sel.addEventListener('change', () => {
              answers.set(q.id, Object.fromEntries(picks.filter(([, s]) => s.value !== '').map(([k, s]) => [k, s.value])));
              syncBottomActions(); renderPalette();
            });
            lockedInputs.push(sel);
            row.append(lbl, sel);
            mGrid.append(row);
            picks.push([leftItem.text, sel]);
          }
          answerBox.append(mGrid);
          readValue = async () => Object.fromEntries(picks.filter(([, s]) => s.value !== '').map(([k, s]) => [k, s.value]));
        } else if (fmt === 'true_false') {
          const tfList = el('div', 'fr-choice-list');
          for (const [val, lbl] of [['true', 'ถูก (True)'], ['false', 'ผิด (False)']]) {
            const btn = el('button', 'fr-choice');
            btn.type = 'button';
            btn.innerHTML = `<span class="fr-choice-key">${val === 'true' ? 'T' : 'F'}</span><span class="fr-choice-label">${esc(lbl)}</span>`;
            btn.addEventListener('click', () => {
              if (results.has(q.id) && runnerMode === 'practice') return;
              answers.set(q.id, val);
              tfList.querySelectorAll('.fr-choice').forEach(b => b.classList.toggle('is-selected', b === btn));
              syncBottomActions(); renderPalette();
            });
            lockedInputs.push(btn);
            tfList.append(btn);
          }
          answerBox.append(tfList);
          readValue = async () => answers.get(q.id) ?? null;
        } else if (fmt === 'mcq') {
          const cList = el('div', 'fr-choice-list');
          const choiceButtons = [];
          const useTh = langModes.get(q.id) === 'th' && Array.isArray(q.translation?.choices_th) && q.translation.choices_th.length;
          const activeChoices = useTh ? q.translation.choices_th : (q.choices || []);
          const currentPick = answers.get(q.id);
          if (!activeChoices.length) cList.append(el('p', 'hint', 'ข้อนี้ยังไม่มีตัวเลือกในคลัง'));
          activeChoices.forEach((choiceText, cIdx) => {
            const letter = LETTERS[cIdx] || String(cIdx + 1);
            const cleanBody = String(choiceText || '').replace(/^(?:[กขคงจ]|[A-Ea-e]|[1-5])[.)\]:]\s*/, '').trim();
            const btn = el('button', 'fr-choice' + (currentPick === letter ? ' is-selected' : ''));
            btn.type = 'button';
            btn.setAttribute('aria-pressed', String(currentPick === letter));
            btn.innerHTML = `<span class="fr-choice-key">${esc(letter)}</span><span class="fr-choice-label">${renderMath(cleanBody || choiceText)}</span>`;
            btn.addEventListener('click', () => {
              if (results.has(q.id) && runnerMode === 'practice') return;
              answers.set(q.id, letter);
              choiceButtons.forEach(b => {
                b.classList.toggle('is-selected', b === btn);
                b.setAttribute('aria-pressed', String(b === btn));
              });
              syncBottomActions(); renderPalette();
            });
            lockedInputs.push(btn);
            choiceButtons.push(btn);
            cList.append(btn);
          });
          selectMcqByIndex = cIdx => { if (choiceButtons[cIdx]) choiceButtons[cIdx].click(); };
          answerBox.append(cList);
          readValue = async () => answers.get(q.id) ?? null;
        } else {
          const shortWrap = el('div', 'fr-short-wrap');
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'fr-short-input';
          inp.setAttribute('aria-label', 'คำตอบสั้น ข้อ ' + (qIdx + 1));
          inp.value = typeof answers.get(q.id) === 'string' && !String(answers.get(q.id)).startsWith('__') ? answers.get(q.id) : '';
          inp.placeholder = q.answer_spec?.unit ? `พิมพ์คำตอบ (${q.answer_spec.unit}) เช่น 3/4 หรือ 0.75` : 'พิมพ์คำตอบ เช่น 3/4, \\frac{3}{4}, 42...';
          const preview = el('div', 'fr-math-preview hint', '');
          if (inp.value) preview.innerHTML = `ตัวอย่างสมการ: ${renderMath(/[$\\]/.test(inp.value) ? inp.value : `$${inp.value}$`)}`;
          const mathBar = el('div', 'chip-row');
          for (const [snippet, lbl] of [['\\frac{}{}', 'เศษส่วน a/b'], ['\\sqrt{}', 'ราก sqrt'], ['\\pi', 'pi'], ['^{}', 'ยกกำลัง ^']]) {
            const mb = el('button', 'chip-btn', lbl);
            mb.type = 'button';
            mb.addEventListener('click', () => {
              const start = inp.selectionStart ?? inp.value.length;
              const end = inp.selectionEnd ?? inp.value.length;
              inp.value = inp.value.slice(0, start) + snippet + inp.value.slice(end);
              inp.focus();
              inp.dispatchEvent(new Event('input'));
            });
            mathBar.append(mb);
          }
          inp.addEventListener('input', () => {
            const v = inp.value.trim();
            if (v) {
              answers.set(q.id, v);
              preview.innerHTML = `ตัวอย่างสมการ: ${renderMath(/[$\\]/.test(v) ? v : `$${v}$`)}`;
            } else {
              answers.delete(q.id);
              preview.textContent = '';
            }
            syncBottomActions(); renderPalette();
          });
          inp.addEventListener('keydown', e => {
            if (!e || e.isComposing || e.keyCode === 229) return;
            const tag = String(e.target?.tagName || '').toLowerCase();
            if (tag === 'textarea') return;
            if (e.key === 'Enter' && !e.shiftKey && runnerMode === 'practice' && !results.has(q.id)) {
              e.preventDefault();
              handleCenterAction();
            }
          });
          lockedInputs.push(inp);
          shortWrap.append(inp, mathBar, preview);
          answerBox.append(shortWrap);
          readValue = async () => inp.value.trim();
        }
      };

      trQuestionBtn.addEventListener('click', async () => {
        if (q.translation?.content_th) {
          const nextLang = langModes.get(q.id) === 'th' ? 'en' : 'th';
          langModes.set(q.id, nextLang);
          trQuestionBtn.textContent = nextLang === 'th' ? 'แสดงต้นฉบับ (EN)' : 'ดูฉบับแปล (ไทย)';
          renderStemText();
          renderAnswerWidget();
          return;
        }
        trQuestionBtn.disabled = true;
        trQuestionBtn.textContent = 'กำลังแปลไทย...';
        trStatus.textContent = '';
        try {
          const trRes = await api(`/questions/${q.id}/translate`, requestOptions('POST', { scope: 'question' }));
          q.translation = trRes.translation;
          langModes.set(q.id, 'th');
          trQuestionBtn.textContent = 'แสดงต้นฉบับ (EN)';
          trStatus.textContent = trRes.cached ? 'โหลดคำแปลจาก Cache' : `แปลด้วย ${trRes.model || 'AI'}`;
          renderStemText();
          renderAnswerWidget();
        } catch (err) {
          trQuestionBtn.textContent = 'แปลไทย (ข้อนี้)';
          trStatus.textContent = message ? message(err) : err.message;
        } finally {
          trQuestionBtn.disabled = false;
        }
      });

      renderStemText();
      renderAnswerWidget();
      paneSolve.append(solveTopBar, stemDiv, answerBox, feedbackBox);

      // Phase 3: Thai Reader Assist handlers (DOM Text Node safe, skips .katex/code/pre/svg)
      segBtn.addEventListener('click', () => {
        const next = !Boolean(readerSegStates.get(q.id));
        readerSegStates.set(q.id, next);
        segBtn.setAttribute('aria-pressed', String(next));
        if (host.StemThaiReader?.segmentThaiElement) {
          host.StemThaiReader.segmentThaiElement(stemDiv, { enabled: next });
        }
      });
      speakBtn.addEventListener('click', () => {
        if (!host.StemThaiReader?.speakThai) {
          trStatus.textContent = 'เบราว์เซอร์ไม่รองรับตัวช่วยอ่านออกเสียง';
          return;
        }
        const raw = (langModes.get(q.id) === 'th' && q.translation?.content_th) ? q.translation.content_th : q.content;
        const out = host.StemThaiReader.speakThai(raw || '', { lang: 'th-TH' });
        trStatus.textContent = out.ok ? 'กำลังอ่านโจทย์ภาษาไทย (th-TH)' : 'อุปกรณ์นี้ไม่รองรับการอ่านออกเสียงภาษาไทย';
      });

      // Phase 3: BKT-Driven 5E-QPOCER Scaffolding (integrated cleanly in single-row .fr-utility-dock)
      const topicKey = String(q.syllabus_topic_id || q.obsidian_topic_id || q.stem_subtopic_id || q.stem_chapter_id || q.subject || '');
      const getScaffoldingMode = () => bktMasteryByTopic.get(topicKey)?.scaffolding_mode || null;
      const qpcerToggle = el('button', 'chip-btn', 'โครงคิด 5E-QPOCER');
      qpcerToggle.type = 'button';
      const qpcerModeHint = el('span', 'pill-tag is-subtle');
      const qpcerBody = el('div', 'callout fr-qpcer-body');
      const qpcerSteps = el('ul', 'fr-qpcer-list');
      for (const line of [
        'Question: โจทย์ต้องการหาปริมาณหรือพิสูจน์อะไร',
        'Predict: คาดการณ์แนวโน้มคำตอบหรือหน่วยก่อนคำนวณ',
        'Observe: ระบุข้อมูล/เงื่อนไขที่โจทย์กำหนดให้ครบ',
        'Claim: เลือกสูตรหรือหลักการที่เชื่อมโยงข้อมูลได้',
        'Evidence: แทนค่าพร้อมตรวจหน่วยและเครื่องหมาย',
        'Reasoning: ตรวจความสมเหตุสมผลของผลลัพธ์อีกครั้ง'
      ]) {
        qpcerSteps.append(el('li', '', line));
      }
      qpcerBody.append(qpcerSteps);
      const syncQpcer = () => {
        const state = resolveQpcerDisplayState(getScaffoldingMode(), qpcerOverrides.get(q.id));
        const modeLabel = formatScaffoldingLabel(state.mode);
        qpcerToggle.setAttribute('aria-pressed', String(state.expanded));
        qpcerBody.hidden = !state.expanded;
        qpcerModeHint.textContent = masteryLoaded
          ? 'ระดับการช่วยคิด: ' + modeLabel
          : 'โหมดเริ่มต้น: ' + modeLabel;
      };
      qpcerToggle.addEventListener('click', () => {
        const cur = resolveQpcerDisplayState(getScaffoldingMode(), qpcerOverrides.get(q.id));
        qpcerOverrides.set(q.id, !cur.expanded);
        syncQpcer();
      });
      syncQpcer();
      solveTopBar.append(qpcerToggle, qpcerModeHint, trStatus);
      paneSolve.insertBefore(qpcerBody, answerBox);

      // Phase 4D: Optional Confidence Calibration (Anti-IOED, 1-5)
      const confBar = el('div', 'fr-confidence-bar');
      confBar.append(el('span', 'hint', 'ความมั่นใจก่อนส่ง (ไม่บังคับ): '));
      const confButtons = [];
      const syncConfBar = () => {
        const cur = confidenceRatings.get(q.id) || 0;
        confButtons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(cur === i + 1)));
      };
      for (let level = 1; level <= 5; level++) {
        const cb = el('button', 'chip-btn fr-conf-btn', String(level));
        cb.type = 'button';
        cb.setAttribute('aria-label', 'ความมั่นใจระดับ ' + level + ' จาก 5');
        cb.addEventListener('click', () => {
          if (confidenceRatings.get(q.id) === level) confidenceRatings.delete(q.id);
          else confidenceRatings.set(q.id, level);
          syncConfBar();
        });
        confButtons.push(cb);
        confBar.append(cb);
      }
      syncConfBar();

      // Phase 4D: Socratic Engine 2.0 Drawer (4 Modes + Anti-Loop + L1-L4)
      const socBox = el('section', 'fr-socratic-box');
      const socHead = el('div', 'tools');
      socHead.append(el('strong', '', 'ติวเตอร์ Socratic 2.0 (Brain-First)'));
      const socModeSel = document.createElement('select');
      socModeSel.className = 'compact-select';
      socModeSel.setAttribute('aria-label', 'โหมดติวเตอร์ Socratic');
      for (const [mVal, mLbl] of [
        ['problem_solving', 'แก้โจทย์ทีละก้าว'],
        ['what_if_stress_test', 'What-If ทดสอบแนวคิด'],
        ['feynman_teach_back', 'Feynman ซ้อมอธิบาย']
      ]) socModeSel.add(new Option(mLbl, mVal));
      socModeSel.value = socraticModes.get(q.id) || 'problem_solving';
      socModeSel.addEventListener('change', () => socraticModes.set(q.id, socModeSel.value));

      const socDepthSel = document.createElement('select');
      socDepthSel.className = 'compact-select';
      socDepthSel.setAttribute('aria-label', 'ระดับความลึก Socratic');
      for (const [dVal, dLbl] of [
        ['L1_BASIC', 'L1 พื้นฐาน'],
        ['L2_HS', 'L2 ม.ปลาย'],
        ['L3_OLYMPIAD', 'L3 โอลิมปิก'],
        ['L4_UNI', 'L4 มหาวิทยาลัย']
      ]) socDepthSel.add(new Option(dLbl, dVal));
      socDepthSel.value = socraticDepths.get(q.id) || 'L2_HS';
      socDepthSel.addEventListener('change', () => socraticDepths.set(q.id, socDepthSel.value));

      const socHint = el('span', 'hint', '0/15 ตัวอักษร หรือวาดบนกระดานก่อนขอคำชี้แนะ');
      const socDraft = document.createElement('textarea');
      socDraft.className = 'fr-written-textarea';
      socDraft.rows = 2;
      socDraft.setAttribute('aria-label', 'เขียนแนวคิดเริ่มต้นของคุณ ข้อ ' + (qIdx + 1));
      socDraft.placeholder = 'ลองเขียนแนวคิดหรือสมการที่จะใช้ (อย่างน้อย 15 ตัวอักษร) หรือวาดวิธีทำบนกระดานฝั่งซ้าย...';
      socDraft.value = socraticDrafts.get(q.id) || '';
      const socBtn = el('button', 'chip-btn', 'ขอคำชี้แนะ 1 ก้าว (Socratic)');
      socBtn.type = 'button';
      const socStuckBtn = el('button', 'btn-quiet', 'ยังติดจุดเดิม');
      socStuckBtn.type = 'button';
      const SOC_MODE_LABELS = {
        problem_solving: 'แก้โจทย์ทีละก้าว',
        what_if_stress_test: 'What-If ทดสอบแนวคิด',
        feynman_teach_back: 'Feynman ซ้อมอธิบาย',
        scaffolded_escape: 'Escape Hatch'
      };
      const SOC_DEPTH_LABELS = {
        L1_BASIC: 'L1 พื้นฐาน',
        L2_HS: 'L2 ม.ปลาย',
        L3_OLYMPIAD: 'L3 โอลิมปิก',
        L4_UNI: 'L4 มหาวิทยาลัย'
      };

      function renderSocraticResponseCard(data, onChoose) {
        const card = el('article', 'soc-card');
        const head = el('header', 'soc-card-head');
        const badges = el('div', 'soc-card-badges');
        badges.append(
          el('span', 'soc-pill is-accent', SOC_MODE_LABELS[data.socratic_mode] || data.socratic_mode || 'Socratic 2.0'),
          el('span', 'soc-pill', SOC_DEPTH_LABELS[data.depth_level] || data.depth_level || 'L2 ม.ปลาย')
        );
        head.append(badges, el('span', 'hint', data.ai_transparency_badge?.label_th || 'ผู้ช่วย AI แบบ Socratic 2.0 (1 ก้าว ไม่เฉลยเต็ม)'));
        card.append(head);

        if (data.feed_up) {
          const conceptBlock = el('section', 'soc-block is-concept');
          conceptBlock.append(el('span', 'soc-block-label', 'Concept · เป้าหมายแนวคิด'), el('p', '', data.feed_up));
          card.append(conceptBlock);
        }

        const stepBlock = el('section', 'soc-block is-step');
        stepBlock.append(el('span', 'soc-block-label', 'Step · จุดตรวจและก้าวถัดไป'));
        if (data.feed_back) stepBlock.append(el('p', '', data.feed_back));
        if (data.feed_forward_question) stepBlock.append(el('p', 'soc-prompt-q', data.feed_forward_question));
        card.append(stepBlock);

        const choices = Array.isArray(data.scaffolded_choices) ? data.scaffolded_choices : [];
        if (data.escape_hatch_triggered && choices.length) {
          const choicesBlock = el('section', 'soc-block is-choices fr-socratic-escape');
          choicesBlock.append(el('span', 'soc-block-label', 'Choices · เลือกแนวทางคิด (Escape Hatch)'));
          const grid = el('div', 'soc-choice-grid');
          for (const ch of choices) {
            const chBtn = el('button', 'soc-choice-btn', '');
            chBtn.type = 'button';
            chBtn.append(el('strong', '', (ch.id ? ch.id + ': ' : '') + (ch.label_th || '')));
            if (ch.hint_th) chBtn.append(el('small', '', ch.hint_th));
            chBtn.addEventListener('click', () => onChoose(ch));
            grid.append(chBtn);
          }
          choicesBlock.append(grid);
          card.append(choicesBlock);
        }

        if (data.worked_mini_example) {
          const exBlock = el('section', 'soc-block is-example');
          exBlock.append(el('span', 'soc-block-label', 'Worked Example · ตัวอย่างเทียบเคียง'), el('p', '', data.worked_mini_example));
          card.append(exBlock);
        }
        return card;
      }

      const socOut = el('div', 'fr-socratic-reply');
      socOut.hidden = true;
      const syncSocGate = () => {
        const len = socDraft.value.trim().length;
        const hasInk = Boolean(scratches.get(q.id)?.ctrl?.hasInk?.());
        socHint.textContent = hasInk
          ? 'ตรวจพบหมึกบนกระดานแล้ว พร้อมขอคำชี้แนะได้'
          : len + '/15 ตัวอักษร หรือวาดบนกระดานก่อนขอคำชี้แนะ';
        socBtn.disabled = len < 15 && !hasInk;
        socStuckBtn.disabled = len < 15 && !hasInk;
      };
      socDraft.addEventListener('input', () => {
        socraticDrafts.set(q.id, socDraft.value);
        syncSocGate();
      });
      async function sendSocraticTurn(isStuck = false) {
        const draftVal = socDraft.value.trim();
        const hasInk = Boolean(scratches.get(q.id)?.ctrl?.hasInk?.());
        if (draftVal.length < 15 && !hasInk) {
          syncSocGate();
          return;
        }
        socBtn.disabled = true;
        socStuckBtn.disabled = true;
        try {
          const resp = await fetch('/bff/socratic-turn', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question_id: q.id,
              thread_id: socraticThreads.get(q.id) || '',
              socratic_mode: socModeSel.value,
              depth_level: socDepthSel.value,
              is_stuck: isStuck,
              brain_first_draft: draftVal,
              has_canvas_ink: hasInk
            })
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.ok) {
            socOut.hidden = false;
            socOut.textContent = data.message || data.error || 'ไม่สามารถเรียกผู้ช่วย Socratic ได้ในขณะนี้';
            return;
          }
          if (data.thread_id) socraticThreads.set(q.id, data.thread_id);
          const card = renderSocraticResponseCard(data, ch => {
            socDraft.value = 'ลองแนวทาง ' + (ch.id || '') + ': ' + (ch.label_th || '');
            socraticDrafts.set(q.id, socDraft.value);
            syncSocGate();
          });
          socOut.replaceChildren(card);
          socOut.hidden = false;
        } catch (err) {
          socOut.hidden = false;
          socOut.textContent = err?.message || 'เชื่อมต่อผู้ช่วย Socratic ไม่สำเร็จ';
        } finally {
          syncSocGate();
        }
      }
      socBtn.addEventListener('click', () => sendSocraticTurn(false));
      socStuckBtn.addEventListener('click', () => sendSocraticTurn(true));
      syncSocGate();
      socHead.append(socModeSel, socDepthSel, socBtn, socStuckBtn, socHint);
      socBox.append(socHead, socDraft, socOut);

      // Phase 5.3: Always-accessible inline primary Submit bar directly under choices & confidence (strictly ABOVE Socratic 2.0)
      const inlineActions = el('div', 'fr-inline-actions');
      const inlineSubmitBtn = el('button', 'primary fr-inline-submit', 'ส่งคำตอบ');
      inlineSubmitBtn.type = 'button';
      inlineSubmitBtn.addEventListener('click', () => handleCenterAction());
      const inlineNav = el('div', 'fr-inline-actions-nav');
      const inlinePrevBtn = el('button', 'btn-quiet', '← ข้อก่อนหน้า');
      inlinePrevBtn.type = 'button';
      inlinePrevBtn.addEventListener('click', () => { if (idx > 0) { idx -= 1; renderActive(); } });
      const inlineSkipBtn = el('button', 'btn-quiet', 'ข้าม');
      inlineSkipBtn.type = 'button';
      inlineSkipBtn.addEventListener('click', () => { if (idx < questions.length - 1) { idx += 1; renderActive(); } });
      const inlineNextBtn = el('button', 'btn-quiet', 'ข้อถัดไป →');
      inlineNextBtn.type = 'button';
      inlineNextBtn.addEventListener('click', () => { if (idx < questions.length - 1) { idx += 1; renderActive(); } });
      inlineNav.append(inlinePrevBtn, inlineSkipBtn, inlineNextBtn);
      inlineActions.append(inlineSubmitBtn, inlineNav);

      paneSolve.append(confBar, inlineActions, socBox);

      // ---- TAB 2: NOTES & SOLUTION (Lazy Chapter Hub + Stage-2 Solution Translation) ----
      async function refreshNotesAndSolutionPane() {
        paneNotes.replaceChildren();
        const r = results.get(q.id);

        if (runnerMode === 'exam' && !finished) {
          paneNotes.append(el('div', 'callout', 'โหมดสอบจับเวลาจริง — เฉลยและเนื้อหาประกอบจะปลดล็อกหลังส่งกระดาษคำตอบ'));
          return;
        }

        const solBox = el('section', 'callout fr-sol-panel');
        if (!r) {
          solBox.append(el('h3', '', 'เฉลยละเอียดประจำข้อ'));
          solBox.append(el('p', 'hint', 'กดปุ่ม "ตรวจคำตอบ" ด้านล่าง หรือกดปลดล็อกเฉลยเพื่อดูวิธีทำโดยยังไม่บันทึกคะแนน'));
          const revBtn = el('button', '', 'เปิดดูเฉลยละเอียดเลย (ไม่บันทึกคะแนน)');
          revBtn.type = 'button';
          revBtn.addEventListener('click', async () => {
            revBtn.disabled = true;
            try {
              const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', { verdict: 'reveal_only', time_spent_sec: timings.get(q.id) || 0 }));
              results.set(q.id, { status: 'reveal_only', correct_answer: res.correct_answer, explanation: res.explanation, explanation_th: res.explanation_th, solution_diagrams: res.solution_diagrams });
              paintQuestionFeedback(q, results.get(q.id));
              refreshNotesAndSolutionPane();
            } finally { revBtn.disabled = false; }
          });
          solBox.append(revBtn);
        } else {
          solBox.append(el('h3', '', 'เฉลยละเอียดและวิธีทำ'));
          if (r.correct_answer) {
            const ansP = el('p', '');
            ansP.innerHTML = `คำตอบ: <strong>${renderMath(r.correct_answer)}</strong>`;
            solBox.append(ansP);
          }

          const hasSolTh = Boolean(r.explanation_th);
          if (!solLangModes.has(q.id)) solLangModes.set(q.id, hasSolTh ? 'th' : 'en');
          const solTools = el('div', 'tools');
          const trSolBtn = el('button', 'chip-btn', hasSolTh
            ? (solLangModes.get(q.id) === 'th' ? 'ดูเฉลย EN' : 'ดูเฉลย ไทย')
            : 'แปลเฉลยเป็นไทย');
          trSolBtn.type = 'button';
          if (!r.explanation) trSolBtn.hidden = true;
          const solStatus = el('span', 'hint', '');
          solTools.append(trSolBtn, solStatus);

          const solBody = el('div', 'fr-explanation');
          const paintSolBody = () => {
            const useTh = solLangModes.get(q.id) === 'th' && r.explanation_th;
            const txt = useTh ? r.explanation_th : r.explanation;
            solBody.innerHTML = txt ? renderRichBody(txt) : '<p class="hint">ยังไม่มีคำอธิบายเฉลยในคลัง</p>';
          };
          paintSolBody();

          trSolBtn.addEventListener('click', async () => {
            if (r.explanation_th) {
              const nextS = solLangModes.get(q.id) === 'th' ? 'en' : 'th';
              solLangModes.set(q.id, nextS);
              trSolBtn.textContent = nextS === 'th' ? 'ดูเฉลย EN' : 'ดูเฉลย ไทย';
              paintSolBody();
              return;
            }
            trSolBtn.disabled = true;
            trSolBtn.textContent = 'กำลังแปลเฉลย...';
            try {
              const trRes = await api(`/questions/${q.id}/translate`, requestOptions('POST', { scope: 'solution' }));
              r.explanation_th = trRes.translation?.explanation_th || '';
              if (r.explanation_th) {
                solLangModes.set(q.id, 'th');
                trSolBtn.textContent = 'ดูเฉลย EN';
                solStatus.textContent = trRes.cached ? 'จาก Cache' : `แปลด้วย ${trRes.model || 'AI'}`;
              }
              paintSolBody();
            } catch (err) {
              trSolBtn.textContent = 'แปลเฉลยเป็นไทย';
              solStatus.textContent = message ? message(err) : err.message;
            } finally {
              trSolBtn.disabled = false;
            }
          });
          solBox.append(solTools, solBody);

          if (Array.isArray(r.solution_diagrams) && r.solution_diagrams.length) {
            const openSolLab = el('button', 'primary', `เปิด Lab เฉลยฝั่งซ้าย (${r.solution_diagrams.length})`);
            openSolLab.type = 'button';
            openSolLab.addEventListener('click', () => setSplitState(true, 'custom'));
            solBox.append(openSolLab);
          }
        }
        paneNotes.append(solBox);

        // Chapter Heuristics / Textbook Summary (lazy fetched)
        if (q.stem_chapter_id) {
          const chBox = el('section', 'callout');
          chBox.append(el('h3', '', `เทคนิคและสรุปบท (${q.stem_chapter_id})`));
          const chContent = el('div', '', '');
          chBox.append(chContent);
          paneNotes.append(chBox);

          let hubData = chapterHubCache.get(q.stem_chapter_id);
          if (!hubData) {
            chContent.textContent = 'กำลังโหลดเทคนิคประจำบท...';
            try {
              hubData = await api(`/chapters/${encodeURIComponent(q.stem_chapter_id)}/hub`);
              chapterHubCache.set(q.stem_chapter_id, hubData);
            } catch {
              chContent.textContent = 'ยังโหลดเทคนิคประจำบทไม่ได้';
              return;
            }
          }
          const items = [];
          for (const h of (hubData.tutors?.heuristics?.items || []).slice(0, 3)) {
            items.push(`<div class="fr-mini-note"><strong>${renderMath(h.title)}</strong><div>${renderMath(h.shortcut_rule || '')}</div></div>`);
          }
          for (const cr of (hubData.tutors?.crystallization?.items || []).slice(0, 2)) {
            items.push(`<div class="fr-mini-note"><strong>บันทึกตกผลึก</strong><div>${renderMath(cr.own_mental_model || '')}</div></div>`);
          }
          chContent.innerHTML = items.length ? items.join('') : '<p class="hint">ยังไม่มีเทคนิคติวเตอร์ที่เชื่อมกับบทนี้</p>';
        }
      }

      // ---- TAB 3: LAB & CONTROLS ----
      function refreshLabControlsPane() {
        if (!loadedDiagramIds.has(q.id) && rightTabs.get(q.id) === 'lab') {
          ensureQuestionDiagrams(q);
        }
        paneLab.replaceChildren();
        const qDual = Array.isArray(q.dual_labs?.question_labs) ? q.dual_labs.question_labs : (Array.isArray(q.dual_labs?.items) ? q.dual_labs.items : []);
        const chDual = Array.isArray(q.dual_labs?.chapter_labs) ? q.dual_labs.chapter_labs : [];
        const chDiags = Array.isArray(q.dual_labs?.chapter_diagrams) ? q.dual_labs.chapter_diagrams : [];
        const hasQLabs = Boolean(qDual.length || q.diagrams?.length || results.get(q.id)?.solution_diagrams?.length);
        const hasChLabs = Boolean(chDual.length || chDiags.length);
        const chLabel = q.stem_chapter_id ? formatChapterLabel(q.stem_chapter_id) : 'บทเรียนนี้';

        const intro = el('section', 'callout');
        intro.append(
          el('h3', '', 'แล็บประจำข้อ และ แล็บประจำบท'),
          el('p', 'hint', `บทปัจจุบัน: ${chLabel} · แยกขอบเขตชัดเจนและไม่ดึงเครื่องมือข้ามวิชา`)
        );

        const quickBtns = el('div', 'tools');
        for (const [rId, rLbl, targetMode] of [
          ['question_lab', hasQLabs ? 'เปิดแล็บประจำข้อ' : 'แล็บประจำข้อ (ยังไม่มี)', 'question_lab'],
          ['chapter_lab', hasChLabs ? 'เปิดแล็บประจำบท' : 'แล็บประจำบท (ยังไม่มี)', 'chapter_lab'],
          ['canvas', 'กระดานทด / วิธีทำ (Canvas)', 'canvas']
        ]) {
          const b = el('button', rId === 'question_lab' && hasQLabs ? 'primary' : '', rLbl);
          b.type = 'button';
          b.addEventListener('click', () => setSplitState(true, targetMode));
          quickBtns.append(b);
        }
        intro.append(quickBtns);

        if (!hasQLabs && !hasChLabs) {
          const emptyHint = el('p', 'hint', 'ยังไม่มีแล็บประจำข้อและแล็บประจำบทสำหรับบทนี้ เลือกสร้าง Lab ตรงขอบเขตด้านล่างหรือสลับไปกระดานทดได้');
          intro.append(emptyHint);
        }

        // Opt-in Custom Function Plotter (only runs when learner explicitly submits an equation)
        const eqForm = el('form', 'filters fr-eq-form');
        const eqIn = document.createElement('input');
        eqIn.type = 'text';
        eqIn.placeholder = 'พล็อตสมการเอง (opt-in) เช่น x^2 + a*x + 1 หรือ sin(x)';
        eqIn.setAttribute('aria-label', 'สมการสำหรับพล็อตบน Lab ฝั่งซ้าย');
        const eqGo = el('button', '', 'พล็อตบน Stage');
        eqGo.type = 'submit';
        eqForm.append(eqIn, eqGo);
        eqForm.addEventListener('submit', e => {
          e.preventDefault();
          const spec = host.StemAutoLab?.buildCustomSpec(eqIn.value, `Plot: ${eqIn.value}`);
          if (!spec) {
            eqIn.setCustomValidity('สมการไม่รองรับ (ใช้ x, a, b, c, sin, cos, exp, sqrt)');
            eqIn.reportValidity();
            return;
          }
          eqIn.setCustomValidity('');
          splitOpen = true;
          bodyWrap.classList.add('is-split');
          visualStage.hidden = false;
          renderVisualStage(q, { renderer: 'graph_2d', label: 'Custom Equation Plotter', spec });
        });
        intro.append(eqForm);

        const queueActions = el('div', 'tools fr-lab-cta');
        const qMsg = el('span', 'hint', '');
        if (host.StemAiLabStudio?.open) {
          const hybridQBtn = el('button', 'primary', '+ สร้าง Lab ประจำข้อ');
          hybridQBtn.type = 'button';
          hybridQBtn.addEventListener('click', () => host.StemAiLabStudio.open({
            scope: 'question',
            question_id: q.id,
            subject_id: q.stem_subject_id || '',
            chapter_id: q.stem_chapter_id || '',
            question: q
          }, async () => {
            loadedDiagramIds.delete(q.id);
            await ensureQuestionDiagrams(q);
          }));
          const hybridChBtn = el('button', '', '+ สร้าง Lab ประจำบท');
          hybridChBtn.type = 'button';
          hybridChBtn.addEventListener('click', () => host.StemAiLabStudio.open({
            scope: 'chapter',
            question_id: null,
            subject_id: q.stem_subject_id || '',
            chapter_id: q.stem_chapter_id || '',
            concept: chLabel
          }, async () => {
            loadedDiagramIds.delete(q.id);
            await ensureQuestionDiagrams(q);
          }));
          queueActions.append(hybridQBtn, hybridChBtn);
        }

        const addQueueBtn = el('button', '', '+ ส่งเข้าคิวทำ Lab');
        if (host.StemLabQueueSync?.bindButton) {
          host.StemLabQueueSync.bindButton(addQueueBtn, q, {
            api,
            requestOptions,
            idleLabel: '+ ส่งเข้าคิวทำ Lab',
            onOpenLab: () => setSplitState(true, 'question_lab'),
            onError: err => { qMsg.textContent = message ? message(err) : err.message; },
            toast: msg => host.StemStudyHome?.toast?.(msg)
          });
        } else {
          addQueueBtn.type = 'button';
          addQueueBtn.disabled = Boolean(q._queuedLab);
          addQueueBtn.addEventListener('click', async () => {
            await api('/lab-queue/enqueue', requestOptions('POST', { question_id: q.id }));
            q._queuedLab = true;
            addQueueBtn.textContent = 'อยู่ในคิวแล้ว';
            addQueueBtn.disabled = true;
          });
        }
        queueActions.append(addQueueBtn);

        if (!Array.isArray(q.dual_labs?.versions) && qDual.length && host.StemDualLabViewer?.mount) {
          const dlBox = el('section', 'callout');
          dlBox.append(el('h4', '', q.dual_labs.solution_unlocked ? 'แล็บประจำข้อ (ปลดล็อก Solution Lab แล้ว)' : 'แล็บประจำข้อ (Workbench พร้อมใช้)'));
          const dlSlot = el('div', '', '');
          dlBox.append(dlSlot);
          host.StemDualLabViewer.mount(dlSlot, {
            ...qDual[0],
            solution_unlocked: Boolean(q.dual_labs.solution_unlocked)
          });
          paneLab.append(dlBox);
        }
        if (chDual.length && host.StemDualLabViewer?.mount) {
          const chBox = el('section', 'callout');
          chBox.append(el('h4', '', `แล็บประจำบท (${chLabel})`));
          const chSlot = el('div', '', '');
          chBox.append(chSlot);
          host.StemDualLabViewer.mount(chSlot, {
            ...chDual[0],
            solution_unlocked: Boolean(q.dual_labs.solution_unlocked)
          });
          paneLab.append(chBox);
        }
        if (openImport) {
          const impBtn = el('button', '', 'วาง JSON/HTML Lab');
          impBtn.type = 'button';
          impBtn.addEventListener('click', () => openImport({ kind: 'diagram', question_id: q.id }));
          queueActions.append(impBtn);
        }
        if (host.__stemCopilot) {
          const copBtn = el('button', '', 'ถาม STEM Copilot');
          copBtn.type = 'button';
          copBtn.addEventListener('click', () => {
            dialog.close();
            host.__stemCopilot.setContext(q.stem_chapter_id ? { chapter_id: q.stem_chapter_id } : {}, q.title || 'โจทย์ STEM');
            host.__stemCopilot.open();
          });
          queueActions.append(copBtn);
        }
        intro.append(queueActions, qMsg);
        paneLab.append(intro);
      }

      switchRightTab(rightTabs.get(q.id));
      card.append(meta, tabBar, paneSolve, paneNotes, paneLab);

      const entry = {
        q, card, fmt, qTimerEl, feedbackBox,
        inlineSubmitBtn, inlinePrevBtn, inlineSkipBtn, inlineNextBtn,
        get readValue() { return readValue; },
        get selectMcqByIndex() { return selectMcqByIndex; },
        lockedInputs, renderAnswerWidget, switchRightTab, refreshLabControlsPane,
        get isDrawn() { return isDrawn(q); }
      };
      widgets.set(q.id, entry);
      return entry;
    }

    function compressStemCanvasDataUrl(rawDataUrl, { maxDim = 1600, quality = 0.82 } = {}) {
      return new Promise(resolve => {
        if (!rawDataUrl || rawDataUrl.length < 400 * 1024 || typeof Image === 'undefined' || typeof document === 'undefined') {
          return resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
        }
        const img = new Image();
        img.onload = () => {
          try {
            const w = img.naturalWidth || img.width || 0;
            const h = img.naturalHeight || img.height || 0;
            if (!w || !h) return resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
            const scale = Math.min(1, maxDim / Math.max(w, h));
            const tw = Math.max(1, Math.round(w * scale));
            const th = Math.max(1, Math.round(h * scale));
            const cv = document.createElement('canvas');
            cv.width = tw;
            cv.height = th;
            const ctx = cv.getContext('2d');
            if (!ctx) return resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, tw, th);
            ctx.drawImage(img, 0, 0, tw, th);
            const jpegUrl = cv.toDataURL('image/jpeg', quality);
            if (jpegUrl && jpegUrl.startsWith('data:image/jpeg') && jpegUrl.length < rawDataUrl.length) {
              return resolve({ mime_type: 'image/jpeg', base64_or_url: jpegUrl });
            }
            resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
          } catch {
            resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
          }
        };
        img.onerror = () => resolve({ mime_type: 'image/png', base64_or_url: rawDataUrl });
        img.src = rawDataUrl;
      });
    }

    async function submitCanvasFor4Step(q, triggerBtn = null) {
      const sc = scratches.get(q.id) || ensureScratch(q);
      const ctrl = sc?.ctrl;
      const w = widgets.get(q.id) || buildQuestionCard(q, idx);
      if (!ctrl || !ctrl.hasInk()) {
        setSplitState(true, 'canvas');
        w.feedbackBox.hidden = false;
        w.feedbackBox.replaceChildren(el('p', 'field-error', 'กรุณาเขียนวิธีทำลงบนกระดานทดก่อนส่งให้ AI ตรวจ'));
        return;
      }
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.textContent = 'กำลังส่งลายมือให้ AI ตรวจ (Step 3–4)…';
      }
      centerBtn.disabled = true;
      try {
        const rawDataUrl = await ctrl.toDataURL();
        const compressed = await compressStemCanvasDataUrl(rawDataUrl, { maxDim: 1600, quality: 0.82 });
        const rawAns = answers.get(q.id);
        const typedText = rawAns && rawAns !== '__canvas__' && rawAns !== '__file__'
          ? (typeof rawAns === 'object' ? JSON.stringify(rawAns) : String(rawAns))
          : '';
        const tSec = timings.get(q.id) || 0;
        const res = await api(`/questions/${q.id}/check`, requestOptions('POST', {
          answer: typedText,
          attachments: [{ mime_type: compressed.mime_type, base64_or_url: compressed.base64_or_url, source: 'canvas' }],
          force_ai: true,
          time_spent_sec: tSec
        }));
        results.set(q.id, toRunnerGradeResult(q, res));
        paintQuestionFeedback(q, results.get(q.id));
        renderPalette();
        syncBottomActions();
        persistSession();
        host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'focus-runner' } }));
        onDone?.();
      } catch (err) {
        w.feedbackBox.hidden = false;
        w.feedbackBox.replaceChildren(el('p', 'field-error', message ? message(err) : err.message));
      } finally {
        centerBtn.disabled = false;
        if (triggerBtn) {
          triggerBtn.disabled = false;
          triggerBtn.textContent = 'ส่งลายมือบนกระดานทดให้ AI ตรวจ (Step 3–4)';
        }
      }
    }

    function paintQuestionFeedback(q, res) {
      const w = widgets.get(q.id);
      if (!w) return;
      w.feedbackBox.hidden = false;

      let statusLabel = 'ตรวจแล้ว';
      let toneClass = '';
      if (needsReview(res)) {
        statusLabel = 'ข้อนี้ยังไม่มีเฉลยในระบบ — รอตรวจทาน';
      } else if (res.status === 'correct' || res.is_correct === true) {
        statusLabel = 'ถูกต้อง!';
        toneClass = 'is-correct';
      } else if (res.status === 'partial' || res.verdict === 'partial') {
        const pct = Math.round(Number(res.score ?? 0.5) * 100);
        statusLabel = `ได้คะแนนบางส่วน (${pct}%)`;
        toneClass = 'is-partial';
      } else if (res.status === 'pending' || res.status === 'grading') {
        statusLabel = 'ส่งเข้าคิวให้ AI Key 3 ตรวจวิธีทำแล้ว';
        toneClass = 'is-partial';
      } else if (res.status === 'reveal_only') {
        statusLabel = 'ปลดล็อกเฉลยละเอียดแล้ว (ดูเพิ่มได้ที่แท็บ 2)';
      } else {
        statusLabel = 'ยังไม่ถูก · บันทึกเข้าศูนย์ข้อผิดพลาดแล้ว';
        toneClass = 'is-wrong';
      }

      const panel = el('div', `callout fr-feedback-card ${toneClass}`);
      const head = el('div', 'fr-feedback-head');
      const statusStrong = el('strong', '', statusLabel);
      head.append(statusStrong);
      if (toneClass === 'is-correct') {
        host.StemMotionUX?.playAnswerFeedback?.(statusStrong, 'correct');
        host.StemMotionUX?.triggerCelebrationBurst?.(head, { levelUp: Boolean(res.mastery_leveled_up) });
      } else if (toneClass === 'is-wrong') {
        host.StemMotionUX?.playAnswerFeedback?.(w.answerBox || panel, 'wrong');
      }
      if (res.correct_answer) {
        const ansSpan = el('span', 'pill-tag', '');
        ansSpan.innerHTML = `เฉลย: ${renderMath(res.correct_answer)}`;
        head.append(ansSpan);
      }
      panel.append(head);

      // Solution Lab unlock choreography ONLY after backend confirms solution_unlocked === true
      if (res.solution_unlocked === true || q.dual_labs?.solution_unlocked === true) {
        const unlockRow = el('div', 'tools fr-solution-unlock-row');
        const unlockBadge = el('span', 'pill-tag is-solution', 'ปลดล็อก Solution Lab แล้ว');
        const unlockCta = el('button', 'chip-btn', 'เปิดดู Solution Lab →');
        unlockCta.type = 'button';
        unlockCta.addEventListener('click', () => w.switchRightTab?.('lab'));
        unlockRow.append(unlockBadge, unlockCta);
        panel.append(unlockRow);
        host.StemMotionUX?.playSolutionUnlock?.(unlockBadge, unlockCta);
      }

      const savedConf = res.confidence_rating ?? confidenceRatings.get(q.id) ?? null;
      const isHcMiss = !needsReview(res) && !res.is_correct && res.status !== 'correct' && res.status !== 'pending' && res.status !== 'reveal_only' &&
        (Boolean(res.is_high_confidence_miss) || Number(savedConf) >= 4);
      if (isHcMiss) {
        const hcBox = el('div', 'callout fr-high-conf-miss');
        hcBox.append(el('strong', '', 'จุดบอดความมั่นใจสูง (High-Confidence Miss)'));
        hcBox.append(el('p', 'hint', 'คุณมั่นใจระดับ ' + (savedConf || 4) + '/5 แต่คำตอบยังไม่ถูก — แนะนำให้บันทึกเข้าศูนย์ตกผลึกเพื่อทบทวนจุดที่เข้าใจคลาดเคลื่อน'));
        panel.append(hcBox);
      }

      // 4-Step diagnostic card when grading metadata is present
      const step = Number(res.resolved_at_step || 0);
      const tokens = Number(res.tokens_used || 0);
      if (step || res.feedback_th || (res.error_tags && res.error_tags.length) || (res.rubric_steps && res.rubric_steps.length) || res.key_suspected) {
        const g4Box = el('div', 'fr-grade4-box');
        const g4Head = el('div', 'fr-grade4-head');
        g4Head.append(el('strong', '', 'ผลตรวจ 4-Step'));
        const isAiUsed = step >= 3 && tokens > 0;
        const pill = el('span', `fr-grade4-pill ${isAiUsed ? 'is-ai' : ''}`, isAiUsed ? `AI 4-Step (${tokens} tokens)` : `0-Token (Step ${step || 2})`);
        g4Head.append(pill);
        g4Box.append(g4Head);

        if (res.feedback_th) {
          const fbDiv = el('div', 'fr-explanation');
          fbDiv.innerHTML = renderRichBody(res.feedback_th);
          g4Box.append(fbDiv);
        }
        if (res.first_error_step) {
          const firstDiv = el('div', 'fr-grade4-first-err');
          firstDiv.innerHTML = `<strong>จุดเริ่มพลาด:</strong> ${esc(res.first_error_step)}`;
          g4Box.append(firstDiv);
        }
        if (res.key_suspected) {
          const keyDiv = el('div', 'fr-grade4-key-warn');
          keyDiv.innerHTML = '<strong>ข้อสังเกตเฉลยต้นฉบับ:</strong> วิธีคิดของคุณสอดคล้องทางวิชาการแต่ขัดกับเฉลยคลัง';
          g4Box.append(keyDiv);
        }
        const tagLabels = (Array.isArray(res.error_tag_labels) && res.error_tag_labels.length)
          ? res.error_tag_labels
          : (Array.isArray(res.error_tags) ? res.error_tags : []);
        if (tagLabels.length) {
          const tagsDiv = el('div', 'fr-grade4-tags');
          for (const t of tagLabels) tagsDiv.append(el('span', 'fr-grade4-tag', t));
          g4Box.append(tagsDiv);
        }
        if (Array.isArray(res.rubric_steps) && res.rubric_steps.length) {
          const ul = el('ul', 'fr-grade4-rubric');
          for (const st of res.rubric_steps) {
            const li = el('li', '');
            li.innerHTML = `<strong>${esc(st.step || 'ขั้นตอน')}:</strong> ${esc(st.note || st.status || '')}`;
            ul.append(li);
          }
          g4Box.append(ul);
        }
        panel.append(g4Box);
      }

      const expText = res.explanation_th || res.explanation;
      if (expText) {
        const expEl = el('div', 'fr-explanation');
        expEl.innerHTML = renderRichBody(expText);
        panel.append(expEl);
      } else if (!res.correct_answer && res.status !== 'pending' && !res.feedback_th) {
        panel.append(el('p', 'hint', 'ข้อนี้ยังไม่มีคำอธิบายเฉลยละเอียดในคลัง'));
      }

      const btnRow = el('div', 'tools');
      const canEscalateAi = !needsReview(res) && step <= 2 && res.verdict !== 'correct' && res.status !== 'correct';
      if (canEscalateAi) {
        const aiBtn = el('button', 'chip-btn', 'ให้ AI วิเคราะห์เพิ่ม');
        aiBtn.type = 'button';
        aiBtn.addEventListener('click', () => checkCurrentPractice({ forceAi: true }));
        btnRow.append(aiBtn);
      }
      if (!w.isDrawn) {
        const canvasBtn = el('button', 'chip-btn', 'ส่งลายมือบนกระดานทดให้ AI ตรวจ (Step 3–4)');
        canvasBtn.type = 'button';
        canvasBtn.addEventListener('click', () => submitCanvasFor4Step(q, canvasBtn));
        btnRow.append(canvasBtn);
      }
      if (!needsReview(res) && ['wrong', 'partial', 'incorrect'].includes(res.status) && !res.is_correct) {
        const alreadyCryst = crystallizedIds.has(q.id);
        const crystBtn = el('button', 'chip-btn', alreadyCryst ? 'ส่งเข้าศูนย์ตกผลึกแล้ว' : 'ส่งเข้าศูนย์ตกผลึก');
        crystBtn.type = 'button';
        crystBtn.disabled = alreadyCryst;
        crystBtn.addEventListener('click', async () => {
          crystBtn.disabled = true;
          crystBtn.textContent = 'กำลังบันทึก…';
          try {
            const rawAns = answers.get(q.id);
            const lastAns = rawAns && rawAns !== '__canvas__' && rawAns !== '__file__'
              ? (typeof rawAns === 'object' ? JSON.stringify(rawAns) : String(rawAns))
              : '';
            await api('/errors/log', requestOptions('POST', {
              question_id: q.id,
              app_source: '3pstem',
              subject: q.subject || '',
              question_snapshot: { id: q.id, title: q.title, content: q.content, answer: res.correct_answer || q.answer, question_type: questionFormat(q) },
              last_user_answer: lastAns,
              verdict: res.verdict || (res.is_correct ? 'correct' : 'incorrect'),
              score: res.score ?? 0,
              resolved_at_step: res.resolved_at_step ?? 2,
              error_tags: res.error_tags || [],
              first_error_step: needsReview(res) ? null : res.first_error_step || null,
              ai_diagnosis: res.feedback_th || '',
              key_suspected: Boolean(res.key_suspected),
              confidence_rating: savedConf,
              is_high_confidence_miss: isHcMiss,
              status: 'inbox'
            }));
            crystallizedIds.add(q.id);
            host.dispatchEvent(new Event('stem:crystallization-changed'));
            crystBtn.textContent = 'ส่งเข้าศูนย์ตกผลึกแล้ว';
          } catch (err) {
            crystBtn.disabled = false;
            crystBtn.textContent = 'ส่งเข้าศูนย์ตกผลึก';
          }
        });
        btnRow.append(crystBtn);
      }
      if (res.explanation && !res.explanation_th) {
        const trBtn = el('button', 'chip-btn', 'แปลเฉลยเป็นไทย');
        trBtn.type = 'button';
        trBtn.addEventListener('click', async () => {
          trBtn.disabled = true;
          trBtn.textContent = 'กำลังแปลเฉลย...';
          try {
            const trRes = await api(`/questions/${q.id}/translate`, requestOptions('POST', { scope: 'solution' }));
            res.explanation_th = trRes.translation?.explanation_th || '';
            paintQuestionFeedback(q, res);
          } catch {
            trBtn.textContent = 'แปลเฉลยไม่สำเร็จ';
            trBtn.disabled = false;
          }
        });
        btnRow.append(trBtn);
      }
      if (Array.isArray(res.solution_diagrams) && res.solution_diagrams.length) {
        const solLabBtn = el('button', 'chip-btn', `เปิด Lab เฉลยฝั่งซ้าย (${res.solution_diagrams.length})`);
        solLabBtn.type = 'button';
        solLabBtn.addEventListener('click', () => setSplitState(true, 'custom'));
        btnRow.append(solLabBtn);
      }
      if (host.StemStudyHome?.navigate || host.__stemCopilot) {
        const askBtn = el('button', 'chip-btn', 'ถาม AI Study Copilot');
        askBtn.type = 'button';
        askBtn.addEventListener('click', () => {
          const promptText = `ช่วยอธิบายแนวคิดและจุดสำคัญของโจทย์ข้อนี้ทีละขั้น:\n${(q.content || '').slice(0, 600)}`;
          setDockState(true, q, promptText);
        });
        btnRow.append(askBtn);
      }
      if (btnRow.children.length) panel.append(btnRow);
      w.feedbackBox.replaceChildren(panel);
      if (api && q.dual_labs && !q.dual_labs.solution_unlocked && !q._refreshingDualLabs) {
        q._refreshingDualLabs = true;
        api('/questions/' + encodeURIComponent(q.id) + '/labs')
          .then(dualRes => {
            if (disposed) return;
            if (dualRes?.ok && Array.isArray(dualRes.items)) {
              q.dual_labs = dualRes;
              widgets.get(q.id)?.refreshLabControlsPane?.();
              if (splitOpen && questions[idx]?.id === q.id) renderVisualStage(q);
            }
          })
          .catch(() => {})
          .finally(() => { q._refreshingDualLabs = false; });
      }
    }

    async function checkCurrentPractice(opts = {}) {
      const q = questions[idx];
      if (!dockPane.hidden) setDockState(true, q);
      const w = buildQuestionCard(q, idx);
      centerBtn.disabled = true;
      try {
        const val = await w.readValue();
        const tSec = timings.get(q.id) || 0;
        if (w.isDrawn) {
          if (q.has_rubric && val && val.file instanceof File && !val.text && !val.png_data_url) {
            const nonce = `fr-${Date.now()}-${q.id}`;
            const subRes = await api(`/questions/${q.id}/freehand?input_source=file_upload`, {
              method: 'POST',
              headers: { 'content-type': 'application/octet-stream', 'x-stem-request-id': nonce },
              body: val.file
            });
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
            paintQuestionFeedback(q, results.get(q.id));
          } else if (q.has_rubric && val && typeof val === 'object' && val.png_data_url && !val.text) {
            const subRes = await api(`/questions/${q.id}/interactive-submit`, requestOptions('POST', val));
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
            paintQuestionFeedback(q, results.get(q.id));
          } else if (val?.text || val?.file || val?.png_data_url || scratches.get(q.id)?.ctrl?.hasInk()) {
            const attachments = [];
            if (val?.file) {
              const rawUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(val.file);
              });
              const compressed = rawUrl.startsWith('data:image/')
                ? await compressStemCanvasDataUrl(rawUrl, { maxDim: 1600, quality: 0.82 })
                : { mime_type: val.file.type || 'application/octet-stream', base64_or_url: rawUrl };
              attachments.push({ ...compressed, source: 'file_upload' });
            }
            const canvasUrl = val?.png_data_url || (scratches.get(q.id)?.ctrl?.hasInk() ? await scratches.get(q.id).ctrl.toDataURL() : '');
            if (canvasUrl) {
              const compressedCanvas = await compressStemCanvasDataUrl(canvasUrl, { maxDim: 1600, quality: 0.82 });
              attachments.push({ ...compressedCanvas, source: 'canvas' });
            }
            const res = await api(`/questions/${q.id}/check`, requestOptions('POST', {
              answer: val?.text || '',
              time_spent_sec: tSec,
              ...(confidenceRatings.has(q.id) ? { confidence_rating: confidenceRatings.get(q.id) } : {}),
              ...(attachments.length ? { attachments, force_ai: true } : (opts?.forceAi ? { force_ai: true } : {}))
            }));
            results.set(q.id, toRunnerGradeResult(q, res));
            paintQuestionFeedback(q, results.get(q.id));
            host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'focus-runner' } }));
            onDone?.();
          } else {
            const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', { verdict: 'reveal_only', time_spent_sec: tSec }));
            results.set(q.id, { status: 'reveal_only', correct_answer: res.correct_answer, explanation: res.explanation, explanation_th: res.explanation_th, solution_diagrams: res.solution_diagrams });
            paintQuestionFeedback(q, results.get(q.id));
          }
        } else {
          if (val === null || val === '' || (typeof val === 'object' && !Object.keys(val).length)) {
            w.feedbackBox.hidden = false;
            w.feedbackBox.replaceChildren(el('p', 'field-error', 'กรุณาเลือกหรือกรอกคำตอบก่อนตรวจ'));
            return;
          }
          const res = await api(`/questions/${q.id}/check`, requestOptions('POST', {
            answer: val,
            time_spent_sec: tSec,
            ...(confidenceRatings.has(q.id) ? { confidence_rating: confidenceRatings.get(q.id) } : {}),
            ...(opts?.forceAi ? { force_ai: true } : {})
          }));
          results.set(q.id, toRunnerGradeResult(q, res));
          paintQuestionFeedback(q, results.get(q.id));
          host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'focus-runner' } }));
          onDone?.();
        }
        renderPalette();
        syncBottomActions();
        persistSession();
      } catch (err) {
        w.feedbackBox.hidden = false;
        w.feedbackBox.replaceChildren(el('p', 'field-error', message ? message(err) : err.message));
      } finally {
        centerBtn.disabled = false;
      }
    }

    async function submitSelfGrade(q, verdict) {
      const tSec = timings.get(q.id) || 0;
      const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', {
        verdict,
        time_spent_sec: tSec,
        ...(confidenceRatings.has(q.id) ? { confidence_rating: confidenceRatings.get(q.id) } : {})
      }));
      results.set(q.id, {
        status: needsReview(res) ? 'needs_review' : verdict,
        is_correct: !needsReview(res) && verdict === 'correct',
        confidence_rating: res.confidence_rating ?? confidenceRatings.get(q.id) ?? null,
        is_high_confidence_miss: Boolean(res.is_high_confidence_miss),
        correct_answer: res.correct_answer,
        explanation: res.explanation,
        explanation_th: res.explanation_th,
        solution_diagrams: res.solution_diagrams
      });
      paintQuestionFeedback(q, results.get(q.id));
      renderPalette();
      syncBottomActions();
      persistSession();
      host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'focus-runner' } }));
      onDone?.();
    }

    async function submitFullExam() {
      if (finished || submittingExam) return;
      submittingExam = true;
      centerBtn.disabled = true;
      centerBtn.textContent = 'กำลังตรวจคำตอบทั้งหมด...';
      dialog.inert = true;
      try {
        // Capture once, including detached widgets, before grading any answer.
        // Retry uses the same snapshot and skips accepted submissions.
        if (!examSnapshot) {
          const snapshot = new Map();
          for (const [qIdx, q] of questions.entries()) {
            const w = buildQuestionCard(q, qIdx);
            const val = await w.readValue();
            const canvas = scratches.get(q.id)?.ctrl;
            const ink = canvas?.hasInk() && !val?.png_data_url ? await canvas.toDataURL() : '';
            snapshot.set(q.id, { val, ink, isDrawn: w.isDrawn, tSec: timings.get(q.id) || 0 });
          }
          examSnapshot = snapshot;
        }

        const batchItems = [];
        const batchQuestions = [];

        for (const q of questions) {
          if (results.has(q.id)) continue;
          const { val, ink, isDrawn, tSec } = examSnapshot.get(q.id);
          if (q.has_rubric && val?.file instanceof File && !ink && !val?.text) {
            const subRes = await api(`/questions/${q.id}/freehand?input_source=file_upload`, {
              method: 'POST',
              headers: { 'content-type': 'application/octet-stream', 'x-stem-request-id': `fr-exam-${set.id || examRequestId}-${q.id}` },
              body: val.file
            });
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
          } else if (isDrawn && val?.png_data_url && q.has_rubric && !val?.text) {
            const subRes = await api(`/questions/${q.id}/interactive-submit`, requestOptions('POST', val));
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
          } else {
            const attachments = [];
            if (val?.file) {
              const data = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(val.file);
              });
              const image = data.startsWith('data:image/')
                ? await compressStemCanvasDataUrl(data)
                : { mime_type: val.file.type || 'application/octet-stream', base64_or_url: data };
              attachments.push({ ...image, source: 'file_upload' });
            }
            if (val?.png_data_url || ink) {
              const image = await compressStemCanvasDataUrl(val?.png_data_url || ink);
              attachments.push({ ...image, source: 'canvas' });
            }
            const answerPayload = isDrawn
              ? (val?.text || '')
              : (val ?? '');
            batchItems.push({
              question_id: q.id,
              answer: answerPayload,
              time_spent_sec: tSec,
              ...(confidenceRatings.has(q.id) ? { confidence_rating: confidenceRatings.get(q.id) } : {}),
              ...(attachments.length ? { attachments, force_ai: true } : val?.structured_json ? { force_ai: true } : {}),
              ...(val?.structured_json ? { structured_json: val.structured_json } : {})
            });
            batchQuestions.push(q);
          }
        }

        if (batchItems.length > 0) {
          const batchRes = await api('/sets/submit-batch', requestOptions('POST', {
            mode: 'exam',
            idempotency_key: `fr-batch-${set.id || examRequestId}`,
            items: batchItems
          }));
          const byId = batchRes?.results || {};
          for (const q of batchQuestions) {
            const res = byId[String(q.id)];
            if (!res) continue;
            if (res.status === 'unanswered' || res.verdict === 'unanswered') {
              results.set(q.id, {
                status: 'unanswered',
                verdict: 'unanswered',
                is_correct: false,
                score: 0,
                error_tags: [],
                error_tag_labels: [],
                feedback_th: '',
                rubric_steps: [],
                correct_answer: res.correct_answer || q.answer || '',
                explanation: res.explanation || '',
                explanation_th: res.explanation_th || '',
                solution_diagrams: res.solution_diagrams
              });
            } else {
              results.set(q.id, toRunnerGradeResult(q, res));
            }
          }
        }

        finished = true;
        savePracticeSession(null);
        clearInterval(timerId);
        host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { source: 'focus-runner-exam' } }));
        onDone?.();
        renderSummary();
      } catch (err) {
        centerBtn.disabled = false;
        centerBtn.textContent = 'ส่งกระดาษคำตอบทั้งหมดอีกครั้ง';
        const w = widgets.get(questions[idx].id);
        if (w) {
          w.feedbackBox.hidden = false;
          w.feedbackBox.replaceChildren(el('p', 'field-error', message ? message(err) : err.message));
        }
      } finally {
        submittingExam = false;
        // Once submitted, keep the snapshot immutable even if a network retry is required.
        dialog.inert = false;
        if (examSnapshot && !finished) {
          for (const w of widgets.values()) w.lockedInputs.forEach(input => { input.disabled = true; });
        }
      }
    }

    function renderSummary() {
      setDockState(false);
      docked?.unmount();
      setSplitState(false);
      paletteDrawer.hidden = true;
      foot.hidden = true;

      let correctCount = 0;
      let partialScore = 0;
      let pendingCount = 0;
      const wrongQs = [];
      let totalTime = 0;

      for (const q of questions) {
        totalTime += (timings.get(q.id) || 0);
        const r = results.get(q.id);
        if (needsReview(r) || ['pending', 'grading'].includes(r?.status)) pendingCount += 1;
        else if (r?.status === 'correct' || r?.is_correct) correctCount += 1;
        else if (r?.status === 'partial') partialScore += Math.max(0, Math.min(1, Number(r.score ?? 0.5)));
        else wrongQs.push(q);
      }

      const gradedCount = questions.length - pendingCount;
      const pct = gradedCount ? Math.round(((correctCount + partialScore) / gradedCount) * 100) : 0;
      const summary = el('section', 'fr-summary');
      const hero = el('div', 'callout');
      hero.innerHTML = `
        <span class="pill-tag">สรุปผลชุดข้อสอบ</span>
        <h2>${esc(set.title || 'ชุดฝึกทำ')}</h2>
        <div class="kpi-grid">
          <article class="hub-kpi"><h3>คะแนนรวม</h3><strong class="tabular-num">${gradedCount ? (correctCount + partialScore) + ' / ' + gradedCount + ' (' + pct + '%)' : 'รอตรวจทาน'}</strong></article>
          <article class="hub-kpi"><h3>ข้อที่ต้องทบทวน</h3><strong class="tabular-num">${wrongQs.length} ข้อ</strong></article>
          <article class="hub-kpi"><h3>รอตรวจทาน</h3><strong class="tabular-num">${pendingCount} ข้อ</strong></article>
          <article class="hub-kpi"><h3>เวลารวม</h3><strong class="tabular-num">${fmtSec(totalTime)}</strong></article>
        </div>
      `;

      const ctaRow = el('div', 'tools');
      if (wrongQs.length) {
        const retryWrong = el('button', 'primary', `ทบทวนเฉพาะข้อที่พลาด (${wrongQs.length} ข้อ)`);
        retryWrong.type = 'button';
        retryWrong.addEventListener('click', () => {
          closeRunner({ clearSaved: true });
          if (host.__launchStemPracticeSet) {
            host.__launchStemPracticeSet({
              set: { ...set, title: `ซ่อมจุดพลาด · ${set.title || ''}`, runner_mode: 'practice' },
              questions: wrongQs
            });
          } else {
            launchSet({
              set: { ...set, title: `ซ่อมจุดพลาด · ${set.title || ''}`, runner_mode: 'practice' },
              questions: wrongQs, api, requestOptions, message, onDone, onNextSet, openPrompt, openImport
            });
          }
        });
        ctaRow.append(retryWrong);
      }
      if (onNextSet) {
        const nextSetBtn = el('button', '', `ทำชุดถัดไป (${questions.length} ข้อใหม่)`);
        nextSetBtn.type = 'button';
        nextSetBtn.addEventListener('click', () => { closeRunner({ clearSaved: true }); onNextSet(questions.map(q => q.id)); });
        ctaRow.append(nextSetBtn);
      }
      const closeBtn = el('button', 'btn-quiet', 'กลับหน้าคลังข้อสอบ');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', () => closeRunner({ clearSaved: true }));
      ctaRow.append(closeBtn);
      hero.append(ctaRow);

      const list = el('ol', 'question-list');
      questions.forEach((q, qIdx) => {
        const r = results.get(q.id) || {};
        const li = el('li', '');
        const meta = el('div', 'question-meta');
        const stLabel = needsReview(r) || ['pending', 'grading'].includes(r.status)
          ? 'รอตรวจทาน'
          : (r.status === 'correct' || r.is_correct)
            ? 'ถูกต้อง'
            : (r.status === 'partial' || r.verdict === 'partial'
              ? `ถูกบางส่วน (${Math.round(Number(r.score ?? 0.5) * 100)}%)`
              : 'ทบทวน');
        meta.append(el('span', 'pill-tag tabular-num', `ข้อที่ ${qIdx + 1}`), el('span', 'pill-tag is-subtle', stLabel));
        if (r.correct_answer) {
          const ansPill = el('span', 'pill-tag', '');
          ansPill.innerHTML = `เฉลย: ${renderMath(r.correct_answer)}`;
          meta.append(ansPill);
        }
        const bDiv = el('div');
        bDiv.innerHTML = `<div>${renderRichBody(q.translation?.content_th || q.content, q.table_markdown)}</div>`;
        li.append(meta, bDiv);
        const tagLabels = (Array.isArray(r.error_tag_labels) && r.error_tag_labels.length)
          ? r.error_tag_labels
          : (Array.isArray(r.error_tags) ? r.error_tags : []);
        if (r.feedback_th || r.first_error_step || tagLabels.length || (Array.isArray(r.rubric_steps) && r.rubric_steps.length)) {
          const g4Summary = el('div', 'fr-grade4-box');
          if (r.feedback_th) {
            const fbDiv = el('div', 'fr-explanation');
            fbDiv.innerHTML = renderRichBody(r.feedback_th);
            g4Summary.append(fbDiv);
          }
          if (r.first_error_step) {
            const errDiv = el('div', 'fr-grade4-first-err');
            errDiv.innerHTML = `<strong>จุดเริ่มพลาด:</strong> ${esc(r.first_error_step)}`;
            g4Summary.append(errDiv);
          }
          if (tagLabels.length) {
            const tagsDiv = el('div', 'fr-grade4-tags');
            for (const t of tagLabels) tagsDiv.append(el('span', 'fr-grade4-tag', t));
            g4Summary.append(tagsDiv);
          }
          if (Array.isArray(r.rubric_steps) && r.rubric_steps.length) {
            const ul = el('ul', 'fr-grade4-rubric');
            for (const st of r.rubric_steps) {
              const stepLi = el('li', '');
              stepLi.innerHTML = `<strong>${esc(st.step || 'ขั้นตอน')}:</strong> ${esc(st.note || st.status || '')}`;
              ul.append(stepLi);
            }
            g4Summary.append(ul);
          }
          li.append(g4Summary);
        }
        const solText = r.explanation_th || r.explanation;
        if (solText) {
          const det = document.createElement('details');
          det.innerHTML = `<summary>ดูวิธีทำและเฉลย</summary><div class="callout">${renderRichBody(solText)}</div>`;
          li.append(det);
        }
        list.append(li);
      });

      summary.append(hero, list);
      cardHost.replaceChildren(summary);
    }

    function renderPalette() {
      const heading = el('strong', 'fr-sheet-title', 'กระดาษคำตอบ · ตอบแล้ว ' + answers.size + ' / ' + questions.length + ' ข้อ');
      const list = el('div', 'fr-sheet-rows');
      for (const [qIdx, q] of questions.entries()) {
        const result = results.get(q.id);
        const fmt = questionFormat(q);
        const answer = answers.get(q.id);
        const response = answer === '__canvas__' ? 'เขียนแล้ว' : answer === '__file__' ? 'แนบไฟล์แล้ว'
          : answer === 'true' && fmt === 'true_false' ? 'ถูก' : answer === 'false' && fmt === 'true_false' ? 'ผิด'
          : typeof answer === 'string' ? answer : answer ? 'เลือกคำตอบแล้ว' : 'ยังไม่ตอบ';
        const btn = el('button', 'chip-btn fr-pal-btn');
        btn.type = 'button';
        btn.append(el('strong', 'tabular-num', 'ข้อ ' + (qIdx + 1)), el('span', '', FORMAT_LABELS[fmt]), el('span', 'fr-sheet-response', response));
        btn.setAttribute('aria-pressed', String(qIdx === idx));
        if (result?.is_correct || result?.status === 'correct') btn.classList.add('is-pal-correct');
        else if (result?.status === 'wrong') btn.classList.add('is-pal-wrong');
        else if (answers.has(q.id)) btn.classList.add('is-pal-answered');
        if (flagged.has(q.id)) btn.classList.add('is-pal-flagged');
        btn.addEventListener('click', () => {
          idx = qIdx;
          paletteOpen = false;
          paletteDrawer.hidden = true;
          navToggleBtn.setAttribute('aria-expanded', 'false');
          renderActive();
          widgets.get(q.id)?.switchRightTab('solve');
          navToggleBtn.focus();
        });
        list.append(btn);
      }
      paletteDrawer.replaceChildren(heading, list);
    }

    function syncBottomActions() {
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx >= questions.length - 1;
      const cur = questions[idx];
      const w = cur ? widgets.get(cur.id) : null;
      let primaryLabel = 'ส่งคำตอบ';
      if (runnerMode === 'exam') {
        primaryLabel = `ส่งกระดาษคำตอบทั้งหมด (${answers.size}/${questions.length})`;
        centerBtn.textContent = primaryLabel;
      } else {
        const done = results.has(cur.id);
        if (!done) {
          primaryLabel = w?.isDrawn && !cur.has_rubric ? 'เปิดเฉลยละเอียด' : 'ส่งคำตอบ';
          centerBtn.textContent = w?.isDrawn && !cur.has_rubric ? 'เปิดเฉลยละเอียด' : 'ส่งคำตอบ + เก็บสถิติ';
        } else {
          primaryLabel = idx < questions.length - 1 ? 'ข้อถัดไป →' : 'สรุปผลชุดข้อสอบ';
          centerBtn.textContent = primaryLabel;
        }
      }
      if (w?.inlineSubmitBtn) {
        w.inlineSubmitBtn.textContent = primaryLabel;
        w.inlineSubmitBtn.disabled = centerBtn.disabled;
      }
      if (w?.inlinePrevBtn) w.inlinePrevBtn.disabled = prevBtn.disabled;
      if (w?.inlineSkipBtn) w.inlineSkipBtn.disabled = nextBtn.disabled;
      if (w?.inlineNextBtn) w.inlineNextBtn.disabled = nextBtn.disabled;
    }

    async function handleCenterAction() {
      if (runnerMode === 'exam') { await submitFullExam(); return; }
      const cur = questions[idx];
      if (!results.has(cur.id)) await checkCurrentPractice();
      else if (idx < questions.length - 1) { idx += 1; renderActive(); }
      else renderSummary();
    }

    function renderActive() {
      if (finished) return;
      host.StemThaiReader?.stopSpeaking?.();
      const q = questions[idx];
      counterPill.textContent = `ข้อ ${idx + 1} / ${questions.length}`;
      if (!dockPane.hidden) setDockState(true, q);
      const w = buildQuestionCard(q, idx);
      cardHost.replaceChildren(w.card);
      if (results.has(q.id)) paintQuestionFeedback(q, results.get(q.id));

      const hasVisibleCustom = Boolean(
        (Array.isArray(q.diagrams) && q.diagrams.length > 0 && (set.include_solution_diagrams || hasCustomAlwaysLab(q))) ||
        (Array.isArray(q.dual_labs?.question_labs) && q.dual_labs.question_labs.length > 0)
      );
      const hasChapterLab = Boolean(
        (Array.isArray(q.dual_labs?.chapter_labs) && q.dual_labs.chapter_labs.length > 0) ||
        (Array.isArray(q.dual_labs?.chapter_diagrams) && q.dual_labs.chapter_diagrams.length > 0)
      );
      // Adaptive split-screen: auto-expand when question has custom Lab, drawn format, or forceSplit
      const wantSplit = Boolean(forceSplit || hasVisibleCustom || isDrawn(q));
      const prefMode = (practiceLab || q.verified_labs?.length || q.dual_labs?.question_labs?.length || hasVisibleCustom) ? 'question_lab' : (hasChapterLab ? 'chapter_lab' : (isDrawn(q) ? 'canvas' : 'question_lab'));
      setSplitState(wantSplit, prefMode);
      if (runnerMode === 'practice' && String(q.id) !== lastRecordedQuestion) {
        lastRecordedQuestion = String(q.id);
        host.dispatchEvent(new CustomEvent('stem:resume', { detail: {
          kind: 'question', id: q.id, label: q.title || 'ข้อ #' + q.id,
          chapter_id: q.stem_chapter_id, session_title: set.title || q.stem_chapter_name || q.title, split: wantSplit
        } }));
      }
      if ((q.lab_version_count || q.has_lab || q.verified_labs?.length || Number(q.diagram_count || 0) > 0 || (wantSplit && prefMode !== 'canvas')) && !loadedDiagramIds.has(q.id)) {
        ensureQuestionDiagrams(q);
      }

      renderPalette();
      syncBottomActions();
      persistSession();
      stageScroll.scrollTop = 0;
    }

    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.textContent = paused ? 'เดินเวลาต่อ' : 'พักเวลา';
    });

    labSplitBtn.addEventListener('click', () => {
      const curQ = questions[idx];
      const curMode = leftModes.get(curQ?.id) || 'question_lab';
      const hasAnyQ = Boolean(practiceLab || (Array.isArray(curQ?.diagrams) && curQ.diagrams.length > 0) || (Array.isArray(curQ?.dual_labs?.question_labs) && curQ.dual_labs.question_labs.length > 0));
      const hasAnyCh = Boolean((Array.isArray(curQ?.dual_labs?.chapter_labs) && curQ.dual_labs.chapter_labs.length > 0) || (Array.isArray(curQ?.dual_labs?.chapter_diagrams) && curQ.dual_labs.chapter_diagrams.length > 0));
      if (splitOpen && curMode !== 'canvas' && curMode !== 'pdf') setSplitState(false);
      else {
        setSplitState(true, hasAnyQ ? 'question_lab' : (hasAnyCh ? 'chapter_lab' : 'question_lab'));
        if (curQ && !loadedDiagramIds.has(curQ.id)) ensureQuestionDiagrams(curQ);
      }
    });

    scratchBtn.addEventListener('click', () => {
      const curQ = questions[idx];
      const curMode = leftModes.get(curQ?.id) || 'auto';
      if (splitOpen && curMode === 'canvas') setSplitState(false);
      else setSplitState(true, 'canvas');
    });

    navToggleBtn.addEventListener('click', () => {
      paletteOpen = !paletteOpen;
      navToggleBtn.setAttribute('aria-expanded', String(paletteOpen));
      paletteDrawer.hidden = !paletteOpen;
    });

    exitBtn.addEventListener('click', () => {
      if (!finished && (answers.size > 0 || results.size > 0)) {
        if (!window.confirm('ต้องการออกจากหน้าทำข้อสอบชุดนี้หรือไม่?')) return;
      }
      closeRunner({ clearSaved: true });
    });

    prevBtn.addEventListener('click', () => { if (idx > 0) { idx -= 1; renderActive(); } });
    nextBtn.addEventListener('click', () => { if (idx < questions.length - 1) { idx += 1; renderActive(); } });
    centerBtn.addEventListener('click', () => { handleCenterAction().catch(() => {}); });

    function onKeyDown(e) {
      if (e.defaultPrevented || e.target === divider || dockPane.contains(e.target)) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag)) return;
      if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); idx -= 1; renderActive(); }
      else if (e.key === 'ArrowRight' && idx < questions.length - 1) { e.preventDefault(); idx += 1; renderActive(); }
      else if (['1', '2', '3', '4', '5'].includes(e.key)) widgets.get(questions[idx]?.id)?.selectMcqByIndex?.(Number(e.key) - 1);
      else if (e.key.toLowerCase() === 's') { e.preventDefault(); scratchBtn.click(); }
      else if (e.key.toLowerCase() === 'l') { e.preventDefault(); labSplitBtn.click(); }
      else if (e.key.toLowerCase() === 'n') { e.preventDefault(); navToggleBtn.click(); }
    }
    window.addEventListener('keydown', onKeyDown);

    function syncMicroRestBanner() {
      if (!microRest) { restBanner.hidden = true; return; }
      const rs = microRest.getState();
      if (rs.onBreak) {
        restBanner.hidden = false;
        const skipBtn = el('button', 'chip-btn', 'กลับไปฝึกต่อ');
        skipBtn.type = 'button';
        skipBtn.addEventListener('click', () => { microRest.skipBreak(); paused = false; pauseBtn.textContent = 'พักเวลา'; syncMicroRestBanner(); });
        restBanner.replaceChildren(el('span', '', 'กำลังพักสมอง ' + fmtSec(rs.breakRemaining)), skipBtn);
        return;
      }
      if (rs.promptVisible) {
        restBanner.hidden = false;
        const startBtn = el('button', 'primary', 'เริ่มพัก 5 นาที');
        startBtn.type = 'button';
        startBtn.addEventListener('click', () => { microRest.startBreak(); paused = true; pauseBtn.textContent = 'ทำต่อ'; syncMicroRestBanner(); });
        const snoozeBtn = el('button', 'chip-btn', 'เลื่อนอีก 10 นาที');
        snoozeBtn.type = 'button';
        snoozeBtn.addEventListener('click', () => { microRest.snooze(); syncMicroRestBanner(); });
        const dismissBtn = el('button', 'btn-quiet', 'ปิดแจ้งเตือน');
        dismissBtn.type = 'button';
        dismissBtn.addEventListener('click', () => { microRest.dismiss(); syncMicroRestBanner(); });
        restBanner.replaceChildren(el('span', '', 'โฟกัสครบ 35 นาทีแล้ว แนะนำพักสายตาสั้นๆ 5 นาที'), startBtn, snoozeBtn, dismissBtn);
        return;
      }
      restBanner.hidden = true;
    }

    timerId = setInterval(() => {
      if (finished || submittingExam || examSnapshot) return;
      if (microRest?.getState().onBreak) {
        const after = microRest.tickBreak(1);
        if (!after.onBreak) {
          paused = false;
          pauseBtn.textContent = 'พักเวลา';
        }
        syncMicroRestBanner();
        return;
      }
      if (paused) return;
      const q = questions[idx];
      if (q) {
        const nextT = (timings.get(q.id) || 0) + 1;
        timings.set(q.id, nextT);
        const w = widgets.get(q.id);
        if (w) w.qTimerEl.textContent = `ใช้เวลาข้อนี้ ${nextT}s`;
      }
      if (runnerMode === 'exam') {
        totalSec = Math.max(0, totalSec - 1);
        timerPill.textContent = fmtSec(totalSec);
        if (totalSec <= 180) timerPill.classList.add('is-warning');
        if (totalSec === 0) { paused = true; submitFullExam(); }
      } else {
        totalSec += 1;
        timerPill.textContent = fmtSec(totalSec);
        if (microRest) {
          const rs = microRest.tick(1);
          if (rs.promptVisible && restBanner.hidden) syncMicroRestBanner();
        }
      }
    }, 1000);

    renderActive();
    return { dispose: cleanup, close: closeRunner };
  }

  async function renderSetsHub(container, opts) {
    const { target = {}, api, requestOptions, message, taxonomy, onRefresh, openPrompt, openImport } = opts;
    const shell = el('div', 'sets-hub-shell');
    const sk = host.StemLoader ? host.StemLoader.skeletonCards(4, { hero: true, label: 'กำลังจัดชุดข้อสอบแนะนำตามคลัง…' }) : el('p', 'hint', 'กำลังโหลดชุดข้อสอบ...');
    shell.append(sk);
    container.replaceChildren(shell);

    let rec;
    try {
      rec = await api('/sets/recommended?source_pool=curated');
    } catch (err) {
      const errText = message ? message(err) : err.message;
      shell.replaceChildren(host.StemLoader
        ? host.StemLoader.errorCard(errText, () => renderSetsHub(container, opts))
        : el('p', 'hint', errText));
      return;
    }
    sk.remove();
    const cfg = {
      chapter_id: target.chapter_id || '',
      subject_id: target.subject_id || '',
      subtopic_id: target.subtopic_id || '',
      collection_id: target.collection_id || '',
      contest_name: '',
      diff_min: '',
      diff_max: '',
      mode: '',
      q: '',
      count: 10,
      runner_mode: 'practice',
      unsolved_only: true
    };

    const launcher = el('section', 'set-launcher-card');
    launcher.innerHTML = `
      <div class="lp-node-meta">
        <span class="pill-tag">1-Click Smart Set</span>
        <span class="pill-tag is-subtle tabular-num">คลังพร้อมทำ ${Number(rec.total_active || 0).toLocaleString('th-TH')} ข้อ</span>
        <span class="pill-tag is-subtle tabular-num">แสดงวิธีทำ/พิสูจน์ ${Number(rec.freehand_count || 0).toLocaleString('th-TH')} ข้อ</span>
      </div>
      <h2>เลือกชุดฝึกทำหรือสอบจับเวลา</h2>
    `;

    const allChapters = [];
    for (const s of (taxonomy?.subjects || [])) {
      for (const c of (s.chapters || [])) {
        allChapters.push([c.id, `${s.name_th} · ${c.name_th}`]);
      }
    }

    const row1 = el('div', 'upload-controls');
    const subjectSel = document.createElement('select');
    subjectSel.append(new Option('ทุกวิชา', ''), ...(taxonomy?.subjects || []).map(s => new Option(s.name_th, s.id)));
    subjectSel.value = cfg.subject_id;
    const chSel = document.createElement('select');
    const chaptersForSubject = subject => allChapters.filter(([id]) => !subject ||
      (taxonomy?.subjects || []).find(s => s.id === subject)?.chapters?.some(c => c.id === id));
    chSel.append(new Option('ทุกบทเรียน', ''), ...chaptersForSubject(cfg.subject_id).map(([id, lbl]) => new Option(lbl, id)));
    chSel.value = cfg.chapter_id;

    const colSel = document.createElement('select');
    const colList = (rec.collection_packs || []).filter(c => !c.is_bulk_archive);
    colSel.append(
      new Option('ทุกชุดข้อสอบ 3PMock', ''),
      ...colList.map(c => {
        const cid = String(c.collection_id ?? c.id);
        const cnt = Number(c.total ?? c.question_count ?? 0);
        return new Option(`${c.title} (${cnt.toLocaleString('th-TH')} ข้อ)`, cid);
      })
    );
    colSel.value = String(cfg.collection_id || '');

    const contestSel = document.createElement('select');
    contestSel.append(
      new Option('ทุกสนามสอบ / แหล่งข้อมูล', ''),
      ...(rec.contest_packs || []).map(c => new Option(`${c.contest_name} (${Number(c.total).toLocaleString('th-TH')} ข้อ)`, c.contest_name))
    );

    const modeSel = document.createElement('select');
    modeSel.append(
      new Option('คละรูปแบบ', ''),
      new Option('ปรนัย (เลือกช้อยส์)', 'mcq'),
      new Option('คำตอบสั้น', 'short'),
      new Option('แสดงวิธีทำ / พิสูจน์', 'freehand')
    );
    modeSel.value = cfg.mode;
    modeSel.setAttribute('aria-label', 'รูปแบบคำตอบ');

    const wrapField = (lbl, ctrl) => { const f = el('label', '', lbl); f.append(ctrl); return f; };
    row1.append(wrapField('วิชา', subjectSel), wrapField('บทเรียน', chSel), wrapField('ชุดข้อสอบ 3PMock', colSel), wrapField('สนามสอบ', contestSel));

    const diffRow = el('div', 'diff-tier-bar');
    for (const [dMin, dMax, lbl] of [
      ['', '', 'ทุกระดับความยาก'], ['1.0', '3.5', '1.0–3.5 พื้นฐาน'], ['3.6', '5.5', '3.6–5.5 มาตรฐาน'],
      ['5.6', '7.5', '5.6–7.5 แข่งขัน'], ['7.6', '9.0', '7.6–9.0 สอวน. / AIME'], ['9.1', '10.0', '9.1–10.0 TMO / IMO']
    ]) {
      const b = el('button', 'chip-btn', lbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(cfg.diff_min === dMin && cfg.diff_max === dMax));
      b.addEventListener('click', () => {
        cfg.diff_min = dMin; cfg.diff_max = dMax;
        diffRow.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
      });
      diffRow.append(b);
    }

    const optRow = el('div', 'tools');
    const countRow = el('div', 'chip-row');
    for (const cNum of [5, 10, 15, 20]) {
      const b = el('button', 'chip-btn tabular-num', `${cNum} ข้อ`);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(cfg.count === cNum));
      b.addEventListener('click', () => {
        cfg.count = cNum;
        startBtn.textContent = `เริ่มทำชุดข้อสอบ (${cfg.count} ข้อ)`;
        countRow.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
      });
      countRow.append(b);
    }

    const rModeSel = document.createElement('select');
    rModeSel.setAttribute('aria-label', 'วิธีทำชุดข้อสอบ');
    rModeSel.append(new Option('โหมดฝึกทีละข้อ + เฉลยทันที', 'practice'), new Option('โหมดสอบจับเวลาจริง', 'exam'));
    rModeSel.addEventListener('change', () => { cfg.runner_mode = rModeSel.value; });

    const unsolCheck = document.createElement('input');
    unsolCheck.type = 'checkbox'; unsolCheck.checked = cfg.unsolved_only;
    unsolCheck.addEventListener('change', () => { cfg.unsolved_only = unsolCheck.checked; });
    const unsolLabel = el('label', 'inline-check');
    unsolLabel.append(unsolCheck, document.createTextNode('เฉพาะข้อที่ยังไม่เคยตอบถูก'));

    const startBtn = el('button', 'primary', `เริ่มทำชุดข้อสอบ (${cfg.count} ข้อ)`);
    startBtn.type = 'button';
    const saveStartBtn = el('button', '', 'บันทึกเป็น Mock & เริ่มทำ');
    saveStartBtn.type = 'button';
    const statusMsg = el('span', 'hint', '');

    async function launchFromPayload(payload) {
      statusMsg.textContent = 'กำลังจัดชุดข้อสอบ...';
      try {
        const res = await api('/sets/generate', requestOptions('POST', { source_pool: 'curated', ...payload }));
        if (!res.questions?.length) {
          statusMsg.textContent = 'ไม่พบข้อสอบที่ตรงเงื่อนไขนี้ ลองขยายช่วงความยากหรือเอา "ยังไม่เคยตอบถูก" ออก';
          return;
        }
        statusMsg.textContent = '';
        if (host.__launchStemPracticeSet) {
          host.__launchStemPracticeSet({
            set: res.set,
            questions: res.questions,
            onNextSet: prevIds => launchFromPayload({ ...payload, exclude_ids: prevIds })
          });
        } else {
          launchSet({
            set: res.set, questions: res.questions, api, requestOptions, message,
            onDone: onRefresh, onNextSet: prevIds => launchFromPayload({ ...payload, exclude_ids: prevIds }),
            openPrompt, openImport
          });
        }
      } catch (err) {
        statusMsg.textContent = message ? message(err) : err.message;
      }
    }

    subjectSel.addEventListener('change', () => {
      cfg.subject_id = subjectSel.value;
      cfg.chapter_id = cfg.subtopic_id = '';
      chSel.replaceChildren(new Option('ทุกบทเรียน',''), ...chaptersForSubject(cfg.subject_id).map(([id,label]) => new Option(label,id)));
      colSel.value = '';
      cfg.collection_id = '';
    });
    chSel.addEventListener('change', () => {
      cfg.chapter_id = chSel.value;
      cfg.subtopic_id = '';
    });
    colSel.addEventListener('change', () => {
      cfg.collection_id = colSel.value;
    });

    const buildPayload = (savePaper = false) => ({
      chapter_id: chSel.value || '',
      subject_id: (chSel.value || colSel.value) ? '' : (subjectSel.value || ''),
      subtopic_id: cfg.subtopic_id || '',
      collection_id: colSel.value || '',
      contest_name: contestSel.value || '',
      mode: modeSel.value || '',
      diff_min: cfg.diff_min || null,
      diff_max: cfg.diff_max || null,
      count: cfg.count,
      runner_mode: cfg.runner_mode,
      unsolved_only: cfg.unsolved_only,
      save_paper: savePaper
    });

    startBtn.addEventListener('click', () => launchFromPayload(buildPayload(false)));
    saveStartBtn.addEventListener('click', () => launchFromPayload(buildPayload(true)));

    const answerOptions = el('div', 'upload-controls');
    answerOptions.append(wrapField('รูปแบบคำตอบ', modeSel), wrapField('วิธีทำชุดข้อสอบ', rModeSel));
    optRow.append(countRow, unsolLabel, startBtn, saveStartBtn);
    if (cfg.chapter_id || cfg.subtopic_id || cfg.collection_id || cfg.subject_id) {
      const activeBar = el('div', 'active-filter-bar');
      const lbls = [];
      if (cfg.subject_id && !cfg.chapter_id) lbls.push(`วิชา: ${cfg.subject_id}`);
      if (cfg.chapter_id) lbls.push(`บท: ${cfg.chapter_id}`);
      if (cfg.subtopic_id) lbls.push(`หัวข้อย่อย: ${cfg.subtopic_id}`);
      if (cfg.collection_id) lbls.push(`ชุดข้อสอบ: #${cfg.collection_id}`);
      const clearBtn = el('button', 'btn-quiet', 'ล้างตัวกรอง (ดูทุกบท)');
      clearBtn.type = 'button';
      clearBtn.addEventListener('click', () => {
        cfg.subject_id = '';
        subjectSel.value = '';
        subjectSel.dispatchEvent(new Event('change'));
        cfg.chapter_id = '';
        cfg.subtopic_id = '';
        cfg.collection_id = '';
        chSel.value = '';
        colSel.value = '';
        activeBar.remove();
      });
      activeBar.append(el('span', 'pill-tag', `กำลังกรอง: ${lbls.join(' · ')}`), clearBtn);
      launcher.append(activeBar);
    }
    launcher.append(answerOptions, row1, diffRow, optRow, statusMsg);
    shell.append(launcher);

    // Proof & Freehand Pack Banner (with 1-click Archive Proof Promoter)
    const freeBanner = el('section', 'callout');
    freeBanner.append(
      el('strong', '', `ฝึกแสดงวิธีทำ / โจทย์พิสูจน์ (Freehand · ${Number(rec.freehand_count || 0).toLocaleString('th-TH')} ข้อ)`),
      el('p', 'hint', 'เปิดกระดานวาดแสดงวิธีทำหรือแนบรูปลายมือเพื่อฝึกเขียนพิสูจน์ สอวน. / TMO / Olympiad')
    );
    const fTools = el('div', 'tools');
    if (rec.freehand_count > 0) {
      const goFree = el('button', 'primary', 'ฝึกเขียนวิธีทำ 5 ข้อ');
      goFree.type = 'button';
      goFree.addEventListener('click', () => launchFromPayload({
        title: 'ชุดฝึกเขียนวิธีทำและพิสูจน์',
        mode: 'freehand',
        count: 5,
        runner_mode: 'practice'
      }));
      fTools.append(goFree);
    }
    const pullProofBtn = el('button', '', 'ดึงโจทย์พิสูจน์จากคลังกลาง (+100 ข้อ)');
    pullProofBtn.type = 'button';
    pullProofBtn.addEventListener('click', async () => {
      pullProofBtn.disabled = true;
      pullProofBtn.textContent = 'กำลังดึงโจทย์พิสูจน์...';
      try {
        const res = await api('/archive/promote-proofs', requestOptions('POST', { limit: 100, chapter_id: chSel.value || '' }));
        statusMsg.textContent = `เพิ่มโจทย์พิสูจน์เข้าคลังแล้ว ${res.promoted_count} ข้อ`;
        onRefresh?.();
        await renderSetsHub(container, { target, api, requestOptions, message, taxonomy, onRefresh, openPrompt, openImport });
      } catch (err) {
        const is404 = err?.message === 'HTTP_404' || /404/.test(String(err?.message || ''));
        statusMsg.textContent = is404
          ? 'Backend 3PMock ยังไม่มี endpoint /stem/archive/promote-proofs (HTTP 404) — โปรด build /opt/3pmock เป็น v3.5.0'
          : (message ? message(err) : err.message);
        pullProofBtn.textContent = 'ดึงโจทย์พิสูจน์จากคลังกลาง (+100 ข้อ)';
        pullProofBtn.disabled = false;
      }
    });
    fTools.append(pullProofBtn);
    freeBanner.append(fTools);
    shell.append(freeBanner);

    if (rec.error_drill_count > 0) {
      const errBanner = el('section', 'callout is-warning');
      errBanner.append(
        el('strong', '', `ซ่อมข้อผิดพลาดค้างทบทวน (${rec.error_drill_count} ข้อ)`),
        el('p', 'hint', 'ดึงเฉพาะข้อที่คุณเคยตอบผิดจาก Error Log มาทำซ้ำทีละข้อ')
      );
      const goErr = el('button', 'primary', `เริ่มทบทวนข้อผิด (${Math.min(10, rec.error_drill_count)} ข้อ)`);
      goErr.type = 'button';
      goErr.addEventListener('click', () => launchFromPayload({
        title: 'ชุดซ่อมข้อผิดพลาด (Error Drill)', error_drill: true, count: Math.min(15, rec.error_drill_count), runner_mode: 'practice'
      }));
      errBanner.append(goErr);
      shell.append(errBanner);
    }

    if (colList.length) {
      const colSection = el('section', '');
      colSection.append(el('h3', '', 'ชุดข้อสอบ 3PMock — สอวน. / TMO / รายชุด'));
      const grid = el('div', 'rec-set-grid');
      for (const cp of colList) {
        const parsed = host.StemStudyHome?.formatExamPackTitle
          ? host.StemStudyHome.formatExamPackTitle(cp.title)
          : { tags: [], displayTitle: cp.title, rawTitle: cp.title };
        const card = el('article', 'rec-set-card');
        const pct = cp.total ? Math.round((Number(cp.solved || 0) / cp.total) * 100) : 0;
        const tagHtml = [
          ...parsed.tags.map(t => `<span class="pill-tag is-subtle">${esc(t)}</span>`),
          cp.contest_name ? `<span class="pill-tag is-subtle">${esc(cp.contest_name)}</span>` : ''
        ].filter(Boolean).join('');
        card.innerHTML = `
          ${tagHtml ? `<div class="rec-set-tags">${tagHtml}</div>` : ''}
          <h4 class="rec-set-title" title="${esc(parsed.rawTitle)}">${esc(parsed.displayTitle)}</h4>
          <div class="hint tabular-num">ทั้งหมด ${Number(cp.total).toLocaleString('th-TH')} ข้อ · ทำแล้ว ${Number(cp.solved || 0).toLocaleString('th-TH')} ข้อ (${pct}%)</div>
          <div class="lp-progress"><div class="lp-progress-fill" style="width:${Math.max(3, pct)}%"></div></div>
        `;
        const btns = el('div', 'rec-set-footer');
        const b1 = el('button', 'primary rec-set-cta', 'ฝึก 10 ข้อ →');
        b1.type = 'button';
        b1.addEventListener('click', () => launchFromPayload({ title: `ฝึก · ${parsed.displayTitle}`, collection_id: cp.collection_id ?? cp.id, count: 10, runner_mode: 'practice', unsolved_only: true }));
        const b2 = el('button', '', 'จับเวลา 15 ข้อ');
        b2.type = 'button';
        b2.addEventListener('click', () => launchFromPayload({ title: `Mock · ${cp.title}`, collection_id: cp.collection_id ?? cp.id, count: 15, runner_mode: 'exam', unsolved_only: true }));
        btns.append(b1, b2);
        card.append(btns);
        grid.append(card);
      }
      colSection.append(grid);
      shell.append(colSection);
    }

    if (rec.contest_packs?.length) {
      const cSection = el('section', '');
      cSection.append(el('h3', '', 'ชุดข้อสอบแนะนำตามสนามแข่งขันและแหล่งข้อสอบ'));
      const grid = el('div', 'rec-set-grid');
      for (const cp of rec.contest_packs) {
        const card = el('article', 'rec-set-card');
        const diffRange = (cp.min_diff && cp.max_diff) ? `Diff ${Number(cp.min_diff).toFixed(1)}–${Number(cp.max_diff).toFixed(1)}` : '';
        const pct = cp.total ? Math.round((Number(cp.solved || 0) / cp.total) * 100) : 0;
        card.innerHTML = `
          <div class="lp-node-meta">
            <span class="pill-tag">${esc(cp.contest_name)}</span>
            ${diffRange ? `<span class="pill-tag is-subtle tabular-num">${esc(diffRange)}</span>` : ''}
          </div>
          <div class="hint tabular-num">ทั้งหมด ${Number(cp.total).toLocaleString('th-TH')} ข้อ · ทำแล้ว ${Number(cp.solved).toLocaleString('th-TH')} ข้อ (${pct}%)</div>
          <div class="lp-progress"><div class="lp-progress-fill" style="width:${Math.max(3, pct)}%"></div></div>
        `;
        const btns = el('div', 'tools');
        const b1 = el('button', 'primary', 'ฝึก 10 ข้อ');
        b1.type = 'button';
        b1.addEventListener('click', () => launchFromPayload({ title: `ฝึก ${cp.contest_name}`, contest_name: cp.contest_name, count: 10, runner_mode: 'practice', unsolved_only: true }));
        const b2 = el('button', '', 'จับเวลา 15 ข้อ');
        b2.type = 'button';
        b2.addEventListener('click', () => launchFromPayload({ title: `Mock ${cp.contest_name}`, contest_name: cp.contest_name, count: 15, runner_mode: 'exam', unsolved_only: true }));
        btns.append(b1, b2);
        card.append(btns);
        grid.append(card);
      }
      cSection.append(grid);
      shell.append(cSection);
    }

    if (rec.chapter_packs?.length) {
      const chSection = el('section', '');
      chSection.append(el('h3', '', 'ชุดข้อสอบแนะนำตามบทเรียน'));
      const grid = el('div', 'rec-set-grid');
      for (const chp of rec.chapter_packs) {
        const card = el('article', 'rec-set-card');
        const pct = chp.total ? Math.round((chp.solved / chp.total) * 100) : 0;
        card.innerHTML = `
          <div class="lp-node-meta">
            <span class="pill-tag is-subtle">${esc(chp.subject_th)}</span>
            ${chp.avg_diff ? `<span class="pill-tag is-subtle tabular-num">Avg Diff ${chp.avg_diff}</span>` : ''}
          </div>
          <h4>${esc(chp.name_th)}</h4>
          <div class="hint tabular-num">${Number(chp.total).toLocaleString('th-TH')} ข้อ · ผ่านแล้ว ${Number(chp.solved).toLocaleString('th-TH')} ข้อ (${pct}%)</div>
          <div class="lp-progress"><div class="lp-progress-fill" style="width:${Math.max(3, pct)}%"></div></div>
        `;
        const btns = el('div', 'tools');
        const b1 = el('button', 'primary', 'เริ่มทำ 10 ข้อ');
        b1.type = 'button';
        b1.addEventListener('click', () => launchFromPayload({ title: `ฝึก ${chp.name_th}`, chapter_id: chp.chapter_id, count: 10, runner_mode: 'practice', unsolved_only: true }));
        const b2 = el('button', '', 'จับเวลา 15 ข้อ');
        b2.type = 'button';
        b2.addEventListener('click', () => launchFromPayload({ title: `Mock ${chp.name_th}`, chapter_id: chp.chapter_id, count: 15, runner_mode: 'exam' }));
        btns.append(b1, b2);
        card.append(btns);
        grid.append(card);
      }
      chSection.append(grid);
      shell.append(chSection);
    }
  }

  host.StemFocusRunner = { launchSet, renderSetsHub, questionFormat };
  Object.assign(host.StemFocusRunner, {
    selectLabVersion,
    loadPracticeSession,
    savePracticeSession,
    figureUrl,
    needsReview,
    toRunnerGradeResult,
    resolveQpcerAutoState,
    resolveQpcerDisplayState,
    formatScaffoldingLabel,
    formatChapterLabel,
    formatDifficultyLabel
  });
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = host.StemFocusRunner;
  }
})(typeof window !== 'undefined' ? window : globalThis);
