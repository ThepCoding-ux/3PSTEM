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

  function launchSet({ set = {}, questions = [], api, requestOptions, message, onDone, onNextSet }) {
    if (!Array.isArray(questions) || !questions.length) {
      return;
    }

    const runnerMode = set.runner_mode === 'exam' ? 'exam' : 'practice';
    const dialog = document.createElement('dialog');
    dialog.className = 'focus-runner-dialog';
    dialog.setAttribute('aria-label', set.title || 'Focus Practice Runner');
    document.body.dataset.focusRunner = '1';

    let idx = 0;
    let totalSec = runnerMode === 'exam' ? Math.max(60, (Number(set.duration_min) || 30) * 60) : 0;
    let paused = false;
    let scratchOpen = false;
    let paletteOpen = false;
    let finished = false;
    let timerId = null;

    const timings = new Map();
    const answers = new Map();
    const results = new Map();
    const flagged = new Set();
    const widgets = new Map();
    const scratches = new Map();

    // HUD Bar
    const hud = el('header', 'fr-hud');
    const hudLeft = el('div', 'fr-hud-group');
    const modePill = el('span', 'pill-tag', runnerMode === 'exam' ? 'สอบจับเวลาจริง' : 'ฝึกทีละข้อ + เก็บ Error Log');
    const titleEl = el('strong', 'fr-title', set.title || 'ชุดฝึกทำ 3PSTEM');
    hudLeft.append(modePill, titleEl);

    const hudRight = el('div', 'fr-hud-group');
    const counterPill = el('span', 'pill-tag is-subtle tabular-num', `ข้อ 1 / ${questions.length}`);
    const timerPill = el('span', 'pill-tag is-subtle tabular-num fr-timer', fmtSec(totalSec));
    const pauseBtn = el('button', 'btn-quiet', 'พักเวลา');
    pauseBtn.type = 'button';
    const scratchBtn = el('button', 'chip-btn', 'กระดาษทด (S)');
    scratchBtn.type = 'button';
    scratchBtn.setAttribute('aria-pressed', 'false');
    const navToggleBtn = el('button', 'chip-btn', 'สารบัญข้อ (N)');
    navToggleBtn.type = 'button';
    navToggleBtn.setAttribute('aria-pressed', 'false');
    const exitBtn = el('button', 'btn-quiet', 'ออก');
    exitBtn.type = 'button';
    hudRight.append(counterPill, timerPill, pauseBtn, scratchBtn, navToggleBtn, exitBtn);
    hud.append(hudLeft, hudRight);

    // Question Navigator Palette
    const paletteDrawer = el('div', 'fr-palette');
    paletteDrawer.hidden = true;

    // Main Stage + Side-by-Side Scratchpad
    const bodyWrap = el('div', 'fr-body');
    const stageScroll = el('div', 'fr-stage');
    const cardHost = el('div', 'fr-card-host');
    stageScroll.append(cardHost);

    const scratchPane = el('aside', 'fr-scratchpad');
    scratchPane.hidden = true;
    const scratchHead = el('div', 'fr-scratchpad-head');
    scratchHead.append(el('strong', '', 'กระดาษทด (แยกตามข้อ)'));
    const scratchStage = el('div', 'fr-scratchpad-stage');
    scratchPane.append(scratchHead, scratchStage);

    bodyWrap.append(stageScroll, scratchPane);

    // Sticky Bottom Bar (3PApply Style)
    const foot = el('footer', 'fr-foot');
    const prevBtn = el('button', 'fr-nav-btn', '← ข้อก่อนหน้า');
    prevBtn.type = 'button';
    const centerBtn = el('button', 'primary fr-primary-btn', 'ตรวจคำตอบข้อนี้ + เก็บสถิติ');
    centerBtn.type = 'button';
    const nextBtn = el('button', 'fr-nav-btn', 'ข้อถัดไป →');
    nextBtn.type = 'button';
    foot.append(prevBtn, centerBtn, nextBtn);

    dialog.append(hud, paletteDrawer, bodyWrap, foot);
    document.body.append(dialog);
    dialog.showModal();

    const cleanup = () => {
      if (timerId) clearInterval(timerId);
      timerId = null;
      delete document.body.dataset.focusRunner;
      window.removeEventListener('keydown', onKeyDown);
      dialog.remove();
    };
    dialog.addEventListener('close', cleanup, { once: true });

    function ensureScratch(q) {
      if (scratches.has(q.id)) return scratches.get(q.id);
      const wrap = el('div', 'fr-scratch-slot');
      const tools = el('div', 'canvas-tools');
      const board = document.createElement('canvas');
      board.setAttribute('aria-label', `กระดาษทดข้อ ${q.id}`);
      const ctrl = host.StemCanvas
        ? host.StemCanvas.create(board, '', () => {})
        : null;
      if (ctrl) {
        ctrl.settings.paper = q.canvas_preset || 'dot';
        ctrl.refresh();
        for (const [tId, tLbl] of [['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้น'], ['eraser', 'ยางลบ']]) {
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
        for (const pid of (host.StemCanvas.CANVAS_PRESETS || ['dot', 'lined', 'grid', 'blank', 'coordinate_plane'])) {
          presetSel.append(new Option(pid, pid));
        }
        presetSel.value = ctrl.settings.paper;
        presetSel.addEventListener('change', () => {
          ctrl.settings.paper = presetSel.value;
          ctrl.refresh();
        });
        const undoB = el('button', 'btn-quiet', 'ย้อน');
        undoB.type = 'button';
        undoB.addEventListener('click', () => ctrl.undo());
        const clearB = el('button', 'btn-quiet', 'ล้าง');
        clearB.type = 'button';
        clearB.addEventListener('click', () => ctrl.clear());
        tools.append(presetSel, undoB, clearB);
      }
      wrap.append(tools, board);
      const item = { wrap, ctrl };
      scratches.set(q.id, item);
      return item;
    }

    function buildQuestionCard(q, qIdx) {
      if (widgets.has(q.id)) return widgets.get(q.id);
      const card = el('article', 'fr-card');
      const fmt = q.stem_format || q.response_mode || (q.question_type === 'mcq' ? 'mcq' : (q.question_type === 'subjective' ? 'freehand' : 'short'));
      const isDrawn = q.response_mode === 'freehand' || DRAWN_FORMATS.has(fmt);

      const meta = el('div', 'fr-card-meta');
      const mLeft = el('div', 'question-meta');
      mLeft.append(el('span', 'pill-tag', FORMAT_LABELS[fmt] || fmt));
      const dBadge = host.StemExamArena?.renderDifficultyBadge?.(q.difficulty_score);
      if (dBadge) mLeft.append(dBadge);
      if (q.contest_name) mLeft.append(el('span', 'pill-tag is-subtle', q.contest_name));
      if (q.stem_chapter_id) mLeft.append(el('span', 'pill-tag is-subtle', q.stem_chapter_id));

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

      const stem = el('div', 'fr-stem');
      stem.innerHTML = (q.title ? `<h3>${renderMath(q.title)}</h3>` : '') +
        (q.group_context ? `<p class="callout">${renderMath(q.group_context)}</p>` : '') +
        `<div class="fr-stem-text">${renderRichBody(q.content, q.table_markdown)}</div>` +
        (q.has_figure ? `<figure><img src="/bff/questions/${Number(q.id)}/figure" alt="รูปประกอบโจทย์" loading="lazy"></figure>` : '');

      card.append(meta, stem);

      if (Array.isArray(q.diagrams) && q.diagrams.length && host.StemDiagrams) {
        const dWrap = el('div', 'diagram-list');
        q.diagrams.forEach(d => host.StemDiagrams.append(dWrap, d));
        card.append(dWrap);
      }

      const answerBox = el('div', 'fr-answer-box');
      const feedbackBox = el('div', 'fr-feedback');
      feedbackBox.hidden = true;

      let readValue = async () => answers.get(q.id) ?? null;
      let selectMcqByIndex = null;
      const lockedInputs = [];

      if (fmt === 'circuit_sim' && host.StemCircuitSim) {
        const simMount = el('div', 'paper-circuit-mount');
        answerBox.append(simMount);
        const initSpec = (q.canvas_config && typeof q.canvas_config === 'object')
          ? q.canvas_config
          : { grid: { cols: 14, rows: 9 }, components: [], wires: [] };
        const simCtrl = host.StemCircuitSim.mount(simMount, initSpec, {
          blank: !initSpec.components?.length,
          autoRun: false,
          onChange: () => {
            if (simCtrl.hasWork()) answers.set(q.id, '__circuit__');
            syncBottomActions();
            renderPalette();
          }
        });
        readValue = async () => (simCtrl.hasWork() ? { input_source: 'canvas_draw', request_id: `fr-${Date.now()}-${q.id}`, ...simCtrl.exportSubmission() } : null);
      } else if (isDrawn) {
        const cTools = el('div', 'canvas-tools');
        const cBoard = document.createElement('canvas');
        cBoard.setAttribute('aria-label', `กระดานวิธีทำข้อ ${qIdx + 1}`);
        const cCtrl = host.StemCanvas
          ? host.StemCanvas.create(cBoard, q.has_figure ? `/bff/questions/${q.id}/figure` : '', () => {
            if (cCtrl.hasInk()) answers.set(q.id, '__canvas__');
            syncBottomActions();
            renderPalette();
          })
          : null;
        if (cCtrl) {
          cCtrl.settings.paper = q.canvas_preset || 'lined';
          cCtrl.refresh();
          for (const [tId, tLbl] of [['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้น'], ['arrow', 'ลูกศร'], ['circle', 'วงกลม'], ['text', 'ข้อความ'], ['eraser', 'ยางลบ']]) {
            const tb = el('button', 'btn-quiet', tLbl);
            tb.type = 'button';
            tb.dataset.tool = tId;
            tb.setAttribute('aria-pressed', String(tId === 'pen'));
            tb.addEventListener('click', () => {
              cCtrl.settings.tool = tId;
              cTools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b === tb)));
            });
            cTools.append(tb);
          }
          const undoB = el('button', 'btn-quiet', 'ย้อน');
          undoB.type = 'button';
          undoB.addEventListener('click', () => cCtrl.undo());
          const clearB = el('button', 'btn-quiet', 'ล้าง');
          clearB.type = 'button';
          clearB.addEventListener('click', () => cCtrl.clear());
          cTools.append(undoB, clearB);
        }
        answerBox.append(cTools, cBoard);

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
          answerBox.append(sgRow);
        }

        readValue = async () => {
          if (!cCtrl || !cCtrl.hasInk()) return null;
          return {
            input_source: 'canvas_draw',
            request_id: `fr-${Date.now()}-${q.id}`,
            png_data_url: await cCtrl.toDataURL(),
            structured_json: cCtrl.exportTelemetry()
          };
        };
      } else if (fmt === 'matching' && q.answer_spec?.left_items?.length) {
        const mGrid = el('div', 'matching-grid');
        const picks = [];
        for (const leftItem of q.answer_spec.left_items) {
          const row = el('div', 'matching-row');
          const lbl = el('span');
          lbl.innerHTML = renderMath(leftItem.text);
          const sel = document.createElement('select');
          sel.append(new Option('เลือกคู่...', ''));
          for (const opt of (q.answer_spec.right_items || [])) sel.append(new Option(opt, opt));
          sel.addEventListener('change', () => {
            answers.set(q.id, Object.fromEntries(picks.filter(([, s]) => s.value !== '').map(([k, s]) => [k, s.value])));
            syncBottomActions();
            renderPalette();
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
            syncBottomActions();
            renderPalette();
          });
          lockedInputs.push(btn);
          tfList.append(btn);
        }
        answerBox.append(tfList);
      } else if (fmt === 'mcq' || (Array.isArray(q.choices) && q.choices.length >= 2)) {
        const cList = el('div', 'fr-choice-list');
        const choiceButtons = [];
        (q.choices || []).forEach((choiceText, cIdx) => {
          const letter = LETTERS[cIdx] || String(cIdx + 1);
          const cleanBody = String(choiceText || '').replace(/^(?:[กขคงจ]|[A-Ea-e]|[1-5])[.)\]:]\s*/, '').trim();
          const btn = el('button', 'fr-choice');
          btn.type = 'button';
          btn.innerHTML = `<span class="fr-choice-key">${esc(letter)}</span><span class="fr-choice-label">${renderMath(cleanBody || choiceText)}</span>`;
          btn.addEventListener('click', () => {
            if (results.has(q.id) && runnerMode === 'practice') return;
            answers.set(q.id, letter);
            choiceButtons.forEach(b => b.classList.toggle('is-selected', b === btn));
            syncBottomActions();
            renderPalette();
          });
          lockedInputs.push(btn);
          choiceButtons.push(btn);
          cList.append(btn);
        });
        selectMcqByIndex = cIdx => {
          if (choiceButtons[cIdx]) choiceButtons[cIdx].click();
        };
        answerBox.append(cList);
      } else {
        const shortWrap = el('div', 'fr-short-wrap');
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'fr-short-input';
        inp.placeholder = q.answer_spec?.unit ? `พิมพ์คำตอบ (${q.answer_spec.unit}) เช่น 3/4 หรือ 0.75` : 'พิมพ์คำตอบ เช่น 3/4, \\frac{3}{4}, 42...';
        const preview = el('div', 'fr-math-preview hint', '');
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
          syncBottomActions();
          renderPalette();
        });
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter' && runnerMode === 'practice' && !results.has(q.id)) {
            e.preventDefault();
            handleCenterAction();
          }
        });
        lockedInputs.push(inp);
        shortWrap.append(inp, mathBar, preview);
        answerBox.append(shortWrap);
        readValue = async () => inp.value.trim();
      }

      card.append(answerBox, feedbackBox);
      const entry = { q, card, fmt, isDrawn, qTimerEl, feedbackBox, readValue, selectMcqByIndex, lockedInputs };
      widgets.set(q.id, entry);
      return entry;
    }

    function paintQuestionFeedback(q, res) {
      const w = widgets.get(q.id);
      if (!w) return;
      w.feedbackBox.hidden = false;

      let statusLabel = 'ตรวจแล้ว';
      let toneClass = '';
      if (res.status === 'correct' || res.is_correct === true) {
        statusLabel = 'ถูกต้อง!';
        toneClass = 'is-correct';
      } else if (res.status === 'partial') {
        statusLabel = 'ถูกบางส่วน (+0.5)';
        toneClass = 'is-partial';
      } else if (res.status === 'pending' || res.status === 'grading') {
        statusLabel = 'ส่งเข้าคิวให้ AI Key 3 ตรวจวิธีทำแล้ว';
        toneClass = 'is-partial';
      } else if (res.status === 'reveal_only') {
        statusLabel = 'เฉลยละเอียด';
      } else {
        statusLabel = 'ยังไม่ถูก · บันทึกลง Error Log แล้ว';
        toneClass = 'is-wrong';
      }

      const panel = el('div', `callout fr-feedback-card ${toneClass}`);
      const head = el('div', 'fr-feedback-head');
      head.append(el('strong', '', statusLabel));
      if (res.correct_answer) {
        const ansSpan = el('span', 'pill-tag', '');
        ansSpan.innerHTML = `เฉลย: ${renderMath(res.correct_answer)}`;
        head.append(ansSpan);
      }
      panel.append(head);

      if (res.explanation) {
        const expEl = el('div', 'fr-explanation');
        expEl.innerHTML = renderRichBody(res.explanation);
        panel.append(expEl);
      } else if (!res.correct_answer && res.status !== 'pending') {
        panel.append(el('p', 'hint', 'ข้อนี้ยังไม่มีคำอธิบายเฉลยละเอียดในคลัง'));
      }

      if (Array.isArray(res.solution_diagrams) && res.solution_diagrams.length && host.StemDiagrams) {
        const dWrap = el('div', 'diagram-list');
        res.solution_diagrams.forEach(d => host.StemDiagrams.append(dWrap, d, { highlightSolution: true, revealed: true }));
        panel.append(dWrap);
      }

      if (host.__stemCopilot) {
        const askBtn = el('button', 'chip-btn', 'ถาม STEM Copilot อธิบายข้อนี้');
        askBtn.type = 'button';
        askBtn.addEventListener('click', () => {
          dialog.close();
          host.__stemCopilot.setContext(
            q.stem_chapter_id ? { chapter_id: q.stem_chapter_id } : {},
            q.title || 'โจทย์คณิตศาสตร์'
          );
          host.__stemCopilot.open();
          const cinp = document.getElementById('copilot-input');
          if (cinp) cinp.value = `ช่วยอธิบายแนวคิดและจุดสำคัญของโจทย์ข้อนี้ทีละขั้น:\n${(q.content || '').slice(0, 600)}`;
        });
        panel.append(askBtn);
      }

      w.feedbackBox.replaceChildren(panel);
    }

    async function checkCurrentPractice() {
      const q = questions[idx];
      const w = buildQuestionCard(q, idx);
      centerBtn.disabled = true;
      try {
        const val = await w.readValue();
        const tSec = timings.get(q.id) || 0;
        if (w.isDrawn) {
          if (q.has_rubric && val && typeof val === 'object') {
            const subRes = await api(`/questions/${q.id}/interactive-submit`, requestOptions('POST', val));
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
            paintQuestionFeedback(q, results.get(q.id));
          } else {
            const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', { verdict: 'reveal_only', time_spent_sec: tSec }));
            results.set(q.id, { status: 'reveal_only', correct_answer: res.correct_answer, explanation: res.explanation, solution_diagrams: res.solution_diagrams });
            paintQuestionFeedback(q, results.get(q.id));
          }
        } else {
          if (val === null || val === '' || (typeof val === 'object' && !Object.keys(val).length)) {
            w.feedbackBox.hidden = false;
            w.feedbackBox.replaceChildren(el('p', 'field-error', 'กรุณาเลือกหรือกรอกคำตอบก่อนตรวจ'));
            return;
          }
          const res = await api(`/questions/${q.id}/check`, requestOptions('POST', { answer: val, time_spent_sec: tSec }));
          results.set(q.id, {
            status: res.is_correct ? 'correct' : 'wrong',
            is_correct: res.is_correct,
            correct_answer: res.correct_answer,
            explanation: res.explanation,
            solution_diagrams: res.solution_diagrams
          });
          paintQuestionFeedback(q, results.get(q.id));
          onDone?.();
        }
        renderPalette();
        syncBottomActions();
      } catch (err) {
        w.feedbackBox.hidden = false;
        w.feedbackBox.replaceChildren(el('p', 'field-error', message ? message(err) : err.message));
      } finally {
        centerBtn.disabled = false;
      }
    }

    async function submitSelfGrade(q, verdict) {
      const tSec = timings.get(q.id) || 0;
      const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', { verdict, time_spent_sec: tSec }));
      results.set(q.id, {
        status: verdict,
        is_correct: verdict === 'correct',
        correct_answer: res.correct_answer,
        explanation: res.explanation,
        solution_diagrams: res.solution_diagrams
      });
      paintQuestionFeedback(q, results.get(q.id));
      renderPalette();
      syncBottomActions();
      onDone?.();
    }

    async function submitFullExam() {
      if (finished) return;
      centerBtn.disabled = true;
      centerBtn.textContent = 'กำลังตรวจคำตอบทั้งหมด...';
      try {
        for (const q of questions) {
          if (results.has(q.id)) continue;
          const w = buildQuestionCard(q, questions.indexOf(q));
          const val = await w.readValue();
          const tSec = timings.get(q.id) || 0;
          if (!w.isDrawn && val !== null && val !== '' && (typeof val !== 'object' || Object.keys(val).length)) {
            const res = await api(`/questions/${q.id}/check`, requestOptions('POST', { answer: val, time_spent_sec: tSec }));
            results.set(q.id, {
              status: res.is_correct ? 'correct' : 'wrong',
              is_correct: res.is_correct,
              correct_answer: res.correct_answer,
              explanation: res.explanation,
              solution_diagrams: res.solution_diagrams
            });
          } else if (w.isDrawn && q.has_rubric && val && typeof val === 'object') {
            const subRes = await api(`/questions/${q.id}/interactive-submit`, requestOptions('POST', val));
            results.set(q.id, { status: subRes.submission?.status || 'pending', submission_id: subRes.submission?.id });
          } else {
            const res = await api(`/questions/${q.id}/self-grade`, requestOptions('POST', { verdict: 'reveal_only', time_spent_sec: tSec }));
            results.set(q.id, { status: 'unanswered', correct_answer: res.correct_answer, explanation: res.explanation, solution_diagrams: res.solution_diagrams });
          }
        }
        finished = true;
        clearInterval(timerId);
        onDone?.();
        renderSummary();
      } catch (err) {
        centerBtn.disabled = false;
        centerBtn.textContent = 'ส่งกระดาษคำตอบทั้งหมด';
        const w = widgets.get(questions[idx].id);
        if (w) {
          w.feedbackBox.hidden = false;
          w.feedbackBox.replaceChildren(el('p', 'field-error', message ? message(err) : err.message));
        }
      }
    }

    function renderSummary() {
      scratchPane.hidden = true;
      paletteDrawer.hidden = true;
      foot.hidden = true;

      let correctCount = 0;
      let partialCount = 0;
      const wrongQs = [];
      let totalTime = 0;

      for (const q of questions) {
        totalTime += (timings.get(q.id) || 0);
        const r = results.get(q.id);
        if (r?.status === 'correct' || r?.is_correct) correctCount += 1;
        else if (r?.status === 'partial') partialCount += 1;
        else wrongQs.push(q);
      }

      const pct = questions.length ? Math.round(((correctCount + partialCount * 0.5) / questions.length) * 100) : 0;
      const summary = el('section', 'fr-summary');

      const hero = el('div', 'callout');
      hero.innerHTML = `
        <span class="pill-tag">สรุปผลชุดข้อสอบ</span>
        <h2>${esc(set.title || 'ชุดฝึกทำ')}</h2>
        <div class="kpi-grid">
          <article class="hub-kpi"><h3>คะแนนรวม</h3><strong class="tabular-num">${correctCount + partialCount * 0.5} / ${questions.length} (${pct}%)</strong></article>
          <article class="hub-kpi"><h3>ข้อที่ต้องทบทวน</h3><strong class="tabular-num">${wrongQs.length} ข้อ</strong></article>
          <article class="hub-kpi"><h3>เวลารวม</h3><strong class="tabular-num">${fmtSec(totalTime)}</strong></article>
        </div>
      `;

      const ctaRow = el('div', 'tools');
      if (wrongQs.length) {
        const retryWrong = el('button', 'primary', `ทบทวนเฉพาะข้อที่พลาด (${wrongQs.length} ข้อ)`);
        retryWrong.type = 'button';
        retryWrong.addEventListener('click', () => {
          dialog.close();
          launchSet({
            set: { ...set, title: `ซ่อมจุดพลาด · ${set.title || ''}`, runner_mode: 'practice' },
            questions: wrongQs,
            api, requestOptions, message, onDone, onNextSet
          });
        });
        ctaRow.append(retryWrong);
      }
      if (onNextSet) {
        const nextSetBtn = el('button', '', `ทำชุดถัดไป (${questions.length} ข้อใหม่)`);
        nextSetBtn.type = 'button';
        nextSetBtn.addEventListener('click', () => {
          dialog.close();
          onNextSet(questions.map(q => q.id));
        });
        ctaRow.append(nextSetBtn);
      }
      const closeBtn = el('button', 'btn-quiet', 'กลับหน้าคลังข้อสอบ');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', () => dialog.close());
      ctaRow.append(closeBtn);
      hero.append(ctaRow);

      const list = el('ol', 'question-list');
      questions.forEach((q, qIdx) => {
        const r = results.get(q.id) || {};
        const li = el('li', '');
        const meta = el('div', 'question-meta');
        const stLabel = (r.status === 'correct' || r.is_correct) ? 'ถูกต้อง' : (r.status === 'partial' ? 'ถูกบางส่วน' : 'ทบทวน');
        meta.append(el('span', 'pill-tag tabular-num', `ข้อที่ ${qIdx + 1}`), el('span', 'pill-tag is-subtle', stLabel));
        if (r.correct_answer) {
          const ansPill = el('span', 'pill-tag', '');
          ansPill.innerHTML = `เฉลย: ${renderMath(r.correct_answer)}`;
          meta.append(ansPill);
        }
        const bDiv = el('div');
        bDiv.innerHTML = `<div>${renderRichBody(q.content, q.table_markdown)}</div>`;
        li.append(meta, bDiv);
        if (r.explanation) {
          const det = document.createElement('details');
          det.innerHTML = `<summary>ดูวิธีทำและเฉลย</summary><div class="callout">${renderRichBody(r.explanation)}</div>`;
          li.append(det);
        }
        list.append(li);
      });

      summary.append(hero, list);
      cardHost.replaceChildren(summary);
    }

    function renderPalette() {
      paletteDrawer.replaceChildren(...questions.map((q, qIdx) => {
        const r = results.get(q.id);
        const btn = el('button', 'chip-btn tabular-num fr-pal-btn', String(qIdx + 1));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(qIdx === idx));
        if (r?.is_correct || r?.status === 'correct') btn.classList.add('is-pal-correct');
        else if (r?.status === 'wrong') btn.classList.add('is-pal-wrong');
        else if (answers.has(q.id)) btn.classList.add('is-pal-answered');
        if (flagged.has(q.id)) btn.classList.add('is-pal-flagged');
        btn.addEventListener('click', () => {
          idx = qIdx;
          renderActive();
        });
        return btn;
      }));
    }

    function syncBottomActions() {
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx >= questions.length - 1;
      if (runnerMode === 'exam') {
        centerBtn.textContent = `ส่งกระดาษคำตอบทั้งหมด (${answers.size}/${questions.length})`;
      } else {
        const cur = questions[idx];
        const done = results.has(cur.id);
        if (!done) {
          const w = widgets.get(cur.id);
          centerBtn.textContent = w?.isDrawn && !cur.has_rubric ? 'เปิดเฉลยละเอียด' : 'ตรวจคำตอบข้อนี้ + เก็บสถิติ';
        } else {
          centerBtn.textContent = idx < questions.length - 1 ? 'ข้อถัดไป →' : 'สรุปผลชุดข้อสอบ';
        }
      }
    }

    async function handleCenterAction() {
      if (runnerMode === 'exam') {
        await submitFullExam();
        return;
      }
      const cur = questions[idx];
      if (!results.has(cur.id)) {
        await checkCurrentPractice();
      } else if (idx < questions.length - 1) {
        idx += 1;
        renderActive();
      } else {
        renderSummary();
      }
    }

    function renderActive() {
      if (finished) return;
      const q = questions[idx];
      counterPill.textContent = `ข้อ ${idx + 1} / ${questions.length}`;
      const w = buildQuestionCard(q, idx);
      cardHost.replaceChildren(w.card);
      if (results.has(q.id)) paintQuestionFeedback(q, results.get(q.id));
      if (scratchOpen) {
        const s = ensureScratch(q);
        scratchStage.replaceChildren(s.wrap);
        s.ctrl?.refresh();
      }
      renderPalette();
      syncBottomActions();
      stageScroll.scrollTop = 0;
    }

    pauseBtn.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.textContent = paused ? 'เดินเวลาต่อ' : 'พักเวลา';
    });

    scratchBtn.addEventListener('click', () => {
      scratchOpen = !scratchOpen;
      scratchBtn.setAttribute('aria-pressed', String(scratchOpen));
      scratchPane.hidden = !scratchOpen;
      bodyWrap.classList.toggle('has-scratch', scratchOpen);
      if (scratchOpen && !finished) {
        const s = ensureScratch(questions[idx]);
        scratchStage.replaceChildren(s.wrap);
        s.ctrl?.refresh();
      }
    });

    navToggleBtn.addEventListener('click', () => {
      paletteOpen = !paletteOpen;
      navToggleBtn.setAttribute('aria-pressed', String(paletteOpen));
      paletteDrawer.hidden = !paletteOpen;
    });

    exitBtn.addEventListener('click', () => {
      if (!finished && (answers.size > 0 || results.size > 0)) {
        if (!window.confirm('ต้องการออกจากหน้าทำข้อสอบชุดนี้หรือไม่?')) return;
      }
      dialog.close();
    });

    prevBtn.addEventListener('click', () => {
      if (idx > 0) { idx -= 1; renderActive(); }
    });
    nextBtn.addEventListener('click', () => {
      if (idx < questions.length - 1) { idx += 1; renderActive(); }
    });
    centerBtn.addEventListener('click', () => {
      handleCenterAction().catch(() => {});
    });

    function onKeyDown(e) {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag)) return;
      if (e.key === 'ArrowLeft' && idx > 0) {
        e.preventDefault();
        idx -= 1;
        renderActive();
      } else if (e.key === 'ArrowRight' && idx < questions.length - 1) {
        e.preventDefault();
        idx += 1;
        renderActive();
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const w = widgets.get(questions[idx]?.id);
        w?.selectMcqByIndex?.(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        scratchBtn.click();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        navToggleBtn.click();
      }
    }
    window.addEventListener('keydown', onKeyDown);

    timerId = setInterval(() => {
      if (paused || finished) return;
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
        if (totalSec === 0) submitFullExam();
      } else {
        totalSec += 1;
        timerPill.textContent = fmtSec(totalSec);
      }
    }, 1000);

    renderActive();
  }

  async function renderSetsHub(container, { target = {}, api, requestOptions, message, taxonomy, onRefresh }) {
    const shell = el('div', 'sets-hub-shell');
    container.replaceChildren(shell);

    const rec = await api('/sets/recommended');
    const cfg = {
      chapter_id: target.chapter_id || '',
      subject_id: target.subject_id || '',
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
      </div>
      <h2>จัดชุดฝึกทำทีละข้อแบบ 3PApply</h2>
      <p class="hint">เลือกบท สนามสอบ หรือระดับความยาก 1.0–10.0 แล้วเริ่มทำทีละข้อพร้อมกระดาษทด เฉลย LaTeX และบันทึกสถิติ Error Log อัตโนมัติ</p>
    `;

    const allChapters = [];
    for (const s of (taxonomy?.subjects || [])) {
      for (const c of (s.chapters || [])) {
        allChapters.push([c.id, `${s.name_th} · ${c.name_th}`]);
      }
    }

    const row1 = el('div', 'upload-controls');
    const chSel = document.createElement('select');
    chSel.append(new Option('ทุกบทเรียน', ''), ...allChapters.map(([id, lbl]) => new Option(lbl, id)));
    chSel.value = cfg.chapter_id;

    const contestSel = document.createElement('select');
    contestSel.append(
      new Option('ทุกสนามสอบ / แหล่งข้อมูล', ''),
      ...(rec.contest_packs || []).map(c => new Option(`${c.contest_name} (${Number(c.total).toLocaleString('th-TH')} ข้อ)`, c.contest_name))
    );

    const modeSel = document.createElement('select');
    modeSel.append(
      new Option('ทุกรูปแบบโจทย์', ''),
      new Option('ปรนัย (MCQ)', 'mcq'),
      new Option('ตอบสั้น (Short / LaTeX)', 'short'),
      new Option('พิสูจน์ / กระดานวาด (Freehand)', 'freehand')
    );

    const wrapField = (lbl, ctrl) => {
      const f = el('label', '', lbl);
      f.append(ctrl);
      return f;
    };
    row1.append(wrapField('บทเรียน', chSel), wrapField('สนามสอบ', contestSel), wrapField('รูปแบบ', modeSel));

    // Difficulty tier pills
    const diffRow = el('div', 'diff-tier-bar');
    for (const [dMin, dMax, lbl] of [
      ['', '', 'ทุกระดับความยาก'],
      ['1.0', '3.5', '1.0–3.5 พื้นฐาน'],
      ['3.6', '5.5', '3.6–5.5 มาตรฐาน'],
      ['5.6', '7.5', '5.6–7.5 แข่งขัน'],
      ['7.6', '9.0', '7.6–9.0 สอวน. / AIME'],
      ['9.1', '10.0', '9.1–10.0 TMO / IMO']
    ]) {
      const b = el('button', 'chip-btn', lbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(cfg.diff_min === dMin && cfg.diff_max === dMax));
      b.addEventListener('click', () => {
        cfg.diff_min = dMin;
        cfg.diff_max = dMax;
        diffRow.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
      });
      diffRow.append(b);
    }

    // Count + Runner mode + Start CTA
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
    rModeSel.append(
      new Option('โหมดฝึกทีละข้อ + เฉลยทันที', 'practice'),
      new Option('โหมดสอบจับเวลาจริง', 'exam')
    );
    rModeSel.addEventListener('change', () => { cfg.runner_mode = rModeSel.value; });

    const unsolCheck = document.createElement('input');
    unsolCheck.type = 'checkbox';
    unsolCheck.checked = cfg.unsolved_only;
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
        const res = await api('/sets/generate', requestOptions('POST', payload));
        if (!res.questions?.length) {
          statusMsg.textContent = 'ไม่พบข้อสอบที่ตรงเงื่อนไขนี้ ลองขยายช่วงความยากหรือเอา "ยังไม่เคยตอบถูก" ออก';
          return;
        }
        statusMsg.textContent = '';
        launchSet({
          set: res.set,
          questions: res.questions,
          api,
          requestOptions,
          message,
          onDone: onRefresh,
          onNextSet: prevIds => launchFromPayload({ ...payload, exclude_ids: prevIds })
        });
      } catch (err) {
        statusMsg.textContent = message ? message(err) : err.message;
      }
    }

    const buildPayload = (savePaper = false) => ({
      chapter_id: chSel.value || '',
      subject_id: chSel.value ? '' : (cfg.subject_id || ''),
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

    optRow.append(countRow, rModeSel, unsolLabel, startBtn, saveStartBtn);
    launcher.append(row1, diffRow, optRow, statusMsg);
    shell.append(launcher);

    // Recommended Error Drill Pack
    if (rec.error_drill_count > 0) {
      const errBanner = el('section', 'callout is-warning');
      errBanner.append(
        el('strong', '', `ซ่อมข้อผิดพลาดค้างทบทวน (${rec.error_drill_count} ข้อ)`),
        el('p', 'hint', 'ดึงเฉพาะข้อที่คุณเคยตอบผิดจาก Error Log มาทำซ้ำทีละข้อ')
      );
      const goErr = el('button', 'primary', `เริ่มทบทวนข้อผิด (${Math.min(10, rec.error_drill_count)} ข้อ)`);
      goErr.type = 'button';
      goErr.addEventListener('click', () => launchFromPayload({
        title: 'ชุดซ่อมข้อผิดพลาด (Error Drill)',
        error_drill: true,
        count: Math.min(15, rec.error_drill_count),
        runner_mode: 'practice'
      }));
      errBanner.append(goErr);
      shell.append(errBanner);
    }

    // Contest Packs
    if (rec.contest_packs?.length) {
      const cSection = el('section', '');
      cSection.append(el('h3', '', 'ชุดข้อสอบแนะนำตามสนามแข่งขันและแหล่งข้อสอบ'));
      const grid = el('div', 'rec-set-grid');
      for (const cp of rec.contest_packs) {
        const card = el('article', 'rec-set-card');
        const diffRange = (cp.min_diff && cp.max_diff) ? `Diff ${Number(cp.min_diff).toFixed(1)}–${Number(cp.max_diff).toFixed(1)}` : '';
        const pct = cp.total ? Math.round((cp.solved / cp.total) * 100) : 0;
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

    // Chapter Packs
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

  host.StemFocusRunner = { launchSet, renderSetsHub };
})(window);
