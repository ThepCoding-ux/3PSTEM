/* vNext Task 3.2: Practice Workbench (1-Click Smart Presets + Curated Sets + Advanced Filters) */
(function (host) {
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch])));

  const icon = (name, size = 16) => (host.StemIcons?.svg ? host.StemIcons.svg(name, size) : '');

  const FORMAT_OPTIONS = [
    ['', 'ทุกรูปแบบ'],
    ['mcq', 'ปรนัย (MCQ)'],
    ['short', 'ตอบสั้น (Short)'],
    ['freehand', 'แสดงวิธีทำ / พิสูจน์'],
    ['true_false', 'ถูก / ผิด'],
    ['matching', 'จับคู่'],
    ['circuit_sim', 'วงจรไฟฟ้า (Circuit Sim)'],
    ['geometry_board', 'กระดานเรขาคณิต'],
    ['coordinate_plot', 'กราฟพิกัด'],
    ['fbd_physics', 'แผนภาพแรง FBD'],
    ['chem_sketch', 'โครงสร้างเคมี'],
    ['pathway_annotate', 'แผนผังชีววิทยา']
  ];

  const DIFF_TIERS = [
    ['', '', 'ทุกระดับ'],
    ['1.0', '3.5', '1.0–3.5 พื้นฐาน'],
    ['3.6', '5.5', '3.6–5.5 มาตรฐาน'],
    ['5.6', '7.5', '5.6–7.5 แข่งขัน'],
    ['7.6', '9.0', '7.6–9.0 สอวน. / AIME'],
    ['9.1', '10.0', '9.1–10.0 TMO / IMO']
  ];

  const SUBVIEW_TABS = [
    ['sets', 'ชุดฝึกแนะนำ', false],
    ['bank', 'สำรวจโจทย์รายข้อ', false],
    ['freehand', 'แสดงวิธีทำ', false],
    ['errors', 'ทบทวนข้อผิด', false],
    ['papers', 'ชุดสอบที่บันทึกไว้', false],
    ['arena', 'นำเข้า PDF', false],
    ['archive', 'คลังโจทย์กลาง EN (816K)', true]
  ];

  let activeCtx = {};

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  function formatCount(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)).toLocaleString('th-TH') : '0';
  }

  function sanitizeTitle(raw) {
    return String(raw || '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }

  function defaultRequestOptions(method, body) {
    return {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    };
  }

  async function defaultApi(route, options) {
    const fetchFn = host.fetch;
    if (typeof fetchFn !== 'function') throw new Error('FETCH_UNAVAILABLE');
    const res = await fetchFn('/bff' + route, options);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, data });
    }
    return res.json();
  }

  function buildSessionPayload(opts = {}, runnerMode = 'practice') {
    const isErrorDrill = Boolean(opts.error_drill);
    const chapterId = opts.chapter_id ?? (isErrorDrill ? '' : '');
    const subjectRaw = opts.subject_id ?? (isErrorDrill ? '' : '');
    const subjectId = chapterId ? '' : subjectRaw;
    const subtopicId = opts.subtopic_id ?? (isErrorDrill ? '' : '');
    const collectionId = opts.collection_id ?? (isErrorDrill ? '' : '');
    const hasLab = opts.has_lab === true || opts.has_lab === '1' || opts.has_lab === 1 ? '1' : '';

    return {
      runner_mode: runnerMode === 'exam' ? 'exam' : 'practice',
      source_pool: opts.source_pool || 'curated',
      title: sanitizeTitle(opts.title) || (runnerMode === 'exam' ? 'สอบจับเวลา 3PSTEM' : 'ชุดฝึกทำ 3PSTEM'),
      count: Math.max(1, Math.min(50, Number(opts.count || (runnerMode === 'exam' ? 15 : 10)))),
      error_drill: isErrorDrill,
      subject_id: subjectId,
      chapter_id: chapterId,
      subtopic_id: subtopicId,
      collection_id: collectionId,
      contest_name: opts.contest_name || '',
      mode: opts.mode || '',
      has_lab: hasLab,
      diff_min: opts.diff_min !== undefined && opts.diff_min !== '' ? opts.diff_min : null,
      diff_max: opts.diff_max !== undefined && opts.diff_max !== '' ? opts.diff_max : null,
      unsolved_only: isErrorDrill ? false : (opts.unsolved_only !== false),
      save_paper: Boolean(opts.save_paper),
      exclude_ids: Array.isArray(opts.exclude_ids) ? opts.exclude_ids : []
    };
  }

  async function launchSession(opts = {}, runnerMode = 'practice') {
    const ctx = opts._ctx || activeCtx || {};
    const api = ctx.api || defaultApi;
    const requestOptions = ctx.requestOptions || defaultRequestOptions;
    const message = ctx.message || (err => err?.message || 'เกิดข้อผิดพลาด');
    const payload = buildSessionPayload(opts, runnerMode);

    if (!host.StemFocusRunner?.launchSet) {
      throw new Error('FOCUS_RUNNER_UNAVAILABLE');
    }

    let res = await api('/sets/generate', requestOptions('POST', payload));
    if (!res?.questions?.length && payload.unsolved_only && !payload.error_drill) {
      res = await api('/sets/generate', requestOptions('POST', { ...payload, unsolved_only: false }));
    }
    if (!res?.questions?.length) {
      return { ok: false, empty: true, payload };
    }

    const session = {
      set: {
        ...(res.set || {}),
        title: res.set?.title || payload.title,
        runner_mode: payload.runner_mode
      },
      questions: res.questions,
      forceSplit: opts.forceSplit === true || payload.has_lab === '1',
      api,
      requestOptions,
      message,
      openPrompt: ctx.openPrompt,
      openImport: ctx.openImport,
      onDone: () => {
        ctx.onRefresh?.();
        host.StemStore?.actions?.refreshSummary?.().catch?.(() => {});
        host.dispatchEvent?.(new host.CustomEvent('3pstem:data-changed', { detail: { source: 'practice' } }));
      },
      onNextSet: prevIds => launchSession({ ...opts, exclude_ids: prevIds }, runnerMode)
    };
    if (host.__launchStemPracticeSet) host.__launchStemPracticeSet(session);
    else host.StemFocusRunner.launchSet(session);
    return { ok: true, count: res.questions.length, payload };
  }

  function openPracticeSession(opts = {}) {
    return launchSession(opts, 'practice');
  }

  function openTimedExamSession(opts = {}) {
    return launchSession(opts, 'exam');
  }

  function openSingleLabQuestion(q, opts = {}) {
    if (!q) return Promise.resolve({ ok: false });
    const ctx = opts._ctx || activeCtx || {};
    if (typeof ctx.launchSingleQuestion === 'function') {
      return ctx.launchSingleQuestion(q, { ...opts, splitMode: true, forceSplit: true });
    }
    if (typeof host.launchSingleQuestion === 'function') {
      return host.launchSingleQuestion(q, { ...opts, splitMode: true, forceSplit: true });
    }
    if (!host.StemFocusRunner?.launchSet) return Promise.resolve({ ok: false });
    host.StemFocusRunner.launchSet({
      set: {
        title: sanitizeTitle(opts.title || q.stem_chapter_name || q.title || `ข้อ #${q.id}`),
        runner_mode: 'practice',
        include_solution_diagrams: Boolean(opts.fromLabQueue)
      },
      questions: [q],
      forceSplit: true,
      api: ctx.api || defaultApi,
      requestOptions: ctx.requestOptions || defaultRequestOptions,
      message: ctx.message || (err => err?.message || 'เกิดข้อผิดพลาด'),
      openPrompt: ctx.openPrompt,
      openImport: ctx.openImport,
      onDone: () => {
        ctx.onRefresh?.();
        host.StemStore?.actions?.refreshSummary?.().catch?.(() => {});
      }
    });
    return Promise.resolve({ ok: true });
  }

  function extractCounts(summary) {
    const rq = summary?.review_queue || {};
    const dueTotal = Number(rq.due_total ?? rq.total ?? 0);
    const curatedSets = Number(summary?.collections?.curated_stem_count ?? 0);
    const labQuestions = Number(summary?.labs?.questions_with_lab ?? 0);
    const curatedQuestions = Number(summary?.pools?.curated_questions ?? 0);
    return {
      dueTotal: Number.isFinite(dueTotal) ? Math.max(0, dueTotal) : 0,
      curatedSets: Number.isFinite(curatedSets) ? Math.max(0, curatedSets) : 0,
      labQuestions: Number.isFinite(labQuestions) ? Math.max(0, labQuestions) : 0,
      curatedQuestions: Number.isFinite(curatedQuestions) ? Math.max(0, curatedQuestions) : 0
    };
  }

  function mount(container, storeOrHelpers, maybeHelpers) {
    if (!container) return { unmount() {} };

    const isStoreLike = storeOrHelpers && (typeof storeOrHelpers.subscribe === 'function' || ('state' in storeOrHelpers && storeOrHelpers.state));
    const store = isStoreLike ? storeOrHelpers : host.StemStore;
    const helpers = isStoreLike ? (maybeHelpers || {}) : (storeOrHelpers || {});

    const api = helpers.api || defaultApi;
    const requestOptions = helpers.requestOptions || defaultRequestOptions;
    const message = helpers.message || (err => err?.message || 'เกิดข้อผิดพลาด');
    const taxonomy = helpers.taxonomy || store?.state?.taxonomy || { subjects: [] };
    const activeSubview = SUBVIEW_TABS.some(([id]) => id === helpers.subview) ? helpers.subview : 'sets';

    const ctx = {
      api,
      requestOptions,
      message,
      openPrompt: helpers.openPrompt,
      openImport: helpers.openImport,
      onRefresh: helpers.onRefresh,
      launchSingleQuestion: helpers.launchSingleQuestion
    };
    activeCtx = ctx;

    let disposed = false;
    const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    const shell = el('div', 'pw-shell');
    const statusBar = el('p', 'pw-status hint');
    statusBar.setAttribute('role', 'status');

    function setStatus(text, isError = false) {
      statusBar.textContent = text || '';
      statusBar.classList.toggle('is-error', Boolean(isError));
    }

    function navigateSubview(view) {
      if (typeof helpers.onNavigateSubview === 'function') {
        helpers.onNavigateSubview(view);
      } else if (host.StemStudyHome?.navigate) {
        host.StemStudyHome.navigate('questions', {}, { subview: view });
      } else if (store?.actions?.navigate) {
        store.actions.navigate('practice', { subview: view });
      }
    }

    // Secondary subview tab bar (keeps EN 816K archive clearly separated)
    const tabBar = el('nav', 'pw-tabs');
    tabBar.setAttribute('aria-label', 'มุมมองฝึกโจทย์');
    for (const [viewId, label, isSecondary] of SUBVIEW_TABS) {
      if (isSecondary) {
        const sep = el('span', 'pw-tab-sep');
        sep.setAttribute('aria-hidden', 'true');
        tabBar.append(sep);
      }
      const btn = el('button', 'chip-btn pw-tab-btn' + (isSecondary ? ' is-archive' : ''), label);
      btn.type = 'button';
      btn.dataset.subview = viewId;
      btn.setAttribute('aria-pressed', String(activeSubview === viewId));
      btn.addEventListener('click', () => navigateSubview(viewId));
      tabBar.append(btn);
    }

    shell.append(tabBar);

    if (activeSubview !== 'sets') {
      const subHost = el('div', 'pw-subview-host');
      shell.append(statusBar, subHost);
      container.replaceChildren(shell);
      if (typeof helpers.renderSubview === 'function') {
        Promise.resolve(helpers.renderSubview(subHost, activeSubview, abortCtrl?.signal)).catch(err => {
          if (err?.name !== 'AbortError' && !disposed) setStatus(message(err), true);
        });
      } else if (activeSubview === 'papers' && host.StemMockPaper?.renderList) {
        host.StemMockPaper.renderList(subHost, { target: helpers.target || {}, api, requestOptions, message, taxonomy, onRefresh: helpers.onRefresh });
      } else if (activeSubview === 'arena' && host.StemExamArena?.renderArena) {
        host.StemExamArena.renderArena(subHost, { api, requestOptions, message, taxonomy, onRefresh: helpers.onRefresh });
      } else if (activeSubview === 'archive' && host.StemExamArena?.renderArchive) {
        host.StemExamArena.renderArchive(subHost, {
          api, requestOptions, message, taxonomy,
          initialQuery: helpers.search || '',
          initialHasLab: Boolean(helpers.archiveLab),
          signal: abortCtrl?.signal,
          onLaunchQuestion: (q, forceSplit) => openSingleLabQuestion(q, { forceSplit, _ctx: ctx }),
          onPromoted: helpers.onRefresh
        });
      }
      return {
        unmount() {
          disposed = true;
          abortCtrl?.abort?.();
        }
      };
    }

    // ---- Default `sets` view: 4 Smart Presets + Curated 3PMock Sets + Collapsible Advanced Filters ----
    const presetSection = el('section', 'pw-presets-section');
    presetSection.setAttribute('aria-label', 'ชุดฝึกด่วนอัจฉริยะ');
    const presetGrid = el('div', 'pw-preset-grid');
    presetSection.append(presetGrid);

    const curatedSection = el('section', 'pw-curated-section');
    curatedSection.id = 'pw-curated-sets';
    curatedSection.setAttribute('aria-label', 'ชุดข้อสอบ 3PMock');
    const curatedHead = el('div', 'pw-section-head');
    curatedHead.append(
      el('h2', 'pw-section-title', 'ชุดข้อสอบ 3PMock'),
      el('span', 'pw-section-meta hint', 'เลือกฝึกทีละข้อหรือสอบจับเวลาได้ในคลิกเดียว')
    );
    const curatedGrid = el('div', 'pw-set-grid');
    curatedSection.append(curatedHead, curatedGrid);

    async function runPresetAction(btn, opts, emptyText) {
      if (!btn) return;
      btn.disabled = true;
      setStatus('กำลังจัดชุดข้อสอบ...');
      try {
        const out = await openPracticeSession({ ...opts, _ctx: ctx });
        if (out?.empty) {
          setStatus(emptyText || 'ยังไม่พบโจทย์ที่ตรงกับเงื่อนไขนี้');
        } else {
          setStatus('');
        }
      } catch (err) {
        setStatus(message(err), true);
      } finally {
        btn.disabled = false;
      }
    }

    function buildPresetCard({ key, iconName, title, meta, ctaLabel, accentClass, onClick }) {
      const card = el('article', 'pw-preset-card' + (accentClass ? ' ' + accentClass : ''));
      card.dataset.preset = key;

      const top = el('div', 'pw-preset-top');
      const iconWrap = el('span', 'pw-preset-icon');
      iconWrap.innerHTML = icon(iconName, 18);
      const countBadge = el('span', 'pw-preset-count tabular-num', meta);
      top.append(iconWrap, countBadge);

      const h3 = el('h3', 'pw-preset-title', title);
      const btn = el('button', 'pw-preset-btn', ctaLabel);
      btn.type = 'button';
      btn.addEventListener('click', () => onClick(btn));

      card.append(top, h3, btn);
      return card;
    }

    function renderPresets() {
      const { dueTotal, curatedSets, labQuestions } = extractCounts(store?.state?.summary);
      presetGrid.replaceChildren(
        buildPresetCard({
          key: 'error_drill',
          iconName: 'rotateCcw',
          title: 'ซ่อมจุดอ่อน (Error Drill)',
          meta: `${formatCount(dueTotal)} ข้อ`,
          ctaLabel: dueTotal > 0 ? 'เริ่มซ่อม 10 ข้อ' : 'ลองสุ่มทบทวน',
          accentClass: dueTotal > 0 ? 'is-due' : '',
          onClick: btn => runPresetAction(btn, {
            error_drill: true,
            count: 10,
            subject_id: '',
            chapter_id: '',
            subtopic_id: '',
            collection_id: '',
            title: 'ซ่อมจุดอ่อน (Error Drill)'
          }, 'ยังไม่มีข้อผิดพลาดค้างทบทวนในตอนนี้')
        }),
        buildPresetCard({
          key: 'mock_packs',
          iconName: 'layers',
          title: 'ชุดข้อสอบ 3PMock',
          meta: `${formatCount(curatedSets)} ชุด`,
          ctaLabel: 'เลือกชุดข้อสอบ',
          onClick: () => {
            curatedSection.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
            curatedSection.querySelector('button')?.focus?.();
          }
        }),
        buildPresetCard({
          key: 'has_lab',
          iconName: 'flask',
          title: 'โจทย์พร้อม Lab',
          meta: `${formatCount(labQuestions)} ข้อ`,
          ctaLabel: labQuestions > 0 ? 'ฝึกพร้อม Lab' : 'ยังไม่มีข้อ Lab',
          onClick: btn => {
            if (labQuestions <= 0) {
              setStatus('ยังไม่มีโจทย์ที่ผูกกับ Lab ในคลัง curated — สามารถสร้างเพิ่มได้ที่ Lab Studio');
              return;
            }
            runPresetAction(btn, {
              has_lab: '1',
              source_pool: 'curated',
              count: 10,
              title: 'ฝึกโจทย์พร้อม Lab'
            }, 'ยังไม่พบโจทย์ที่มี Lab ในคลัง curated');
          }
        }),
        buildPresetCard({
          key: 'olympiad',
          iconName: 'zap',
          title: 'สอวน. / แข่งขัน',
          meta: 'Diff 6.5+',
          ctaLabel: 'ลุย 10 ข้อ',
          onClick: btn => runPresetAction(btn, {
            diff_min: 6.5,
            source_pool: 'curated',
            count: 10,
            title: 'โจทย์สอวน. / แข่งขัน'
          }, 'ยังไม่พบโจทย์ระดับ สอวน. / แข่งขัน (Diff 6.5+)')
        })
      );
    }

    // Collapsible Advanced Filter Drawer (<details class="pw-advanced">)
    const advDetails = el('details', 'pw-advanced');
    const advSummary = el('summary', 'pw-advanced-summary', 'ตัวกรองขั้นสูง');
    const advBody = el('div', 'pw-advanced-body');

    const advState = {
      subject_id: helpers.target?.subject_id || '',
      chapter_id: helpers.target?.chapter_id || '',
      mode: '',
      diff_min: '',
      diff_max: '',
      has_lab: false,
      unsolved_only: true
    };

    const fieldsGrid = el('div', 'pw-filter-grid');

    const subjectSel = document.createElement('select');
    subjectSel.name = 'subject_id';
    subjectSel.append(new Option('ทุกวิชา', ''));
    for (const s of (taxonomy?.subjects || [])) subjectSel.append(new Option(s.name_th, s.id));
    subjectSel.value = advState.subject_id;

    const chapterSel = document.createElement('select');
    chapterSel.name = 'chapter_id';
    function refillChapters() {
      const selectedSub = (taxonomy?.subjects || []).find(s => s.id === subjectSel.value);
      const list = selectedSub
        ? (selectedSub.chapters || []).map(c => [c.id, c.name_th])
        : (taxonomy?.subjects || []).flatMap(s => (s.chapters || []).map(c => [c.id, `${s.name_th} · ${c.name_th}`]));
      chapterSel.replaceChildren(new Option('ทุกบทเรียน', ''));
      for (const [cid, cname] of list) chapterSel.append(new Option(cname, cid));
      chapterSel.value = advState.chapter_id && list.some(([cid]) => cid === advState.chapter_id) ? advState.chapter_id : '';
      advState.chapter_id = chapterSel.value;
    }
    refillChapters();
    subjectSel.addEventListener('change', () => {
      advState.subject_id = subjectSel.value;
      advState.chapter_id = '';
      refillChapters();
    });
    chapterSel.addEventListener('change', () => { advState.chapter_id = chapterSel.value; });

    const formatSel = document.createElement('select');
    formatSel.name = 'mode';
    for (const [fVal, fLbl] of FORMAT_OPTIONS) formatSel.append(new Option(fLbl, fVal));
    formatSel.addEventListener('change', () => { advState.mode = formatSel.value; });

    const wrapField = (labelText, control) => {
      const lbl = el('label', 'pw-field', labelText);
      lbl.append(control);
      return lbl;
    };
    fieldsGrid.append(
      wrapField('วิชา', subjectSel),
      wrapField('บทเรียน', chapterSel),
      wrapField('รูปแบบโจทย์', formatSel)
    );

    const diffGroup = el('div', 'pw-diff-row');
    diffGroup.setAttribute('role', 'group');
    diffGroup.setAttribute('aria-label', 'ระดับความยาก');
    for (const [dMin, dMax, dLbl] of DIFF_TIERS) {
      const b = el('button', 'chip-btn pw-diff-chip', dLbl);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(dMin === '' && dMax === ''));
      b.addEventListener('click', () => {
        advState.diff_min = dMin;
        advState.diff_max = dMax;
        diffGroup.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
      });
      diffGroup.append(b);
    }

    const checksRow = el('div', 'pw-checks-row');
    const labChk = document.createElement('input');
    labChk.type = 'checkbox';
    labChk.name = 'has_lab';
    labChk.checked = false;
    labChk.addEventListener('change', () => { advState.has_lab = labChk.checked; });
    const labChkLbl = el('label', 'inline-check pw-check');
    labChkLbl.append(labChk, el('span', '', 'เฉพาะข้อที่มี Lab'));

    const unsolvedChk = document.createElement('input');
    unsolvedChk.type = 'checkbox';
    unsolvedChk.name = 'unsolved_only';
    unsolvedChk.checked = true;
    unsolvedChk.addEventListener('change', () => { advState.unsolved_only = unsolvedChk.checked; });
    const unsolvedChkLbl = el('label', 'inline-check pw-check');
    unsolvedChkLbl.append(unsolvedChk, el('span', '', 'เฉพาะข้อที่ยังไม่เคยตอบถูก'));

    checksRow.append(labChkLbl, unsolvedChkLbl);

    const advActions = el('div', 'pw-adv-actions');
    const start10Btn = el('button', 'primary', 'เริ่มทำ 10 ข้อ');
    start10Btn.type = 'button';
    const saveMockBtn = el('button', '', 'บันทึกเป็น Mock');
    saveMockBtn.type = 'button';

    function collectAdvancedOpts(savePaper) {
      return {
        subject_id: advState.chapter_id ? '' : advState.subject_id,
        chapter_id: advState.chapter_id,
        mode: advState.mode,
        diff_min: advState.diff_min,
        diff_max: advState.diff_max,
        has_lab: advState.has_lab ? '1' : '',
        unsolved_only: advState.unsolved_only,
        count: 10,
        source_pool: 'curated',
        save_paper: savePaper,
        title: savePaper ? 'Mock จากตัวกรองขั้นสูง' : 'ชุดฝึกจากตัวกรองขั้นสูง',
        _ctx: ctx
      };
    }

    start10Btn.addEventListener('click', () => runPresetAction(start10Btn, collectAdvancedOpts(false), 'ไม่พบโจทย์ที่ตรงกับตัวกรองขั้นสูงนี้'));
    saveMockBtn.addEventListener('click', () => runPresetAction(saveMockBtn, collectAdvancedOpts(true), 'ไม่พบโจทย์ที่ตรงกับตัวกรองขั้นสูงนี้'));
    advActions.append(start10Btn, saveMockBtn);

    advBody.append(fieldsGrid, diffGroup, checksRow, advActions);
    advDetails.append(advSummary, advBody);

    async function loadCuratedSets() {
      const scope = store?.state?.scope || 'stem';
      curatedGrid.replaceChildren(el('p', 'pw-loading hint', 'กำลังโหลดชุดข้อสอบแนะนำ…'));
      try {
        const rec = await api(`/sets/recommended?source_pool=curated&scope=${encodeURIComponent(scope)}`, abortCtrl ? { signal: abortCtrl.signal } : undefined);
        if (disposed) return;
        const packs = (rec?.collection_packs || []).filter(p => !p.is_bulk_archive);
        if (!packs.length) {
          curatedGrid.replaceChildren(el('p', 'pw-empty hint', 'ยังไม่มีชุดข้อสอบ 3PMock ในขอบเขตนี้'));
          return;
        }
        curatedGrid.replaceChildren(...packs.map(pack => {
          const cid = pack.collection_id ?? pack.id;
          const title = sanitizeTitle(pack.display_title || pack.title || `ชุดข้อสอบ #${cid}`);
          const total = Number(pack.total ?? pack.question_count ?? 0);
          const solved = Number(pack.solved ?? 0);
          const pct = total > 0 ? Math.min(100, Math.round((solved / total) * 100)) : 0;

          const card = el('article', 'pw-set-card');
          const top = el('div', 'pw-set-top');
          top.append(el('h3', 'pw-set-title', title));
          if (pack.contest_name) top.append(el('span', 'pill-tag is-subtle', sanitizeTitle(pack.contest_name)));

          const meta = el('p', 'pw-set-meta tabular-num', `${formatCount(total)} ข้อ · ทำแล้ว ${formatCount(solved)} (${pct}%)`);
          const bar = el('div', 'pw-progress');
          bar.setAttribute('role', 'progressbar');
          bar.setAttribute('aria-valuenow', String(pct));
          bar.setAttribute('aria-valuemin', '0');
          bar.setAttribute('aria-valuemax', '100');
          const fill = el('span', 'pw-progress-fill');
          fill.style.width = `${Math.max(0, pct)}%`;
          bar.append(fill);

          const actions = el('div', 'pw-set-actions');
          const practiceBtn = el('button', 'primary pw-set-btn', 'ฝึก 10 ข้อ');
          practiceBtn.type = 'button';
          practiceBtn.addEventListener('click', () => runPresetAction(practiceBtn, {
            title: `ฝึก · ${title}`,
            collection_id: cid,
            count: 10,
            source_pool: 'curated',
            unsolved_only: true
          }, `ชุด "${title}" ไม่มีโจทย์ที่พร้อมฝึก`));

          const examBtn = el('button', 'pw-set-btn', 'สอบจับเวลา 15 ข้อ');
          examBtn.type = 'button';
          examBtn.addEventListener('click', async () => {
            examBtn.disabled = true;
            setStatus('กำลังเปิดข้อสอบจับเวลา...');
            try {
              const out = await openTimedExamSession({
                title: `สอบ · ${title}`,
                collection_id: cid,
                count: 15,
                source_pool: 'curated',
                unsolved_only: true,
                _ctx: ctx
              });
              setStatus(out?.empty ? `ชุด "${title}" ไม่มีโจทย์เพียงพอสำหรับสอบจับเวลา` : '');
            } catch (err) {
              setStatus(message(err), true);
            } finally {
              examBtn.disabled = false;
            }
          });

          actions.append(practiceBtn, examBtn);
          card.append(top, meta, bar, actions);
          return card;
        }));
      } catch (err) {
        if (err?.name === 'AbortError' || disposed) return;
        curatedGrid.replaceChildren(el('p', 'pw-empty hint', 'โหลดชุดข้อสอบแนะนำไม่สำเร็จ: ' + message(err)));
      }
    }

    renderPresets();
    shell.append(statusBar, presetSection, curatedSection, advDetails);
    container.replaceChildren(shell);
    loadCuratedSets();

    const unsub = store?.subscribe ? store.subscribe(() => {
      if (!disposed) renderPresets();
    }) : null;

    return {
      unmount() {
        disposed = true;
        abortCtrl?.abort?.();
        unsub?.();
      }
    };
  }

  host.StemPracticeWorkbench = {
    mount,
    openPracticeSession,
    openTimedExamSession,
    openSingleLabQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
