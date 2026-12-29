(function (host) {
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? ''));
  const renderMath = s => (host.StemMath ? host.StemMath.render(s, p => p.replace(/\n/g, '<br>')) : esc(s));
  const renderAnswerMath = ans => {
    const raw = String(ans ?? '').trim();
    if (!raw) return '';
    if (!raw.includes('$') && (/\\(?:frac|dfrac|tfrac|sqrt|pi|theta|alpha|beta|gamma|sigma|le|ge|neq|approx|infty|cdot|times|pm|sum|int|lim|sin|cos|tan|log|ln)\b/.test(raw) || /[\^_]/.test(raw) || /^[0-9a-zA-Z+\-*().\\{}\s]+\/[0-9a-zA-Z+\-*().\\{}\s]+$/.test(raw))) {
      return renderMath('$' + raw + '$');
    }
    return renderMath(raw);
  };

  const STATUS_TH = {
    idle: 'รออัปโหลด PDF',
    queued: 'เข้าคิวสกัดอัตโนมัติ…',
    extracting: 'กำลังสกัดโจทย์และสมการ LaTeX…',
    completed: 'สกัดลงคลังสำเร็จ',
    failed: 'สกัดไม่สำเร็จ'
  };

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  function difficultyTierClass(score) {
    const n = Number(score);
    if (!Number.isFinite(n)) return 'is-t2';
    if (n <= 3.5) return 'is-t1';
    if (n <= 5.5) return 'is-t2';
    if (n <= 7.5) return 'is-t3';
    if (n <= 9.0) return 'is-t4';
    return 'is-t5';
  }

  const TYPE_LABELS_TH = {
    mcq: 'ปรนัย',
    short: 'ตอบสั้น',
    short_answer: 'ตอบสั้น',
    true_false: 'ถูก/ผิด',
    matching: 'จับคู่',
    freehand: 'แสดงวิธีทำ',
    subjective: 'แสดงวิธีทำ'
  };

  function formatChapterThai(chapterId, fallbackLabel, taxonomy) {
    if (fallbackLabel && !/^[a-z]+\.[a-z0-9_]+$/i.test(String(fallbackLabel))) return fallbackLabel;
    if (host.StemFocusRunner?.formatChapterLabel) {
      return host.StemFocusRunner.formatChapterLabel(chapterId, taxonomy);
    }
    return fallbackLabel || chapterId || '';
  }

  function renderDifficultyBadge(score) {
    if (!Number.isFinite(Number(score))) return null;
    const num = Number(score);
    const label = host.StemFocusRunner?.formatDifficultyLabel
      ? host.StemFocusRunner.formatDifficultyLabel(num)
      : `ระดับความยาก ${num > 5 ? (num / 2).toFixed(1) : num.toFixed(1)}/5`;
    if (!label) return null;
    return el('span', `diff-badge tabular-num ${difficultyTierClass(num)}`, label);
  }

  function openBookletUploadDialog({ defaultContest = 'posn_camp1', taxonomy, api, requestOptions, message, onCreated }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'hub-dialog';
    dialog.setAttribute('aria-label', 'อัปโหลดชุดข้อสอบ PDF สนามแข่งขัน');

    const titleBar = el('div', 'dialog-title');
    titleBar.append(el('h2', '', 'อัปโหลดข้อสอบสนามสอบ (สกัดเข้าคลังอัตโนมัติ)'));
    const closeBtn = el('button', '', 'ปิด');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => dialog.close());
    titleBar.append(closeBtn);

    const form = document.createElement('form');
    const contests = [
      ['posn_camp1', 'สอวน. คัดเลือก / ค่าย 1'],
      ['posn_camp2', 'สอวน. ค่าย 2'],
      ['tmo', 'คณิตศาสตร์โอลิมปิกแห่งประเทศไทย (TMO)'],
      ['math_assoc', 'สมาคมคณิตศาสตร์แห่งประเทศไทยฯ'],
      ['tmc', 'แข่งขันคณิตศาสตร์ TMC'],
      ['tedet', 'TEDET'],
      ['mwit_kvis', 'MWIT / KVIS / เตรียมอุดมฯ'],
      ['alevel_thai', 'A-Level / PAT1'],
      ['amc_aime', 'AMC / AIME'],
      ['general', 'สนามสอบทั่วไป']
    ];
    const chOpts = [['', 'ให้ AI จัดบทให้อัตโนมัติ'], ...(taxonomy?.subjects || []).flatMap(s => (s.chapters || []).map(c => [c.id, s.name_th + ' · ' + c.name_th]))];

    form.innerHTML = `
      <label>ชื่อชุดข้อสอบ <input name="title" required maxlength="180" placeholder="เช่น สอวน. คณิตศาสตร์ ศูนย์ กทม. 2566"></label>
      <div class="upload-controls">
        <label>สนามสอบ
          <select name="contest_name">${contests.map(([id, lbl]) => `<option value="${esc(id)}">${esc(lbl)}</option>`).join('')}</select>
        </label>
        <label>ปี พ.ศ./ค.ศ.
          <input name="exam_year" type="number" min="2500" max="2600" placeholder="2567">
        </label>
      </div>
      <div class="upload-controls">
        <label>บทเรียนหลัก (ถ้าทราบ)
          <select name="chapter_id">${chOpts.map(([id, lbl]) => `<option value="${esc(id)}">${esc(lbl)}</option>`).join('')}</select>
        </label>
        <label>ช่วงระดับความยาก (1.0 - 10.0)
          <div class="upload-controls">
            <input name="difficulty_min" type="number" step="0.5" min="1" max="10" value="4.5" aria-label="ความยากต่ำสุด">
            <input name="difficulty_max" type="number" step="0.5" min="1" max="10" value="8.0" aria-label="ความยากสูงสุด">
          </div>
        </label>
      </div>
      <label>ไฟล์ PDF ข้อสอบ (จำเป็น · สูงสุด 25 MB · สกัดอัตโนมัติหลังอัปโหลด)
        <input name="problem_pdf" type="file" accept="application/pdf" required>
      </label>
      <label>ไฟล์ PDF เฉลยละเอียด (ไม่บังคับ)
        <input name="solution_pdf" type="file" accept="application/pdf">
      </label>
      <p id="booklet-upload-status" class="hint" role="status"></p>
      <div class="tools">
        <button type="submit" class="primary">สร้างชุดข้อสอบและเริ่มสกัดอัตโนมัติ</button>
      </div>
    `;
    form.elements.contest_name.value = defaultContest;

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const statusEl = form.querySelector('#booklet-upload-status');
      const submitBtn = form.querySelector('button[type="submit"]');
      const probFile = form.elements.problem_pdf.files?.[0];
      const solFile = form.elements.solution_pdf.files?.[0];
      if (!probFile) {
        statusEl.textContent = 'กรุณาเลือกไฟล์ PDF ข้อสอบ';
        return;
      }
      submitBtn.disabled = true;
      try {
        statusEl.textContent = 'กำลังสร้างชุดข้อสอบ…';
        const payload = {
          title: form.elements.title.value.trim(),
          contest_name: form.elements.contest_name.value,
          exam_year: form.elements.exam_year.value ? Number(form.elements.exam_year.value) : null,
          chapter_id: form.elements.chapter_id.value || null,
          difficulty_min: Number(form.elements.difficulty_min.value || 4.0),
          difficulty_max: Number(form.elements.difficulty_max.value || 8.0)
        };
        const created = await api('/booklets', requestOptions('POST', payload));
        const bid = created.booklet.id;

        if (solFile) {
          statusEl.textContent = 'กำลังอัปโหลด PDF เฉลยละเอียด…';
          const rSol = await fetch(`/bff/booklets/${bid}/upload?kind=solution&auto_extract=0`, {
            method: 'POST',
            headers: { 'content-type': 'application/pdf' },
            body: solFile
          });
          if (!rSol.ok) throw new Error('UPLOAD_SOLUTION_FAILED');
        }

        statusEl.textContent = 'กำลังอัปโหลด PDF ข้อสอบและเข้าคิวสกัดอัตโนมัติ…';
        const rProb = await fetch(`/bff/booklets/${bid}/upload?kind=problem&auto_extract=1`, {
          method: 'POST',
          headers: { 'content-type': 'application/pdf' },
          body: probFile
        });
        if (!rProb.ok) {
          const errData = await rProb.json().catch(() => ({}));
          throw new Error(errData.error || 'UPLOAD_PROBLEM_FAILED');
        }

        dialog.close();
        onCreated?.(bid);
      } catch (err) {
        statusEl.textContent = message ? message(err) : err.message;
      } finally {
        submitBtn.disabled = false;
      }
    });

    dialog.append(titleBar, form);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
  }

  async function renderArena(container, { api, requestOptions, message, taxonomy, onPracticeQuestion, onRefresh }) {
    let activeBookletId = null;
    let readerTab = 'problem';
    let pollTimer = null;

    const shell = el('div', 'arena-shell');
    container.replaceChildren(shell);

    async function loadList() {
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
      shell.replaceChildren(host.StemLoader ? host.StemLoader.skeletonCards(3, { hero: false, label: 'กำลังโหลดชุดข้อสอบ PDF…' }) : el('p', 'hint', 'กำลังโหลด...'));
      let data;
      try {
        data = await api('/booklets');
      } catch (err) {
        const errText = message ? message(err) : err.message;
        shell.replaceChildren(host.StemLoader ? host.StemLoader.errorCard(errText, () => loadList()) : el('p', 'hint', errText));
        return;
      }
      shell.replaceChildren();
      const contests = data.contests || [];
      const booklets = data.booklets || [];

      if (activeBookletId) {
        await renderBookletReader(activeBookletId);
        return;
      }

      // Left Book Cover Sidebar
      const cover = el('aside', 'arena-cover');
      const totalQ = booklets.reduce((n, b) => n + (b.question_count || 0), 0);
      cover.innerHTML = `
        <div class="arena-book-emblem">
          <span class="pill-tag">ข้อสอบจากสนามจริง</span>
          <h2>นำเข้าโจทย์จาก PDF</h2>
          <p class="hint">อัปโหลดไฟล์ PDF ข้อสอบจากสนามจริง ระบบจะแยกข้อความโจทย์ สมการ และเฉลยลงคลังฝึก</p>
        </div>
        <dl class="telemetry-grid">
          <div class="telemetry-cell"><dt>ชุดข้อสอบ PDF</dt><dd class="tabular-num">${booklets.length}</dd></div>
          <div class="telemetry-cell"><dt>ข้อที่สกัดแล้ว</dt><dd class="tabular-num">${totalQ}</dd></div>
        </dl>
      `;
      const mainUploadBtn = el('button', 'primary', '+ อัปโหลดข้อสอบ PDF ใหม่');
      mainUploadBtn.type = 'button';
      mainUploadBtn.addEventListener('click', () => {
        openBookletUploadDialog({
          taxonomy, api, requestOptions, message,
          onCreated: bid => { activeBookletId = bid; readerTab = 'extracted'; loadList(); onRefresh?.(); }
        });
      });
      cover.append(mainUploadBtn);

      // Right Contest Groups
      const groups = el('div', 'arena-groups');
      const grouped = new Map();
      for (const b of booklets) {
        const key = b.contest_name || 'general';
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(b);
      }

      for (const c of contests) {
        const cBooklets = grouped.get(c.id) || [];
        const card = el('section', 'arena-contest-card');
        card.style.setProperty('--contest-accent', c.accent || '#2563eb');

        const head = el('div', 'arena-contest-head');
        const info = el('div', '');
        info.innerHTML = `
          <div class="lp-node-meta">
            <span class="pill-tag">${esc(c.badge || c.id)}</span>
            <span class="pill-tag is-subtle tabular-num">Diff ${c.default_diff[0].toFixed(1)}–${c.default_diff[1].toFixed(1)}</span>
          </div>
          <h3>${esc(c.name_th)}</h3>
          <small class="hint">${esc(c.name)}</small>
        `;
        const headBtns = el('div', 'tools');
        if (c.url) {
          const extLink = document.createElement('a');
          extLink.href = c.url;
          extLink.target = '_blank';
          extLink.rel = 'noopener noreferrer';
          extLink.className = 'button';
          extLink.textContent = 'แหล่งข้อสอบทางการ';
          headBtns.append(extLink);
        }
        const addForContest = el('button', 'primary', '+ อัปโหลด PDF');
        addForContest.type = 'button';
        addForContest.addEventListener('click', () => {
          openBookletUploadDialog({
            defaultContest: c.id, taxonomy, api, requestOptions, message,
            onCreated: bid => { activeBookletId = bid; readerTab = 'extracted'; loadList(); onRefresh?.(); }
          });
        });
        headBtns.append(addForContest);
        head.append(info, headBtns);
        card.append(head);

        if (cBooklets.length) {
          const list = el('div', 'arena-booklet-list');
          for (const b of cBooklets) {
            const row = el('div', 'arena-booklet-row');
            const meta = el('div', '');
            meta.append(
              el('strong', '', b.title),
              el('div', 'lp-node-meta')
            );
            const sub = meta.querySelector('.lp-node-meta');
            if (b.exam_year) sub.append(el('span', 'pill-tag is-subtle tabular-num', `ปี ${b.exam_year}`));
            sub.append(el('span', 'pill-tag is-subtle', STATUS_TH[b.extraction_status] || b.extraction_status));
            sub.append(el('span', 'pill-tag tabular-num', `${b.question_count || 0} ข้อ`));
            const openBtn = el('button', '', 'เปิดอ่านข้อสอบ / เฉลย');
            openBtn.type = 'button';
            openBtn.addEventListener('click', () => {
              activeBookletId = b.id;
              readerTab = 'problem';
              loadList();
            });
            row.append(meta, openBtn);
            list.append(row);
          }
          card.append(list);
        } else {
          card.append(el('p', 'hint', 'ยังไม่มีชุดข้อสอบในหมวดนี้ — ดาวน์โหลด PDF จากแหล่งทางการแล้วอัปโหลดได้ทันที'));
        }
        groups.append(card);
      }

      // Custom/general booklets not in catalog
      const knownIds = new Set(contests.map(c => c.id));
      const extras = booklets.filter(b => !knownIds.has(b.contest_name));
      if (extras.length) {
        const card = el('section', 'arena-contest-card');
        card.append(el('h3', '', 'ชุดข้อสอบทั่วไปที่อัปโหลดเอง'));
        const list = el('div', 'arena-booklet-list');
        for (const b of extras) {
          const row = el('div', 'arena-booklet-row');
          row.append(el('strong', '', b.title));
          const openBtn = el('button', '', 'เปิดอ่าน');
          openBtn.type = 'button';
          openBtn.addEventListener('click', () => { activeBookletId = b.id; readerTab = 'problem'; loadList(); });
          row.append(openBtn);
          list.append(row);
        }
        card.append(list);
        groups.append(card);
      }

      const layout = el('div', 'arena-layout');
      layout.append(cover, groups);
      shell.replaceChildren(layout);
    }

    async function renderBookletReader(bid) {
      if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
      const detail = await api(`/booklets/${bid}`);
      const b = detail.booklet;
      const questions = detail.questions || [];

      const reader = el('div', 'dual-reader');
      const topBar = el('div', 'tools');
      const backBtn = el('button', '', 'กลับหน้ารวมสนามสอบ');
      backBtn.type = 'button';
      backBtn.addEventListener('click', () => { activeBookletId = null; loadList(); });

      const statusBadge = el('span', 'pill-tag', STATUS_TH[b.extraction_status] || b.extraction_status);
      const reExtractBtn = el('button', '', 'สกัดโจทย์อีกครั้ง');
      reExtractBtn.type = 'button';
      reExtractBtn.addEventListener('click', async () => {
        reExtractBtn.disabled = true;
        try {
          await api(`/booklets/${bid}/extract`, requestOptions('POST', { sync: false }));
          await renderBookletReader(bid);
        } finally {
          reExtractBtn.disabled = false;
        }
      });

      const delBtn = el('button', 'btn-quiet', 'ลบชุดข้อสอบ');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`ยืนยันการลบชุดข้อสอบ "${b.title}" หรือไม่? (โจทย์ที่เข้าคลังแล้วจะยังคงอยู่)`)) return;
        await api(`/booklets/${bid}`, { method: 'DELETE' });
        activeBookletId = null;
        await loadList();
        onRefresh?.();
      });

      topBar.append(backBtn, el('h2', '', b.title), statusBadge, reExtractBtn, delBtn);
      if (b.extraction_error) {
        topBar.append(el('p', 'callout is-danger', b.extraction_error));
      }

      const tabs = el('div', 'dual-tabs');
      for (const [tid, tLabel] of [
        ['problem', `ข้อสอบ PDF (${b.problem_pages || 0} หน้า)`],
        ['solution', `เฉลยละเอียด PDF (${b.solution_pages || 0} หน้า)`],
        ['extracted', `โจทย์ที่สกัดลงคลัง (${questions.length})`]
      ]) {
        const tabBtn = el('button', 'chip-btn', tLabel);
        tabBtn.type = 'button';
        tabBtn.setAttribute('aria-pressed', String(readerTab === tid));
        tabBtn.addEventListener('click', () => {
          readerTab = tid;
          renderBookletReader(bid);
        });
        tabs.append(tabBtn);
      }

      const stage = el('div', 'dual-stage');
      if (readerTab === 'problem') {
        if (b.problem_pdf_path) {
          const frame = document.createElement('iframe');
          frame.className = 'pdf-frame';
          frame.src = `/bff/booklets/${bid}/pdf/problem`;
          frame.title = `${b.title} - Problem PDF`;
          stage.append(frame);
        } else {
          stage.append(el('p', 'hint', 'ยังไม่ได้อัปโหลดไฟล์ PDF ข้อสอบ'));
        }
      } else if (readerTab === 'solution') {
        if (b.solution_pdf_path) {
          const frame = document.createElement('iframe');
          frame.className = 'pdf-frame';
          frame.src = `/bff/booklets/${bid}/pdf/solution`;
          frame.title = `${b.title} - Solution PDF`;
          stage.append(frame);
        } else {
          const box = el('div', 'callout');
          box.append(el('p', '', 'ยังไม่มีไฟล์ PDF เฉลยละเอียด — สามารถอัปโหลดเพิ่มภายหลังได้ทันที'));
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'application/pdf';
          const upBtn = el('button', 'primary', 'อัปโหลด PDF เฉลย');
          upBtn.type = 'button';
          upBtn.addEventListener('click', async () => {
            const f = inp.files?.[0];
            if (!f) return;
            upBtn.disabled = true;
            await fetch(`/bff/booklets/${bid}/upload?kind=solution&auto_extract=0`, {
              method: 'POST',
              headers: { 'content-type': 'application/pdf' },
              body: f
            });
            await renderBookletReader(bid);
          });
          box.append(inp, upBtn);
          stage.append(box);
        }
      } else {
        if (!questions.length) {
          const hintText = ['queued', 'extracting'].includes(b.extraction_status)
            ? 'กำลังสกัดโจทย์อัตโนมัติในเบื้องหลัง กรุณารอสักครู่…'
            : 'ยังไม่มีโจทย์ที่สกัดได้ ลองกดปุ่ม "สกัดโจทย์อีกครั้ง"';
          stage.append(el('p', 'hint', hintText));
        } else {
          if (host.StemFocusRunner) {
            const focusBar = el('div', 'tools');
            const startFocusBtn = el('button', 'primary', `ฝึกทำข้อสอบชุดนี้แบบทีละข้อ (${questions.length} ข้อ)`);
            startFocusBtn.type = 'button';
            startFocusBtn.addEventListener('click', async () => {
              startFocusBtn.disabled = true;
              try {
                const res = await api('/sets/generate', requestOptions('POST', {
                  title: b.title,
                  booklet_id: bid,
                  count: Math.min(50, questions.length),
                  shuffle: false,
                  runner_mode: 'practice'
                }));
                if (res.questions?.length) {
                  host.StemFocusRunner.launchSet({ set: res.set, questions: res.questions, api, requestOptions, message, onDone: onRefresh });
                }
              } finally {
                startFocusBtn.disabled = false;
              }
            });
            focusBar.append(startFocusBtn);
            stage.append(focusBar);
          }
          const list = el('ol', 'question-list');
          for (const q of questions) {
            const li = el('li', '');
            const meta = el('div', 'question-meta');
            const reference = window.StemLabManager?.questionRef(q.id);
            if (reference) meta.append(reference);
            const badge = renderDifficultyBadge(q.difficulty_score);
            if (badge) meta.append(badge);
            if (q.stem_chapter_id) meta.append(el('span', 'pill-tag is-subtle', formatChapterThai(q.stem_chapter_id, '', taxonomy)));
            if (q.answer) meta.append(el('span', 'pill-tag is-subtle', `คำตอบ: ${q.answer}`));

            const body = el('div', '');
            body.innerHTML = `<h3>${esc(q.title || 'โจทย์')}</h3><div>${renderMath(q.content)}</div>` +
              (q.choices?.length ? `<ol type="A">${q.choices.map(c => `<li>${renderMath(c)}</li>`).join('')}</ol>` : '');

            li.append(meta, body);
            if (q.explanation) {
              const det = document.createElement('details');
              det.innerHTML = `<summary>เฉลยละเอียด (LaTeX)</summary><div class="callout">${renderMath(q.explanation)}</div>`;
              li.append(det);
            }
            if (onPracticeQuestion) {
              const go = el('button', 'primary', 'เปิดทำโจทย์ข้อนี้ในคลัง');
              go.type = 'button';
              go.addEventListener('click', () => onPracticeQuestion(q));
              li.append(go);
            }
            list.append(li);
          }
          stage.append(list);
        }
      }

      reader.append(topBar, tabs, stage);
      shell.replaceChildren(reader);

      if (['queued', 'extracting'].includes(b.extraction_status)) {
        pollTimer = setTimeout(() => {
          if (shell.isConnected && activeBookletId === bid) renderBookletReader(bid).catch(() => {});
        }, 2500);
      }
    }

    await loadList();
  }

  async function renderArchive(container, { api, requestOptions, message, taxonomy, onPromoted, initialQuery = '', initialHasLab = false, onLaunchQuestion, signal }) {
    const filter = {
      q: initialQuery,
      has_lab: initialHasLab,
      source: '',
      chapter_id: '',
      question_type: '',
      only_unpromoted: false,
      sort: 'difficulty_asc',
      diff_min: '',
      diff_max: '',
      offset: 0
    };
    let searchCtrl = null;
    let searchTimer = null;
    let cachedTotal = null;
    let lastQueryKey = '';
    signal?.addEventListener('abort', () => {
      searchCtrl?.abort();
      clearTimeout(searchTimer);
    }, { once: true });

    const shell = el('div', 'archive-shell');
    container.replaceChildren(shell);

    const statsBox = el('div', 'archive-hero-stats');
    const controlsBox = el('div', 'archive-controls');
    const listBox = el('div', 'archive-results');
    shell.append(controlsBox, statsBox, listBox);

    const diffTiers = [
      ['', '', 'ทุกระดับ (1.0–10.0)'],
      ['1.0', '3.5', '1.0–3.5 พื้นฐาน'],
      ['3.6', '5.5', '3.6–5.5 มาตรฐาน'],
      ['5.6', '7.5', '5.6–7.5 แข่งขัน / สมาคม'],
      ['7.6', '9.0', '7.6–9.0 สอวน. / AIME'],
      ['9.1', '10.0', '9.1–10.0 TMO / IMO']
    ];

    async function launchSingleQuestion(qid, itemTitle, forceSplit = false) {
      if (!qid || !window.StemFocusRunner?.launchSet) return false;
      const qData = await api('/questions?question_id=' + encodeURIComponent(qid));
      const items = qData?.items || [];
      if (!items.length) return false;
      if (onLaunchQuestion) {
        await onLaunchQuestion(items[0], forceSplit);
        return true;
      }
      window.StemFocusRunner.launchSet({
        set: {
          id: `archive-${qid}`,
          title: itemTitle || 'ฝึกโจทย์จากคลังกลาง',
          runner_mode: 'practice'
        },
        questions: items,
        forceSplit,
        api,
        requestOptions,
        message,
        onDone: onPromoted
      });
      return true;
    }

    async function loadStatsAndControls() {
      statsBox.replaceChildren(host.StemLoader ? host.StemLoader.skeletonCards(3, { hero: false, label: 'กำลังโหลดสถิติคลังข้อสอบกลาง…' }) : el('p', 'hint', 'กำลังโหลดสถิติ…'));
      let stats;
      try {
        stats = await api('/archive/stats', { signal });
        if (signal?.aborted) return;
      } catch (err) {
        if (signal?.aborted) return;
        const errText = /404/.test(String(err?.message || ''))
          ? 'Backend 3PMock ยังไม่มี route คลังกลาง (HTTP 404) — โปรด build /opt/3pmock เป็น v3.5.0'
          : (message ? message(err) : err.message);
        statsBox.replaceChildren(host.StemLoader
          ? host.StemLoader.errorCard(errText, () => loadStatsAndControls())
          : el('section', 'callout is-warning', errText));
        return;
      }
      statsBox.replaceChildren();
      controlsBox.replaceChildren();

      if (!stats.available || stats.total === 0) {
        const empty = el('section', 'callout');
        empty.innerHTML = `
          <h3>คลังข้อสอบกลาง (800K+ Archive) ยังไม่ได้นำเข้าในเครื่องนี้</h3>
          <p class="hint">บน Proxmox สามารถสตรีมข้อสอบจากคลังมาตรฐานเข้า <code>numina_archive.db</code> และคัดข้อสอบแข่งขันเข้าคลังหลักด้วยคำสั่งนี้:</p>
          <pre class="prompt-pre">python3 scripts/import-hf-math.py --dataset project-numina/NuminaMath-CoT --archive-db ./data/numina_archive.db --active-db ./data/3pmock_v5.db --promote-core --core-limit 25000</pre>
        `;
        const pullBtn = el('button', 'primary', 'ทดสอบดึง 500 ข้อแรกจากคลัง Hugging Face');
        pullBtn.type = 'button';
        const statusTxt = el('span', 'hint', '');
        pullBtn.addEventListener('click', async () => {
          pullBtn.disabled = true;
          statusTxt.textContent = 'กำลังเชื่อมต่อ Hugging Face…';
          try {
            await api('/archive/pull-hf', requestOptions('POST', {
              dataset: 'project-numina/NuminaMath-CoT',
              limit: 500,
              promote_core: true,
              core_limit: 100
            }));
            const check = async () => {
              const st = await api('/archive/pull-status');
              if (st.pull?.status === 'running') {
                statusTxt.textContent = 'กำลังดาวน์โหลดและจัดหมวดหมู่…';
                setTimeout(check, 2000);
              } else if (st.pull?.status === 'completed') {
                statusTxt.textContent = `นำเข้าสำเร็จ ${st.pull.inserted} ข้อ`;
                await loadStatsAndControls();
                await runSearch();
              } else if (st.pull?.status === 'failed') {
                statusTxt.textContent = `ไม่สำเร็จ: ${st.pull.error}`;
                pullBtn.disabled = false;
              }
            };
            setTimeout(check, 1500);
          } catch (err) {
            statusTxt.textContent = message ? message(err) : err.message;
            pullBtn.disabled = false;
          }
        });
        empty.append(pullBtn, ' ', statusTxt);
        statsBox.append(empty);
        return;
      }

      const kpi = el('div', 'kpi-grid');
      for (const [k, rawNum] of [
        ['โจทย์ในคลังกลาง (FTS5)', Number(stats.total || 0)],
        ['โปรโมตเข้าคลังฝึกแล้ว', Number(stats.promoted || 0)],
        ['จำนวนแหล่งข้อสอบ', (stats.by_source || []).length]
      ]) {
        const card = el('article', 'hub-kpi');
        const valEl = el('strong', 'tabular-num', '');
        if (host.StemMotionUX?.animateDigitReel) host.StemMotionUX.animateDigitReel(valEl, rawNum);
        else valEl.textContent = rawNum.toLocaleString('th-TH');
        card.append(el('h3', '', k), valEl);
        kpi.append(card);
      }
      statsBox.append(kpi);

      // Button Diet: 1 compact toolbar row + Native <dialog> Advanced Filters Drawer
      const form = document.createElement('form');
      form.className = 'kl-bank-toolbar';
      const qInput = document.createElement('input');
      qInput.type = 'search';
      qInput.name = 'q';
      qInput.placeholder = 'ค้นหาคำในโจทย์ เช่น modular หรือ triangle';
      qInput.setAttribute('aria-label', 'ค้นหาคลังข้อสอบกลาง');
      qInput.value = filter.q;

      const chSelect = document.createElement('select');
      chSelect.name = 'chapter_id';
      chSelect.setAttribute('aria-label', 'บทเรียน');
      chSelect.append(new Option('ทุกบทเรียน', ''));
      for (const c of (stats.by_chapter || [])) {
        chSelect.append(new Option(`${formatChapterThai(c.chapter_id, c.label_th, taxonomy)} (${Number(c.count).toLocaleString('th-TH')})`, c.chapter_id));
      }
      chSelect.value = filter.chapter_id;

      const searchBtn = el('button', 'primary', 'ค้นหาคลัง');
      searchBtn.type = 'submit';

      const advBtn = el('button', 'chip-btn', '');
      advBtn.type = 'button';
      const syncAdvBadge = () => {
        const cnt = [
          filter.source,
          filter.question_type,
          filter.diff_min || filter.diff_max,
          filter.has_lab ? '1' : '',
          filter.only_unpromoted ? '1' : '',
          filter.sort && filter.sort !== 'difficulty_asc' ? filter.sort : ''
        ].filter(Boolean).length;
        advBtn.replaceChildren(document.createTextNode('ตัวกรองเพิ่มเติม'));
        if (cnt > 0) advBtn.append(el('span', 'kl-filter-badge', String(cnt)));
      };
      syncAdvBadge();

      const bulkStatus = el('span', 'hint', '');
      const bulkBtn = el('button', 'btn-quiet', 'โปรโมตชุดนี้ (+50 ข้อ)');
      bulkBtn.type = 'button';
      bulkBtn.hidden = filter.has_lab;
      bulkBtn.addEventListener('click', async () => {
        if (filter.has_lab) return;
        bulkBtn.disabled = true;
        try {
          const res = await api('/archive/promote', requestOptions('POST', {
            filter: {
              q: filter.q,
              source: filter.source,
              chapter_id: filter.chapter_id,
              question_type: filter.question_type,
              only_unpromoted: filter.only_unpromoted,
              sort: filter.sort,
              ...(filter.diff_min ? { diff_min: Number(filter.diff_min) } : {}),
              ...(filter.diff_max ? { diff_max: Number(filter.diff_max) } : {})
            },
            limit: 50
          }));
          bulkStatus.textContent = `เพิ่มเข้าคลัง ${res.promoted_count} ข้อ (ซ้ำข้าม ${res.skipped_duplicates} ข้อ)`;
          cachedTotal = null;
          await loadStatsAndControls();
          await runSearch(false);
          onPromoted?.();
        } catch (err) {
          bulkStatus.textContent = message ? message(err) : err.message;
        } finally {
          bulkBtn.disabled = false;
        }
      });

      const syncAndSearch = () => {
        filter.q = qInput.value.trim();
        filter.chapter_id = chSelect.value;
        bulkBtn.hidden = filter.has_lab;
        filter.offset = 0;
        syncAdvBadge();
        runSearch(false);
      };

      const openArchiveDrawer = () => {
        const dlg = document.createElement('dialog');
        dlg.className = 'kl-filter-drawer';
        dlg.setAttribute('aria-label', 'ตัวกรองเพิ่มเติมคลังโจทย์กลาง');
        const dHead = el('div', 'kl-drawer-head');
        dHead.append(el('h2', '', 'ตัวกรองเพิ่มเติม'));
        const closeD = el('button', 'btn-quiet', 'ปิด');
        closeD.type = 'button';
        closeD.addEventListener('click', () => {
          host.StemMotionUX?.closeModalMotion ? host.StemMotionUX.closeModalMotion(dlg, 'drawer', advBtn) : dlg.close();
        });
        dHead.append(closeD);

        const dBody = el('div', 'kl-drawer-body');
        const labChk = document.createElement('input');
        labChk.type = 'checkbox';
        labChk.name = 'has_lab';
        labChk.setAttribute('role', 'switch');
        labChk.checked = filter.has_lab;
        const labLbl = el('label', 'inline-check');
        labLbl.append(labChk, document.createTextNode('เฉพาะข้อที่มี Lab / Visualizer'));

        const srcSel = document.createElement('select');
        srcSel.name = 'source';
        srcSel.append(new Option('ทุกแหล่งข้อมูล', ''));
        for (const s of (stats.by_source || [])) srcSel.append(new Option(`${s.source} (${Number(s.count).toLocaleString('th-TH')})`, s.source));
        srcSel.value = filter.source;
        const srcLbl = document.createElement('label');
        srcLbl.textContent = 'แหล่งข้อสอบ';
        srcLbl.append(srcSel);

        const typeSel = document.createElement('select');
        typeSel.name = 'question_type';
        for (const [tv, tl] of [['', 'ทุกประเภทโจทย์'], ['mcq', 'ปรนัย / มีตัวเลือก'], ['short', 'คำตอบสั้น / ตัวเลข'], ['freehand', 'แสดงวิธีทำ / พิสูจน์']]) {
          typeSel.append(new Option(tl, tv));
        }
        typeSel.value = filter.question_type;
        const typeLbl = document.createElement('label');
        typeLbl.textContent = 'ประเภทโจทย์';
        typeLbl.append(typeSel);

        const sortSel = document.createElement('select');
        sortSel.name = 'sort';
        for (const [sv, sl] of [['difficulty_asc', 'ง่ายไปยาก'], ['difficulty_desc', 'ยากไปง่าย (สอวน. / แข่งขัน)'], ['newest', 'เพิ่มเข้าคลังล่าสุด']]) {
          sortSel.append(new Option(sl, sv));
        }
        sortSel.value = filter.sort;
        const sortLbl = document.createElement('label');
        sortLbl.textContent = 'เรียงลำดับ';
        sortLbl.append(sortSel);

        let draftMin = filter.diff_min;
        let draftMax = filter.diff_max;
        const tierBar = el('div', 'diff-tier-bar');
        for (const [dMin, dMax, lbl] of diffTiers) {
          const chip = el('button', 'chip-btn', lbl);
          chip.type = 'button';
          chip.setAttribute('aria-pressed', String(draftMin === dMin && draftMax === dMax));
          chip.addEventListener('click', () => {
            draftMin = dMin;
            draftMax = dMax;
            tierBar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
            chip.setAttribute('aria-pressed', 'true');
          });
          tierBar.append(chip);
        }
        const tierBox = el('div', '');
        tierBox.append(el('p', 'hint', 'ระดับความยาก (1.0–10.0)'), tierBar);

        const unpChk = document.createElement('input');
        unpChk.type = 'checkbox';
        unpChk.name = 'only_unpromoted';
        unpChk.checked = Boolean(filter.only_unpromoted);
        unpChk.disabled = labChk.checked;
        labChk.addEventListener('change', () => {
          if (labChk.checked) unpChk.checked = false;
          unpChk.disabled = labChk.checked;
        });
        const unpLbl = el('label', 'inline-check');
        unpLbl.append(unpChk, document.createTextNode('เฉพาะข้อที่ยังไม่โปรโมต'));

        dBody.append(labLbl, srcLbl, typeLbl, sortLbl, tierBox, unpLbl);

        const dFoot = el('div', 'kl-drawer-foot');
        const resetB = el('button', 'btn-quiet', 'ล้างตัวกรอง');
        resetB.type = 'button';
        resetB.addEventListener('click', () => {
          filter.source = '';
          filter.question_type = '';
          filter.sort = 'difficulty_asc';
          filter.diff_min = '';
          filter.diff_max = '';
          filter.has_lab = false;
          filter.only_unpromoted = false;
          dlg.close();
          syncAndSearch();
        });
        const applyB = el('button', 'primary', 'ใช้ตัวกรอง');
        applyB.type = 'button';
        applyB.addEventListener('click', () => {
          filter.source = srcSel.value;
          filter.question_type = typeSel.value;
          filter.sort = sortSel.value;
          filter.diff_min = draftMin;
          filter.diff_max = draftMax;
          filter.has_lab = labChk.checked;
          filter.only_unpromoted = labChk.checked ? false : unpChk.checked;
          dlg.close();
          syncAndSearch();
        });
        dFoot.append(resetB, applyB);
        dlg.append(dHead, dBody, dFoot);
        document.body.append(dlg);
        dlg.addEventListener('close', () => { dlg.remove(); advBtn.focus(); }, { once: true });
        dlg.addEventListener('cancel', ev => {
          ev.preventDefault();
          host.StemMotionUX?.closeModalMotion ? host.StemMotionUX.closeModalMotion(dlg, 'drawer', advBtn) : dlg.close();
        });
        if (host.StemMotionUX?.openModalMotion) host.StemMotionUX.openModalMotion(dlg, 'drawer', advBtn);
        else dlg.showModal();
      };
      advBtn.addEventListener('click', openArchiveDrawer);

      form.append(qInput, chSelect, searchBtn, advBtn, bulkBtn, bulkStatus);
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (searchTimer) clearTimeout(searchTimer);
        syncAndSearch();
      });
      qInput.addEventListener('input', () => {
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(syncAndSearch, 260);
      });
      chSelect.addEventListener('change', syncAndSearch);

      controlsBox.append(form);
      await runSearch(false);
    }

    async function runSearch(append = false) {
      if (signal?.aborted) return;
      if (!append && searchCtrl) {
        searchCtrl.abort();
      }
      searchCtrl = new AbortController();
      const request = searchCtrl;
      const sp = new URLSearchParams();
      if (filter.q) sp.set('q', filter.q);
      if (filter.has_lab) sp.set('has_lab', '1');
      if (filter.source) sp.set('source', filter.source);
      if (filter.chapter_id) sp.set('chapter_id', filter.chapter_id);
      if (filter.question_type) sp.set('question_type', filter.question_type);
      if (filter.only_unpromoted) sp.set('only_unpromoted', '1');
      if (filter.sort) sp.set('sort', filter.sort);
      if (filter.diff_min) sp.set('diff_min', filter.diff_min);
      if (filter.diff_max) sp.set('diff_max', filter.diff_max);

      const qKey = sp.toString();
      if (!append || qKey !== lastQueryKey) {
        cachedTotal = null;
        lastQueryKey = qKey;
      }
      if (append && Number.isFinite(cachedTotal)) {
        sp.set('cached_total', String(cachedTotal));
      }
      sp.set('limit', '20');
      sp.set('offset', String(filter.offset));

      if (!append) {
        listBox.replaceChildren(host.StemLoader ? host.StemLoader.skeletonList(4, 'กำลังค้นหาจากคลังข้อสอบกลาง…') : el('p', 'hint', 'กำลังค้นหาจากคลังข้อสอบกลาง…'));
      }

      let data;
      try {
        data = await api('/archive/search?' + sp.toString(), { signal: request.signal });
      } catch (err) {
        if (err?.name === 'AbortError') return;
        const errText = message ? message(err) : err.message;
        listBox.replaceChildren(host.StemLoader ? host.StemLoader.errorCard(errText, () => runSearch(append)) : el('p', 'hint', errText));
        return;
      }

      if (request.signal.aborted || searchCtrl !== request) return;
      if (!append) listBox.replaceChildren();
      if (!data.available) return;

      if (Number.isFinite(data.total)) cachedTotal = data.total;

      if (!data.items.length && !append) {
        listBox.append(el('p', 'hint', 'ไม่พบข้อสอบที่ตรงกับคำค้นหรือตัวกรองนี้'));
        return;
      }

      if (!append) {
        const totalTxt = data.total_capped
          ? `พบมากกว่า ${Number(data.total || 10000).toLocaleString('th-TH')} ข้อ`
          : `พบทั้งหมด ${Number(data.total).toLocaleString('th-TH')} ข้อ`;
        const summaryTxt = data.total != null
          ? totalTxt
          : `แสดงรายการที่กรอง (หน้า ${Math.floor(filter.offset / 20) + 1})`;
        listBox.append(el('p', 'hint tabular-num', summaryTxt));
      }

      for (const item of data.items) {
        const card = el('article', 'archive-card');
        const meta = el('div', 'question-meta');
        const badge = renderDifficultyBadge(item.difficulty_score);
        if (badge) meta.append(badge);
        meta.append(
          el('span', 'pill-tag is-subtle', item.source),
          el('span', 'pill-tag is-subtle', formatChapterThai(item.chapter_id, item.chapter_label_th, taxonomy))
        );
        if (item.question_type) meta.append(el('span', 'pill-tag is-subtle', TYPE_LABELS_TH[item.question_type] || item.question_type));
        if (item.answer) {
          const ansPill = el('span', 'pill-tag', '');
          ansPill.innerHTML = `คำตอบ: ${renderAnswerMath(item.answer)}`;
          meta.append(ansPill);
        }

        const body = el('div', 'archive-problem-body');
        body.innerHTML = renderMath(item.content);
        card.append(meta, body);

        if (item.explanation) {
          const det = document.createElement('details');
          det.innerHTML = `<summary>ดูวิธีทำทีละขั้น</summary><div class="callout">${renderMath(item.explanation)}</div>`;
          card.append(det);
        }

        const actions = el('div', 'tools');
        let promBtn = null;
        if (item.promoted_question_id) {
          const reference = window.StemLabManager?.questionRef(item.promoted_question_id);
          if (reference) actions.append(reference);
        } else {
          promBtn = el('button', '', 'นำเข้าคลังฝึก');
          promBtn.type = 'button';
          promBtn.addEventListener('click', async () => {
            promBtn.disabled = true;
            try {
              const res = await api('/archive/promote', requestOptions('POST', { ids: [item.id] }));
              const qid = res.question_ids?.[0];
              if (qid) item.promoted_question_id = qid;
              promBtn.replaceWith(el('span', 'pill-tag', `นำเข้าแล้ว (#${qid || 'OK'})`));
              onPromoted?.();
            } catch (err) {
              promBtn.disabled = false;
              actions.append(el('small', 'hint', message ? message(err) : err.message));
            }
          });
          actions.append(promBtn);
        }

        const practiceNowBtn = el('button', 'primary', item.has_lab ? 'เปิดคู่กับ Lab' : 'ฝึกข้อนี้');
        practiceNowBtn.type = 'button';
        practiceNowBtn.addEventListener('click', async () => {
          practiceNowBtn.disabled = true;
          const prevTxt = practiceNowBtn.textContent;
          practiceNowBtn.textContent = 'กำลังเปิดข้อ...';
          try {
            let qid = item.promoted_question_id;
            if (!qid) {
              const res = await api('/archive/promote', requestOptions('POST', { ids: [item.id] }));
              qid = res.question_ids?.[0];
              if (qid) {
                item.promoted_question_id = qid;
                if (promBtn && promBtn.isConnected) {
                  promBtn.replaceWith(el('span', 'pill-tag', `นำเข้าแล้ว (#${qid})`));
                }
                onPromoted?.();
              }
            }
            const ok = await launchSingleQuestion(qid, item.chapter_label_th || item.source, Boolean(item.has_lab));
            if (!ok) {
              actions.append(el('small', 'hint', `นำเข้าเป็นข้อ #${qid || '-'} แล้ว (เปิดได้ที่แท็บสำรวจรายข้อ)`));
            }
          } catch (err) {
            actions.append(el('small', 'hint', message ? message(err) : err.message));
          } finally {
            practiceNowBtn.textContent = prevTxt;
            practiceNowBtn.disabled = false;
          }
        });
        actions.append(practiceNowBtn);

        card.append(actions);
        listBox.append(card);
      }

      const oldMore = listBox.querySelector('.archive-more-btn');
      if (oldMore) oldMore.remove();
      if (data.has_more) {
        const more = el('button', 'archive-more-btn', 'แสดงเพิ่มอีก 20 ข้อ');
        more.type = 'button';
        more.addEventListener('click', () => {
          more.disabled = true;
          filter.offset += 20;
          runSearch(true);
        });
        listBox.append(more);
      }
    }

    await loadStatsAndControls();
  }

  host.StemExamArena = { renderArena, renderArchive, renderDifficultyBadge };
})(window);
