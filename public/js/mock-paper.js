(function (host) {
  const icon = (name, size = 14) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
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

  const renderMath = markdown => StemMath.render(markdown || '', part => part
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>'));

  function mk(tag, text = '', cls = '') {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function openDialog(title, isFullscreen = false) {
    const dialog = document.createElement('dialog');
    dialog.className = 'hub-dialog' + (isFullscreen ? ' is-fullscreen' : '');
    dialog.setAttribute('aria-label', title);
    const head = mk('div', '', 'dialog-title');
    const h2 = mk('h2', title);
    const close = mk('button', 'ปิด', 'btn-quiet');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    head.append(h2, close);
    const body = mk('div', '', 'mock-dialog-body');
    dialog.append(head, body);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
    return { dialog, body, head };
  }

  // =========================================================================
  // 1. Mock Papers List
  // =========================================================================
  async function renderList(container, ctx) {
    const { target, api, requestOptions, message, onRefresh } = ctx;
    const head = mk('div', '', 'tools');
    head.append(mk('h2', 'ชุดข้อสอบ Mock Paper หลายรูปแบบ'));
    const buildBtn = mk('button', '+ สร้างชุดข้อสอบ Mock ใหม่', 'primary');
    buildBtn.type = 'button';
    buildBtn.addEventListener('click', () => openBuilder(ctx));
    head.append(buildBtn);

    const status = mk('p', 'กำลังโหลดรายการ Mock Paper...', 'hint');
    const listWrap = mk('div', '', 'paper-grid');
    container.replaceChildren(head, status, listWrap);

    try {
      const qs = new URLSearchParams(
        Object.entries({ subject_id: target?.subject_id, chapter_id: target?.chapter_id }).filter(([, v]) => v)
      ).toString();
      const data = await api('/papers' + (qs ? '?' + qs : ''));
      status.textContent = data.items.length ? '' : 'ยังไม่มีชุดข้อสอบในหมวดนี้ กด "+ สร้างชุดข้อสอบ Mock ใหม่" หรือสั่ง STEM Copilot (Key 3) สร้างให้อัตโนมัติได้เลย';
      listWrap.replaceChildren(...data.items.map(paper => {
        const card = mk('article', '', 'chapter-card');
        const metaRow = mk('div', '', 'question-meta');
        metaRow.append(
          mk('span', paper.paper_layout === 'focus_one' ? 'โหมดทีละข้อ' : 'กระดาษทั้งฉบับ', 'pill-tag'),
          mk('span', `${paper.question_count} ข้อ · ${paper.duration_min} นาที`, 'pill-tag is-subtle tabular-num')
        );
        if (paper.latest_status) {
          const scoreText = paper.latest_max ? ` (${Number(paper.latest_score || 0).toFixed(1)}/${paper.latest_max})` : '';
          metaRow.append(mk('span', `${paper.latest_status}${scoreText}`, 'pill-tag is-subtle tabular-num'));
        }
        const titleEl = mk('h3', paper.title);
        const actions = mk('div', '', 'tools');
        const openBtn = mk('button', paper.latest_status && paper.latest_status !== 'in_progress' ? 'ทำใหม่ / ดูผลสอบ' : 'เปิดทำข้อสอบ', 'primary');
        openBtn.type = 'button';
        openBtn.addEventListener('click', () => openRunner(paper.id, { ...ctx, onPaperDone: onRefresh }));
        actions.append(openBtn);
        card.append(metaRow, titleEl);
        if (paper.description) card.append(mk('p', paper.description, 'hint'));
        card.append(actions);
        return card;
      }));
    } catch (err) {
      status.textContent = message(err);
    }
  }

  // =========================================================================
  // 2. Mock Paper Builder Modal
  // =========================================================================
  async function openBuilder(ctx) {
    const { target, api, requestOptions, message, taxonomy, onRefresh } = ctx;
    const { dialog, body } = openDialog('สร้างชุดข้อสอบ Mock หลายรูปแบบ');

    const titleIn = document.createElement('input');
    titleIn.required = true;
    titleIn.placeholder = 'เช่น ฟิสิกส์ไฟฟ้า & แคลคูลัส Mock #1';

    const layoutSel = document.createElement('select');
    layoutSel.append(
      new Option('กระดาษข้อสอบทั้งฉบับ (Paper Sheet)', 'paper_sheet'),
      new Option('โฟกัสทีละข้อ (Focus One)', 'focus_one')
    );

    const durIn = document.createElement('input');
    durIn.type = 'number'; durIn.min = '5'; durIn.max = '300'; durIn.value = '45';

    const row = mk('div', '', 'upload-controls');
    const l1 = mk('label', 'ชื่อชุดข้อสอบ'); l1.append(titleIn);
    const l2 = mk('label', 'รูปแบบการสอบ'); l2.append(layoutSel);
    const l3 = mk('label', 'เวลา (นาที)'); l3.append(durIn);
    row.append(l1, l2, l3);

    const filterRow = mk('div', '', 'tools');
    const fmtSel = document.createElement('select');
    fmtSel.append(new Option('ทุกรูปแบบโจทย์', ''), ...Object.entries(FORMAT_LABELS).map(([k, v]) => new Option(v, k)));
    const quickPickBtn = mk('button', 'สุ่มเลือกสูงสุด 5 ข้อ', 'chip-btn');
    quickPickBtn.type = 'button';
    const selCounter = mk('span', 'เลือกแล้ว 0 ข้อ', 'pill-tag tabular-num');
    filterRow.append(fmtSel, quickPickBtn, selCounter);

    const listBox = mk('div', '', 'builder-question-list');
    const status = mk('p', 'กำลังโหลดคลังโจทย์...', 'hint');
    const saveBtn = mk('button', 'สร้างและเริ่มทำข้อสอบ', 'primary');
    saveBtn.type = 'button';
    saveBtn.disabled = true;

    body.append(row, filterRow, status, listBox, saveBtn);

    const selectedIds = new Set();
    let loadedItems = [];

    function syncCounter() {
      selCounter.textContent = `เลือกแล้ว ${selectedIds.size} ข้อ`;
      saveBtn.disabled = selectedIds.size === 0;
    }

    async function fetchBank() {
      status.textContent = 'กำลังโหลดโจทย์...';
      const qs = new URLSearchParams(Object.entries({
        subject_id: target?.subject_id,
        chapter_id: target?.chapter_id,
        mode: fmtSel.value,
        limit: '50'
      }).filter(([, v]) => v)).toString();
      const res = await api('/questions?' + qs);
      loadedItems = res.items || [];
      status.textContent = loadedItems.length ? '' : 'ไม่พบโจทย์ที่ตรงเงื่อนไข ลองเปลี่ยนตัวกรองหรือสร้างโจทย์เพิ่ม';
      listBox.replaceChildren(...loadedItems.map(q => {
        const lbl = mk('label', '', 'activity-row builder-q-row');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = selectedIds.has(q.id);
        cb.addEventListener('change', () => {
          if (cb.checked) selectedIds.add(q.id);
          else selectedIds.delete(q.id);
          syncCounter();
        });
        const badge = mk('span', FORMAT_LABELS[q.stem_format || q.response_mode] || q.response_mode, 'pill-tag is-subtle');
        const qTitle = mk('span'); qTitle.innerHTML = renderMath(q.title || q.content.slice(0, 80));
        lbl.append(cb, badge, qTitle);
        return lbl;
      }));
    }

    quickPickBtn.addEventListener('click', () => {
      selectedIds.clear();
      loadedItems.slice(0, 5).forEach(q => selectedIds.add(q.id));
      listBox.querySelectorAll('input[type="checkbox"]').forEach((cb, idx) => {
        cb.checked = idx < 5;
      });
      syncCounter();
    });
    fmtSel.addEventListener('change', () => fetchBank().catch(e => { status.textContent = message(e); }));

    saveBtn.addEventListener('click', async () => {
      const title = titleIn.value.trim() || `Mock Set · ${new Date().toLocaleDateString('th-TH')}`;
      saveBtn.disabled = true;
      try {
        const created = await api('/papers', requestOptions('POST', {
          title,
          subject_id: target?.subject_id || undefined,
          chapter_id: target?.chapter_id || undefined,
          paper_layout: layoutSel.value,
          duration_min: Math.max(5, Math.min(300, Number(durIn.value) || 45)),
          question_ids: [...selectedIds],
          source: 'manual'
        }));
        dialog.close();
        onRefresh?.();
        openRunner(created.paper.id, ctx);
      } catch (err) {
        status.textContent = message(err);
        saveBtn.disabled = false;
      }
    });

    fetchBank().catch(err => { status.textContent = message(err); });
  }

  // =========================================================================
  // 3. Dual-Mode Mock Paper Runner
  // =========================================================================
  async function openRunner(paperId, ctx) {
    const { api, requestOptions, message, onPaperDone } = ctx;
    const { dialog, body } = openDialog('กำลังเตรียมชุดข้อสอบ...', true);

    const mountControllers = [];
    let timerHandle = null;
    let pollHandle = null;

    dialog.addEventListener('close', () => {
      clearInterval(timerHandle);
      clearTimeout(pollHandle);
      mountControllers.forEach(c => c?.destroy?.());
    }, { once: true });

    try {
      const loaded = await api('/papers/' + encodeURIComponent(paperId));
      const { paper, questions } = loaded;
      dialog.querySelector('h2').textContent = paper.title;

      let session = loaded.latest_session;
      if (!session || session.status !== 'in_progress') {
        const startRes = await api('/papers/' + encodeURIComponent(paperId) + '/sessions', requestOptions('POST', {}));
        session = startRes.session;
      }

      let layout = paper.paper_layout === 'focus_one' ? 'focus_one' : 'paper_sheet';
      let focusIdx = 0;
      let remainingSec = (paper.duration_min || 60) * 60;
      let timerPaused = false;
      let submitted = session.status !== 'in_progress';

      // HUD Bar
      const hud = mk('div', '', 'paper-hud');
      const timerEl = mk('span', formatTimer(remainingSec), 'pill-tag tabular-num paper-timer');
      const timerPauseBtn = mk('button', 'พักเวลา', 'btn-quiet');
      const answeredEl = mk('span', `0 / ${questions.length} ข้อ`, 'pill-tag is-subtle tabular-num');

      const layoutBtn = mk('button', layout === 'focus_one' ? 'สลับเป็นกระดาษทั้งฉบับ' : 'สลับเป็นโหมดทีละข้อ', 'btn-quiet');
      const submitBtn = mk('button', 'ส่งกระดาษคำตอบและตรวจ', 'primary');
      const resetPaperBtn = mk('button', 'เริ่มทำรอบใหม่', 'btn-quiet');
      resetPaperBtn.hidden = !submitted;

      hud.append(timerEl, timerPauseBtn, answeredEl, layoutBtn, submitBtn, resetPaperBtn);

      const rail = mk('div', '', 'paper-focus-rail');
      const banner = mk('div', '', 'paper-score-banner');
      banner.hidden = true;
      const status = mk('p', '', 'hint');
      status.setAttribute('role', 'status');
      const qStage = mk('div', '', 'paper-questions-stage');

      const focusNav = mk('div', '', 'paper-focus-nav');
      const prevBtn = mk('button', '← ข้อก่อนหน้า', 'btn-quiet');
      const nextBtn = mk('button', 'ข้อถัดไป →', 'btn-quiet');
      focusNav.append(prevBtn, nextBtn);

      body.replaceChildren(hud, banner, status, rail, qStage, focusNav);

      // Timer
      const tickTimer = () => {
        if (timerPaused || submitted) return;
        remainingSec = Math.max(0, remainingSec - 1);
        timerEl.textContent = formatTimer(remainingSec);
        if (remainingSec <= 300) timerEl.classList.add('is-warning');
        if (remainingSec === 0) {
          submitted = true;
          clearInterval(timerHandle);
          submitPaper().catch(() => {});
        }
      };
      timerHandle = setInterval(tickTimer, 1000);
      timerPauseBtn.addEventListener('click', () => {
        timerPaused = !timerPaused;
        timerPauseBtn.textContent = timerPaused ? 'เดินเวลาต่อ' : 'พักเวลา';
      });

      // Build persistent interactive cards for all questions
      const entries = [];
      const syncAnswered = () => {
        const doneCount = entries.filter(e => e.hasValue()).length;
        answeredEl.textContent = `${doneCount} / ${questions.length} ข้อ`;
      };

      questions.forEach((q, idx) => {
        const card = mk('article', '', 'paper-question-card');
        const fmt = window.StemFocusRunner?.questionFormat?.(q) || q.stem_format || q.response_mode || 'mcq';
        const isDrawn = DRAWN_FORMATS.has(fmt);

        const qHead = mk('div', '', 'question-meta');
        qHead.append(
          mk('span', `ข้อที่ ${idx + 1}`, 'pill-tag tabular-num'),
          mk('span', FORMAT_LABELS[fmt] || fmt, 'pill-tag is-subtle')
        );
        if (q.canvas_preset && isDrawn) qHead.append(mk('span', q.canvas_preset, 'pill-tag is-subtle'));

        const stem = mk('div', '', 'paper-question-stem');
        stem.innerHTML = '<h3>' + renderMath(q.title || '') + '</h3>' +
          (q.group_context ? '<p class="callout">' + renderMath(q.group_context) + '</p>' : '') +
          '<div>' + renderMath(q.content || '') + '</div>' +
          (q.table_markdown && !String(q.content).includes(q.table_markdown) ? '<div>' + renderMath(q.table_markdown) + '</div>' : '') +
          (q.has_figure ? '<figure><img src="/bff/questions/' + Number(q.id) + '/figure" alt="รูปประกอบโจทย์" loading="lazy"></figure>' : '') +
          (q.choices?.length ? '<ol type="A">' + q.choices.map(c => '<li>' + renderMath(c) + '</li>').join('') + '</ol>' : '');

        card.append(qHead, stem);

        if (Array.isArray(q.diagrams) && q.diagrams.length) {
          const dWrap = mk('div', '', 'diagram-list');
          q.diagrams.forEach(d => host.StemDiagrams?.append(dWrap, d));
          card.append(dWrap);
        }

        const answerWrap = mk('div', '', 'paper-answer-area');
        const resultWrap = mk('div', '', 'paper-result-area');
        resultWrap.hidden = true;

        let hasValue = () => false;
        let readAnswer = async () => null;

        if (fmt === 'circuit_sim') {
          const simMount = mk('div', '', 'paper-circuit-mount');
          answerWrap.append(simMount);
          const initSpec = (q.canvas_config && typeof q.canvas_config === 'object')
            ? q.canvas_config
            : { grid: { cols: 14, rows: 9 }, components: [], wires: [] };
          const simCtrl = host.StemCircuitSim.mount(simMount, initSpec, {
            blank: !initSpec.components?.length,
            autoRun: false,
            onChange: syncAnswered
          });
          mountControllers.push(simCtrl);
          hasValue = () => simCtrl.hasWork();
          readAnswer = async () => {
            if (!simCtrl.hasWork()) return null;
            const sub = simCtrl.exportSubmission();
            return {
              input_source: 'canvas_draw',
              request_id: `${session.id}-${q.id}`,
              ...sub
            };
          };
        } else if (isDrawn) {
          const tools = mk('div', '', 'canvas-tools');
          const board = document.createElement('canvas');
          board.setAttribute('aria-label', `กระดานวาดข้อ ${idx + 1}`);
          const paperPreset = q.canvas_preset || (
            fmt === 'geometry_board' ? 'geometry_board'
              : fmt === 'coordinate_plot' ? 'coordinate_plane'
              : fmt === 'fbd_physics' ? 'fbd_physics'
              : fmt === 'chem_sketch' ? 'chem_sketch'
              : fmt === 'pathway_annotate' ? 'pathway_canvas'
              : 'blank'
          );
          const canvasCtrl = host.StemCanvas.create(board, q.has_figure ? `/bff/questions/${q.id}/figure` : '', syncAnswered);
          canvasCtrl.settings.paper = paperPreset;
          canvasCtrl.refresh();

          for (const [tId, tLbl] of [['pen', 'ปากกา'], ['highlighter', 'ไฮไลท์'], ['line', 'เส้นตรง'], ['arrow', 'ลูกศร'], ['rect', 'สี่เหลี่ยม'], ['circle', 'วงกลม'], ['text', 'ข้อความ'], ['eraser', 'ยางลบ']]) {
            const tb = mk('button', tLbl, 'btn-quiet');
            tb.type = 'button';
            tb.dataset.tool = tId;
            tb.setAttribute('aria-pressed', String(tId === 'pen'));
            tb.addEventListener('click', () => {
              canvasCtrl.settings.tool = tId;
              tools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b === tb)));
            });
            tools.append(tb);
          }
          const presetSel = document.createElement('select');
          presetSel.className = 'compact-select';
          for (const pid of (host.StemCanvas.CANVAS_PRESETS || ['blank', 'grid', 'dot'])) {
            presetSel.append(new Option(pid, pid));
          }
          presetSel.value = paperPreset;
          presetSel.addEventListener('change', () => { canvasCtrl.settings.paper = presetSel.value; canvasCtrl.refresh(); });

          const undoBtn = mk('button', 'ย้อน', 'btn-quiet'); undoBtn.type = 'button'; undoBtn.addEventListener('click', () => canvasCtrl.undo());
          const clearBtn = mk('button', 'ล้าง', 'btn-quiet'); clearBtn.type = 'button'; clearBtn.addEventListener('click', () => canvasCtrl.clear());
          tools.append(presetSel, undoBtn, clearBtn);

          answerWrap.append(tools, board);
          hasValue = () => canvasCtrl.hasInk();
          readAnswer = async () => {
            if (!canvasCtrl.hasInk()) return null;
            return {
              input_source: 'canvas_draw',
              request_id: `${session.id}-${q.id}`,
              png_data_url: await canvasCtrl.toDataURL(),
              structured_json: canvasCtrl.exportTelemetry()
            };
          };
        } else if (fmt === 'matching' && q.answer_spec?.left_items?.length) {
          const mGrid = mk('div', '', 'matching-grid');
          const picks = [];
          for (const leftItem of q.answer_spec.left_items) {
            const mRow = mk('div', '', 'matching-row');
            const lSpan = mk('span'); lSpan.innerHTML = renderMath(leftItem.text);
            const sel = document.createElement('select');
            sel.append(new Option('เลือกคู่...', ''));
            for (const opt of (q.answer_spec.right_items || [])) sel.append(new Option(opt, opt));
            sel.addEventListener('change', syncAnswered);
            mRow.append(lSpan, sel);
            mGrid.append(mRow);
            picks.push([leftItem.text, sel]);
          }
          answerWrap.append(mGrid);
          hasValue = () => picks.every(([, s]) => s.value !== '');
          readAnswer = async () => Object.fromEntries(picks.filter(([, s]) => s.value !== '').map(([k, s]) => [k, s.value]));
        } else if (fmt === 'true_false') {
          let chosen = '';
          const tfRow = mk('div', '', 'tools');
          for (const [val, lbl] of [['true', 'จริง (True)'], ['false', 'เท็จ (False)']]) {
            const b = mk('button', lbl, 'chip-btn');
            b.type = 'button';
            b.addEventListener('click', () => {
              chosen = val;
              tfRow.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
              syncAnswered();
            });
            tfRow.append(b);
          }
          answerWrap.append(tfRow);
          hasValue = () => chosen !== '';
          readAnswer = async () => chosen;
        } else if (fmt === 'mcq') {
          let chosen = '';
          const choiceRow = mk('div', '', 'chip-row');
          (q.choices || []).forEach((_, cIdx) => {
            const letter = LETTERS[cIdx] || String(cIdx + 1);
            const b = mk('button', letter, 'chip-btn');
            b.type = 'button';
            b.addEventListener('click', () => {
              chosen = letter;
              choiceRow.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
              syncAnswered();
            });
            choiceRow.append(b);
          });
          answerWrap.append(choiceRow);
          hasValue = () => chosen !== '';
          readAnswer = async () => chosen;
        } else {
          const inp = document.createElement('input');
          inp.setAttribute('aria-label', 'คำตอบสั้น ข้อ ' + (idx + 1));
          inp.placeholder = q.answer_spec?.unit ? `พิมพ์คำตอบ (${q.answer_spec.unit})` : 'พิมพ์คำตอบของคุณ';
          inp.addEventListener('input', syncAnswered);
          answerWrap.append(inp);
          hasValue = () => inp.value.trim() !== '';
          readAnswer = async () => inp.value.trim();
        }

        card.append(answerWrap, resultWrap);
        qStage.append(card);
        entries.push({ q, idx, card, hasValue, readAnswer, resultWrap });
      });

      function syncLayout() {
        const isFocus = layout === 'focus_one';
        qStage.classList.toggle('is-focus-mode', isFocus);
        rail.hidden = !isFocus;
        focusNav.hidden = !isFocus;
        layoutBtn.textContent = isFocus ? 'สลับเป็นกระดาษทั้งฉบับ' : 'สลับเป็นโหมดทีละข้อ';

        rail.replaceChildren(...entries.map(e => {
          const pill = mk('button', String(e.idx + 1), 'chip-btn tabular-num');
          pill.type = 'button';
          pill.setAttribute('aria-pressed', String(e.idx === focusIdx));
          if (e.hasValue()) pill.classList.add('is-answered');
          pill.addEventListener('click', () => { focusIdx = e.idx; syncLayout(); });
          return pill;
        }));

        entries.forEach(e => {
          e.card.hidden = isFocus && e.idx !== focusIdx;
        });
        prevBtn.disabled = focusIdx === 0;
        nextBtn.disabled = focusIdx >= entries.length - 1;
      }

      layoutBtn.addEventListener('click', () => {
        layout = layout === 'focus_one' ? 'paper_sheet' : 'focus_one';
        syncLayout();
      });
      prevBtn.addEventListener('click', () => { if (focusIdx > 0) { focusIdx--; syncLayout(); } });
      nextBtn.addEventListener('click', () => { if (focusIdx < entries.length - 1) { focusIdx++; syncLayout(); } });

      function paintResults(resMap, scoreObtained, scoreMax, pendingCount) {
        banner.hidden = false;
        banner.className = 'callout ' + (pendingCount > 0 ? 'is-math' : '');
        banner.innerHTML = `<strong class="tabular-num">ผลตรวจ: ${Number(scoreObtained || 0).toFixed(2)} / ${scoreMax} คะแนน</strong>` +
          (pendingCount > 0 ? `<p class="hint">กำลังตรวจข้อสอบแสดงวิธีทำ/วงจรด้วย AI Key 3 อีก ${pendingCount} ข้อ...</p>` : '');

        for (const e of entries) {
          const r = resMap[String(e.q.id)];
          if (!r) continue;
          e.resultWrap.hidden = false;
          const badge = {
            graded: r.is_correct === false ? 'ยังไม่ถูก' : (r.score_awarded ? `ได้ ${r.score_awarded} คะแนน` : 'ตรวจแล้ว'),
            pending: 'รอ AI ตรวจวิธีทำ...',
            grading: 'กำลังตรวจวิธีทำ...',
            needs_manual_rubric: 'ข้อนี้ยังไม่ได้ตั้งเกณฑ์ตรวจ AI',
            unanswered: 'ไม่ได้ตอบ'
          }[r.status] || r.status;

          e.resultWrap.innerHTML = `<div class="callout ${r.is_correct ? '' : 'is-warning'}"><strong>${StemMath.escape(badge)}</strong>` +
            (r.correct_answer ? `<p>เฉลย: ${renderMath(r.correct_answer)}</p>` : '') +
            (r.explanation ? `<div>${renderMath(r.explanation)}</div>` : '') + `</div>`;

          if (Array.isArray(r.solution_diagrams) && r.solution_diagrams.length && !e.resultWrap.dataset.renderedDiagrams) {
            e.resultWrap.dataset.renderedDiagrams = '1';
            const dHost = mk('div', '', 'diagram-list');
            r.solution_diagrams.forEach(d => host.StemDiagrams?.append(dHost, d, { highlightSolution: true, revealed: true }));
            e.resultWrap.append(dHost);
          }
        }
      }

      async function pollPending() {
        const latest = await api(`/papers/${encodeURIComponent(paperId)}/sessions/${encodeURIComponent(session.id)}`);
        const sess = latest.session;
        const pendingSubs = Object.values(sess.results || {}).filter(r => ['pending', 'grading'].includes(r.status));
        paintResults(sess.results || {}, sess.score_obtained, sess.score_max, pendingSubs.length);
        if (pendingSubs.length > 0 && dialog.open) {
          pollHandle = setTimeout(() => pollPending().catch(() => {}), 2500);
        } else {
          onPaperDone?.();
        }
      }

      async function submitPaper() {
        submitBtn.disabled = true;
        status.textContent = 'กำลังส่งและตรวจคำตอบ...';
        try {
          const answers = {};
          for (const e of entries) {
            const val = await e.readAnswer();
            if (val !== null && val !== '') answers[String(e.q.id)] = val;
          }
          const out = await api(`/papers/${encodeURIComponent(paperId)}/sessions/${encodeURIComponent(session.id)}/submit`, requestOptions('POST', { answers }));
          submitted = true;
          clearInterval(timerHandle);
          resetPaperBtn.hidden = false;
          status.textContent = 'ส่งกระดาษคำตอบแล้ว';
          paintResults(out.results || {}, out.score_obtained, out.score_max, out.pending_submissions?.length || 0);
          if (out.pending_submissions?.length) pollHandle = setTimeout(() => pollPending().catch(() => {}), 2200);
          onPaperDone?.();
        } catch (err) {
          status.textContent = message(err);
          submitBtn.disabled = false;
        }
      }

      submitBtn.addEventListener('click', submitPaper);
      resetPaperBtn.addEventListener('click', async () => {
        resetPaperBtn.disabled = true;
        await api('/papers/' + encodeURIComponent(paperId) + '/sessions', requestOptions('POST', {}));
        dialog.close();
        openRunner(paperId, ctx);
      });

      if (submitted) {
        submitBtn.disabled = true;
        paintResults(session.results || {}, session.score_obtained, session.score_max, 0);
      }
      syncLayout();
      syncAnswered();
    } catch (err) {
      body.replaceChildren(mk('p', message(err), 'field-error'));
    }
  }

  host.StemMockPaper = { renderList, openBuilder, openRunner };
})(window);
