/* vNext Task 3.1: Learn & Review Hub + In-App Review Drawer (zero-build Vanilla JS) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.StemLearnHub = factory(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (host) {
  const STEM_SUBJECTS = [
    { id: 'math', name_th: 'คณิตศาสตร์', icon: 'sigma', colorVar: 'var(--sub-math)' },
    { id: 'physics', name_th: 'ฟิสิกส์', icon: 'atom', colorVar: 'var(--sub-physics)' },
    { id: 'chemistry', name_th: 'เคมี', icon: 'flask', colorVar: 'var(--sub-chemistry)' },
    { id: 'biology', name_th: 'ชีววิทยา', icon: 'dna', colorVar: 'var(--sub-biology)' }
  ];
  const SUBJECT_META = Object.fromEntries(STEM_SUBJECTS.map(s => [s.id, s]));

  const REVIEW_FILTERS = [
    { id: '', label: 'ทั้งหมด' },
    { id: 'inbox', label: 'รอคัดกรอง' },
    { id: 'reviewing', label: 'กำลังทบทวน' },
    { id: 'crystallized', label: 'ตกผลึกแล้ว' }
  ];

  const STATUS_OPTIONS = [
    { id: 'inbox', label: 'รอคัดกรอง' },
    { id: 'reviewing', label: 'กำลังทบทวน' },
    { id: 'crystallized', label: 'ตกผลึกแล้ว' },
    { id: 'archived', label: 'เก็บถาวร' }
  ];

  const ERROR_TAG_LABELS = {
    arithmetic_slip: 'คิดเลขพลาด',
    sign_error: 'เครื่องหมายผิด',
    unit_or_dimension_error: 'หน่วย/มิติผิด',
    sig_fig_error: 'เลขนัยสำคัญ',
    concept_misunderstanding: 'เข้าใจแนวคิดผิด',
    boundary_or_condition_missed: 'พลาดเงื่อนไขขอบ',
    misread_prompt: 'อ่านโจทย์คลาดเคลื่อน',
    formula_recall_error: 'จำสูตรผิด'
  };

  const CRYSTALLIZATION_EXTERNAL_URL = 'https://mock.tpwork.site/crystallization';
  const APPLY_ERROR_RERUN_URL = 'https://apply.tpwork.site';

  function makeExternalIcon() {
    const doc = host.document;
    if (!doc || typeof doc.createElementNS !== 'function') return null;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const p1 = doc.createElementNS(ns, 'path');
    p1.setAttribute('d', 'M6 4h6v6');
    const p2 = doc.createElementNS(ns, 'path');
    p2.setAttribute('d', 'M12 4 4 12');
    svg.append(p1, p2);
    return svg;
  }

  function escapeHtml(value) {
    if (host.StemMath?.escape) return host.StemMath.escape(value);
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function renderMathText(value) {
    const raw = String(value ?? '');
    if (host.StemMath?.render) {
      return host.StemMath.render(raw, part => String(part)
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>'));
    }
    return escapeHtml(raw).replace(/\n/g, '<br>');
  }

  function iconSvg(name, size = 16, cls = '') {
    if (host.StemIcons?.svg) return host.StemIcons.svg(name, size, cls);
    return '';
  }

  function formatNumber(n) {
    const val = Number(n || 0);
    try { return val.toLocaleString('th-TH'); } catch { return String(val); }
  }

  function makeEl(tag, cls = '', text = '') {
    const el = host.document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== '' && text !== null && text !== undefined) el.textContent = String(text);
    return el;
  }

  function readReviewQueue(summary) {
    const rq = summary?.review_queue || {};
    const inbox = Number(rq.inbox || 0);
    const reviewing = Number(rq.reviewing || 0);
    const rawDue = rq.due_total ?? rq.total;
    const dueTotal = rawDue != null && Number.isFinite(Number(rawDue))
      ? Math.max(0, Number(rawDue))
      : Math.max(0, inbox + reviewing);
    const bySubject = rq.by_subject && typeof rq.by_subject === 'object' ? rq.by_subject : {};
    return { inbox, reviewing, dueTotal, bySubject };
  }

  function getMasteryDisplay(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) {
      return { started: false, pct: null, label: 'ยังไม่เริ่ม' };
    }
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct))));
    return { started: true, pct: clamped, label: `${clamped}%` };
  }

  function callApi(helpers, route, options) {
    if (typeof helpers?.api === 'function') return helpers.api(route, options);
    if (typeof host.api === 'function') return host.api(route, options);
    return host.fetch('/bff' + route, options).then(async res => {
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, data });
      }
      return res.json();
    });
  }

  function buildReqOpts(helpers, method, body) {
    if (typeof helpers?.requestOptions === 'function') return helpers.requestOptions(method, body);
    if (typeof host.requestOptions === 'function') return host.requestOptions(method, body);
    return {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    };
  }

  function getErrorMessage(helpers, err) {
    if (typeof helpers?.message === 'function') return helpers.message(err);
    if (typeof host.message === 'function') return host.message(err);
    return err?.data?.error || err?.message || 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
  }

  function normalizeSubjectKey(raw) {
    const k = String(raw || '').trim().toLowerCase();
    if (SUBJECT_META[k]) return k;
    if (/คณิต|math|algebra|geometry|calculus/.test(k)) return 'math';
    if (/ฟิสิกส์|phys/.test(k)) return 'physics';
    if (/เคมี|chem/.test(k)) return 'chemistry';
    if (/ชีว|bio/.test(k)) return 'biology';
    return '';
  }

  function getResumeHeadline(resume) {
    if (!resume || typeof resume !== 'object') return '';
    const title = String(resume.session_title || '').trim();
    if (title) return title;
    const chapter = String(resume.chapter_name || '').trim();
    if (chapter) return chapter;
    return 'บทเรียนล่าสุดของคุณ';
  }

  function getResumeSubtitle(resume) {
    if (!resume || typeof resume !== 'object') return '';
    const sub = String(resume.subtitle || '').trim();
    if (sub) return sub;
    const kindLabel = ({ question: 'ฝึกโจทย์', lab: 'ห้องทดลอง', chapter: 'บทเรียน' })[resume.kind] || 'กิจกรรมล่าสุด';
    return kindLabel;
  }

  function buildSummarySignature(summary, expandSubject) {
    if (!summary) return `none|${expandSubject || ''}`;
    const rq = readReviewQueue(summary);
    const resume = summary.resume || null;
    const subjSig = (summary.subjects || []).map(s => {
      const chSig = (s.chapters || []).map(c =>
        `${c.id}:${c.curated_questions ?? ''}:${c.ready_labs ?? ''}:${c.bkt_mastery_pct ?? 'n'}:${c.review_due ?? 0}`
      ).join(',');
      return `${s.id}:${s.curated_questions ?? ''}:${s.ready_labs ?? ''}:${s.bkt_mastery_pct ?? 'n'}:${s.review_due ?? 0}[${chSig}]`;
    }).join(';');
    return [
      summary.updated_at || '',
      expandSubject || '',
      resume ? `${resume.id || ''}|${resume.session_title || ''}|${resume.subtitle || ''}|${resume.updated_at || ''}` : 'no-resume',
      `${rq.dueTotal}:${rq.inbox}:${rq.reviewing}`,
      `${summary.pools?.curated_questions ?? ''}:${summary.pools?.archive_en_total ?? ''}:${summary.pools?.archive_en_promoted ?? ''}`,
      `${summary.labs?.stem_ready_total ?? ''}:${summary.collections?.curated_stem_count ?? ''}:${summary.collections?.curated_other_count ?? ''}`,
      subjSig
    ].join('|');
  }

  function triggerStartPractice(helpers, opts) {
    if (typeof helpers?.startPractice === 'function') return helpers.startPractice(opts);
    if (typeof host.__startStemPractice === 'function') return host.__startStemPractice(opts);
    return callApi(helpers, '/sets/generate', buildReqOpts(helpers, 'POST', {
      error_drill: Boolean(opts.error_drill),
      subject_id: opts.chapter_id ? '' : (opts.subject_id || ''),
      chapter_id: opts.chapter_id || '',
      subtopic_id: opts.subtopic_id || '',
      collection_id: opts.collection_id || '',
      count: Number(opts.count || 10),
      source_pool: opts.source_pool || 'curated',
      title: opts.title || 'ชุดฝึกทำ 3PSTEM',
      runner_mode: opts.runner_mode || 'practice'
    })).then(res => {
      if (res?.questions?.length && host.StemFocusRunner?.launchSet) {
        host.StemFocusRunner.launchSet({
          set: res.set,
          questions: res.questions,
          api: (r, o) => callApi(helpers, r, o),
          requestOptions: (m, b) => buildReqOpts(helpers, m, b),
          message: e => getErrorMessage(helpers, e),
          onDone: () => {
            helpers?.store?.actions?.refreshSummary?.().catch?.(() => {});
          }
        });
      }
      return res;
    });
  }

  function triggerNavigate(helpers, store, workspace, params = {}) {
    if (typeof helpers?.navigate === 'function') {
      helpers.navigate(workspace, params);
      return;
    }
    if (store?.actions?.navigate) {
      store.actions.navigate(workspace, params);
      return;
    }
    if (host.StemStore?.actions?.navigate) {
      host.StemStore.actions.navigate(workspace, params);
      return;
    }
    const wsToView = { learn: 'overview', practice: 'questions', labs: 'lab', graph: 'chapters' };
    host.StemStudyHome?.navigate?.(wsToView[workspace] || 'overview', params, params);
  }

  function openChapterNotesDialog(subj, ch, helpers, store) {
    const doc = host.document;
    if (!host.StemSheets?.notes || !doc?.body) {
      if (typeof helpers?.openNotes === 'function') {
        helpers.openNotes({ subject_id: subj.id, chapter_id: ch.id });
      } else {
        host.StemStudyHome?.navigate?.('notes', { subject_id: subj.id, chapter_id: ch.id });
      }
      return;
    }

    const existing = doc.getElementById('lh-notes-dialog');
    if (existing) existing.remove();

    const dialog = makeEl('dialog', 'lh-notes-dialog');
    dialog.id = 'lh-notes-dialog';
    dialog.setAttribute('aria-label', `โน้ตบทเรียน ${ch.name_th}`);

    const header = makeEl('header', 'lh-notes-dialog-head');
    const titleWrap = makeEl('div', 'lh-notes-dialog-title');
    titleWrap.append(
      makeEl('span', 'lh-notes-dialog-sub', subj.name_th),
      makeEl('h2', '', ch.name_th)
    );
    const actions = makeEl('div', 'lh-notes-dialog-actions');
    const fullBtn = makeEl('button', 'btn-quiet', 'เปิดหน้าเต็ม');
    fullBtn.type = 'button';
    fullBtn.addEventListener('click', () => {
      dialog.close?.();
      if (typeof helpers?.openNotes === 'function') {
        helpers.openNotes({ subject_id: subj.id, chapter_id: ch.id });
      } else {
        host.StemStudyHome?.navigate?.('notes', { subject_id: subj.id, chapter_id: ch.id });
      }
    });
    const closeBtn = makeEl('button', 'btn-quiet');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'ปิดหน้าต่างโน้ต');
    closeBtn.innerHTML = iconSvg('x', 15);
    closeBtn.addEventListener('click', () => dialog.close?.());
    actions.append(fullBtn, closeBtn);
    header.append(titleWrap, actions);

    const body = makeEl('div', 'lh-notes-dialog-body');
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    dialog.append(header, body);
    doc.body.append(dialog);

    dialog.addEventListener('close', () => {
      controller?.abort?.();
      dialog.remove();
    }, { once: true });

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');

    host.StemSheets.notes(body, ch.id, (r, o) => callApi(helpers, r, o), controller?.signal);
  }

  // =========================================================================
  // In-App Review Drawer (Crystallization & Error Drill)
  // =========================================================================
  let reviewState = {
    open: false,
    filter: '',
    abort: null,
    lastTrigger: null,
    escapeBound: false,
    helpers: null,
    store: null
  };

  function ensureReviewShell() {
    const doc = host.document;
    let scrim = doc.getElementById('rv-drawer-scrim');
    if (!scrim) {
      scrim = makeEl('div', 'rv-scrim');
      scrim.id = 'rv-drawer-scrim';
      scrim.hidden = true;
      doc.body.append(scrim);
    }
    let drawer = doc.getElementById('rv-drawer');
    if (!drawer) {
      drawer = makeEl('aside', 'rv-drawer');
      drawer.id = 'rv-drawer';
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.setAttribute('aria-label', 'ศูนย์ตกผลึก & ซ่อมจุดอ่อน');
      drawer.hidden = true;
      doc.body.append(drawer);
    }
    if (!drawer.dataset.wired) {
      drawer.dataset.wired = '1';
      scrim.addEventListener('click', () => closeReviewDrawer());
    }
    if (!reviewState.escapeBound) {
      reviewState.escapeBound = true;
      doc.addEventListener('keydown', event => {
        if (event.key === 'Escape' && reviewState.open) {
          event.stopPropagation();
          closeReviewDrawer();
        }
      });
    }
    return { drawer, scrim };
  }

  function closeReviewDrawer() {
    reviewState.abort?.abort?.();
    reviewState.abort = null;
    reviewState.open = false;
    const doc = host.document;
    const drawer = doc?.getElementById?.('rv-drawer');
    const scrim = doc?.getElementById?.('rv-drawer-scrim');
    if (drawer) {
      drawer.classList?.remove?.('is-open');
      drawer.hidden = true;
    }
    if (scrim) {
      scrim.classList?.remove?.('is-open');
      scrim.hidden = true;
    }
    const trigger = reviewState.lastTrigger;
    reviewState.lastTrigger = null;
    if (trigger && typeof trigger.focus === 'function') {
      try { trigger.focus(); } catch {}
    }
  }

  function renderReviewItems(listEl, items, helpers, store, reloadFn, onStatusChanged) {
    listEl.replaceChildren();
    if (!items.length) {
      const empty = makeEl('div', 'rv-empty');
      empty.append(
        makeEl('p', 'rv-empty-title', 'ยังไม่มีรายการในหมวดนี้'),
        makeEl('p', 'hint', 'เมื่อมีข้อที่ตอบผิดหรือส่งเข้าคิวทบทวน รายการจะปรากฏที่นี่เพื่อให้คุณบันทึกข้อค้นพบ')
      );
      listEl.append(empty);
      return;
    }

    for (const item of items) {
      const card = makeEl('article', 'rv-item');
      card.dataset.itemId = String(item.id);

      const meta = makeEl('div', 'rv-item-meta');
      const subjKey = normalizeSubjectKey(item.subject);
      const subjMeta = SUBJECT_META[subjKey];
      const subjTag = makeEl('span', 'rv-subj-tag');
      if (subjMeta) {
        const dot = makeEl('span', 'rv-dot');
        dot.style.background = subjMeta.colorVar;
        subjTag.append(dot, makeEl('span', '', subjMeta.name_th));
      } else {
        subjTag.textContent = String(item.subject || 'ทั่วไป');
      }
      meta.append(subjTag);

      const statusLabel = STATUS_OPTIONS.find(o => o.id === item.status)?.label || item.status || 'รอคัดกรอง';
      const statusBadge = makeEl('span', `rv-status-pill is-${item.status || 'inbox'}`, statusLabel);
      meta.append(statusBadge);

      if (Number(item.mistake_count || 0) > 1) {
        meta.append(makeEl('span', 'rv-repeat-pill tabular-num', `พลาดซ้ำ ${formatNumber(item.mistake_count)} ครั้ง`));
      }

      const snap = item.question_snapshot && typeof item.question_snapshot === 'object' ? item.question_snapshot : {};
      const rawTitle = String(snap.title || item.topic || item.chapter || `รายการ #${item.id}`).trim();
      const rawContent = String(snap.content || item.ai_diagnosis || '').trim();
      const excerptText = rawContent.length > 260 ? rawContent.slice(0, 260).trim() + '…' : rawContent;

      const titleEl = makeEl('h3', 'rv-item-title');
      titleEl.innerHTML = renderMathText(rawTitle);

      const bodyWrap = makeEl('div', 'rv-item-body');
      if (excerptText && excerptText !== rawTitle) {
        const excerptEl = makeEl('div', 'rv-item-excerpt');
        excerptEl.innerHTML = renderMathText(excerptText);
        bodyWrap.append(excerptEl);
      }

      const rawTags = Array.isArray(item.error_tag_labels) && item.error_tag_labels.length
        ? item.error_tag_labels
        : (Array.isArray(item.error_tags) ? item.error_tags.map(t => ERROR_TAG_LABELS[t] || t) : []);
      if (rawTags.length) {
        const tagRow = makeEl('div', 'rv-tag-row');
        for (const t of rawTags.slice(0, 5)) {
          tagRow.append(makeEl('span', 'rv-error-tag', String(t)));
        }
        bodyWrap.append(tagRow);
      }

      const editor = makeEl('div', 'rv-editor');
      const noteLabel = makeEl('label', 'rv-note-label', 'โน้ตตกผลึก (สาเหตุ & วิธีป้องกันครั้งหน้า)');
      const noteId = `rv-note-${item.id}`;
      noteLabel.setAttribute('for', noteId);
      const textarea = makeEl('textarea', 'rv-note-input');
      textarea.id = noteId;
      textarea.rows = 2;
      textarea.placeholder = 'จดข้อควรระวัง สูตรที่พลาด หรือหลักคิดสำคัญ...';
      textarea.value = String(item.crystallized_note || '');

      const controls = makeEl('div', 'rv-editor-controls');
      const statusSelect = makeEl('select', 'rv-status-select');
      statusSelect.setAttribute('aria-label', 'สถานะรายการทบทวน');
      for (const opt of STATUS_OPTIONS) {
        const optEl = makeEl('option', '', opt.label);
        optEl.value = opt.id;
        if (opt.id === item.status) optEl.selected = true;
        statusSelect.append(optEl);
      }
      if (!STATUS_OPTIONS.some(o => o.id === item.status)) {
        statusSelect.value = 'inbox';
      }

      const saveBtn = makeEl('button', 'primary rv-save-btn', 'บันทึกโน้ต');
      saveBtn.type = 'button';
      const feedback = makeEl('span', 'rv-save-feedback');
      feedback.setAttribute('role', 'status');

      saveBtn.addEventListener('click', async () => {
        const nextNote = textarea.value;
        const nextStatus = statusSelect.value;
        saveBtn.disabled = true;
        feedback.textContent = 'กำลังบันทึก…';
        feedback.classList?.remove?.('is-error');
        try {
          const prevStatus = item.status;
          await callApi(helpers, `/crystallization/${encodeURIComponent(item.id)}`, buildReqOpts(helpers, 'PATCH', {
            crystallized_note: nextNote,
            status: nextStatus
          }));
          item.crystallized_note = nextNote;
          item.status = nextStatus;
          statusBadge.className = `rv-status-pill is-${nextStatus}`;
          statusBadge.textContent = STATUS_OPTIONS.find(o => o.id === nextStatus)?.label || nextStatus;
          feedback.textContent = 'บันทึกแล้ว';
          if (prevStatus !== nextStatus && typeof onStatusChanged === 'function') {
            onStatusChanged(prevStatus, nextStatus);
          }
          host.window?.dispatchEvent?.(new Event('stem:crystallization-changed'));
          store?.actions?.refreshSummary?.().catch?.(() => {});
          if (reviewState.filter && reviewState.filter !== nextStatus) {
            reloadFn();
          }
        } catch (err) {
          feedback.textContent = getErrorMessage(helpers, err);
          feedback.classList?.add?.('is-error');
        } finally {
          saveBtn.disabled = false;
        }
      });

      controls.append(statusSelect, saveBtn, feedback);
      editor.append(noteLabel, textarea, controls);

      card.append(meta, titleEl, bodyWrap, editor);
      listEl.append(card);
    }
  }

  function openReviewDrawer(opts = {}) {
    const store = opts.store || reviewState.store || host.StemStore;
    const helpers = {
      api: opts.api || reviewState.helpers?.api,
      requestOptions: opts.requestOptions || reviewState.helpers?.requestOptions,
      message: opts.message || reviewState.helpers?.message,
      startPractice: opts.startPractice || reviewState.helpers?.startPractice,
      store
    };
    reviewState.helpers = helpers;
    reviewState.store = store;
    reviewState.filter = opts.status || '';
    reviewState.lastTrigger = opts.trigger || host.document?.activeElement || null;

    const { drawer, scrim } = ensureReviewShell();
    drawer.replaceChildren();

    const head = makeEl('header', 'rv-head');
    const headTitle = makeEl('div', 'rv-head-title');
    headTitle.append(makeEl('h2', '', 'ศูนย์ตกผลึก & ซ่อมจุดอ่อน'));
    const extLink = makeEl('a', 'rv-ext-link', 'เปิดฉบับเต็มบน 3PMock ↗');
    extLink.href = CRYSTALLIZATION_EXTERNAL_URL;
    extLink.target = '_blank';
    extLink.rel = 'noopener noreferrer';
    headTitle.append(extLink);

    const closeBtn = makeEl('button', 'btn-quiet rv-close-btn');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'ปิดคลังทบทวน');
    closeBtn.innerHTML = iconSvg('x', 16);
    closeBtn.addEventListener('click', () => closeReviewDrawer());
    head.append(headTitle, closeBtn);

    const topBar = makeEl('div', 'rv-topbar');
    const drillBtn = makeEl('button', 'primary rv-drill-btn');
    drillBtn.type = 'button';
    drillBtn.innerHTML = `${iconSvg('zap', 15)}<span>เริ่มฝึกซ่อมจุดพลาด (10 ข้อ)</span>`;
    drillBtn.addEventListener('click', async () => {
      drillBtn.disabled = true;
      try {
        closeReviewDrawer();
        await triggerStartPractice(helpers, {
          error_drill: true,
          subject_id: '',
          chapter_id: '',
          subtopic_id: '',
          collection_id: '',
          count: 10,
          title: 'ซ่อมจุดอ่อน (Error Drill)'
        });
      } finally {
        drillBtn.disabled = false;
      }
    });
    topBar.append(drillBtn);

    const filterRow = makeEl('div', 'rv-filters');
    filterRow.setAttribute('role', 'group');
    filterRow.setAttribute('aria-label', 'กรองสถานะคลังทบทวน');

    const body = makeEl('div', 'rv-body');
    const listEl = makeEl('div', 'rv-list');
    body.append(listEl);

    const filterBtns = new Map();
    let lastCounts = null;
    function updateFilterPressed(summaryCounts = null) {
      if (summaryCounts) lastCounts = { ...summaryCounts };
      for (const f of REVIEW_FILTERS) {
        const btn = filterBtns.get(f.id);
        if (!btn) continue;
        btn.setAttribute('aria-pressed', String(reviewState.filter === f.id));
        if (lastCounts) {
          const n = f.id === '' ? lastCounts.total : lastCounts[f.id];
          if (n != null && Number.isFinite(Number(n))) {
            btn.textContent = `${f.label} (${formatNumber(n)})`;
          }
        }
      }
    }

    function applyStatusCountDelta(prevStatus, nextStatus) {
      if (!lastCounts || prevStatus === nextStatus) return;
      if (prevStatus && Number.isFinite(Number(lastCounts[prevStatus]))) {
        lastCounts[prevStatus] = Math.max(0, Number(lastCounts[prevStatus]) - 1);
      }
      if (nextStatus && Object.hasOwn(lastCounts, nextStatus) && Number.isFinite(Number(lastCounts[nextStatus]))) {
        lastCounts[nextStatus] = Number(lastCounts[nextStatus]) + 1;
      }
      updateFilterPressed();
    }

    async function loadHub() {
      reviewState.abort?.abort?.();
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      reviewState.abort = ctrl;
      updateFilterPressed();
      listEl.replaceChildren(makeEl('p', 'rv-loading hint', 'กำลังโหลดรายการทบทวน…'));
      const qs = new URLSearchParams({ limit: '25' });
      if (reviewState.filter) qs.set('status', reviewState.filter);
      try {
        const res = await callApi(helpers, `/crystallization/hub?${qs.toString()}`, ctrl ? { signal: ctrl.signal } : undefined);
        if (ctrl?.signal?.aborted || !reviewState.open) return;
        updateFilterPressed(res?.summary || null);
        renderReviewItems(
          listEl,
          Array.isArray(res?.items) ? res.items : [],
          helpers,
          store,
          loadHub,
          applyStatusCountDelta
        );
      } catch (err) {
        if (err?.name === 'AbortError' || ctrl?.signal?.aborted) return;
        const errBox = makeEl('div', 'rv-error');
        errBox.append(makeEl('p', '', getErrorMessage(helpers, err)));
        const retryBtn = makeEl('button', '', 'ลองใหม่');
        retryBtn.type = 'button';
        retryBtn.addEventListener('click', loadHub);
        errBox.append(retryBtn);
        listEl.replaceChildren(errBox);
      }
    }

    for (const f of REVIEW_FILTERS) {
      const btn = makeEl('button', 'chip-btn rv-filter-chip', f.label);
      btn.type = 'button';
      btn.dataset.status = f.id;
      btn.setAttribute('aria-pressed', String(reviewState.filter === f.id));
      btn.addEventListener('click', () => {
        reviewState.filter = f.id;
        loadHub();
      });
      filterBtns.set(f.id, btn);
      filterRow.append(btn);
    }

    drawer.append(head, topBar, filterRow, body);
    drawer.hidden = false;
    scrim.hidden = false;
    reviewState.open = true;

    const raf = host.requestAnimationFrame || (fn => fn());
    raf(() => {
      drawer.classList?.add?.('is-open');
      scrim.classList?.add?.('is-open');
      try { closeBtn.focus(); } catch {}
    });

    loadHub();
    return { close: closeReviewDrawer, reload: loadHub };
  }

  // =========================================================================
  // Main Learn & Review Hub Mount
  // =========================================================================
  function mount(container, storeOrCtx, maybeHelpers) {
    const isStore = Boolean(storeOrCtx && typeof storeOrCtx.subscribe === 'function' && storeOrCtx.state);
    const store = isStore ? storeOrCtx : (storeOrCtx?.store || host.StemStore);
    const helpers = {
      ...(isStore ? {} : (storeOrCtx || {})),
      ...(maybeHelpers || {}),
      store
    };

    const expanded = new Set();
    let initializedExpand = false;
    let greetingRevealed = false;
    let lastSignature = '';
    let unmounted = false;

    function getActiveExpandSubject() {
      return String(store?.state?.route?.params?.expand_subject || '').trim();
    }

    function ensureInitialExpansion() {
      const targetSubj = getActiveExpandSubject();
      if (targetSubj && SUBJECT_META[targetSubj]) {
        expanded.add(targetSubj);
        initializedExpand = true;
      } else if (!initializedExpand) {
        expanded.add('math');
        initializedExpand = true;
      }
    }

    function render() {
      if (unmounted || !container) return;
      if (container.isConnected === false) return;

      const summary = store?.state?.summary || null;
      const expandSubject = getActiveExpandSubject();
      if (expandSubject && SUBJECT_META[expandSubject]) {
        expanded.add(expandSubject);
      }
      ensureInitialExpansion();

      const sig = buildSummarySignature(summary, expandSubject);
      if (sig === lastSignature && container.childNodes?.length) return;
      lastSignature = sig;

      const rootEl = makeEl('div', 'lh-root');

      // ----- Top Action Row (2 Hero Cards) -----
      const heroRow = makeEl('div', 'lh-hero-row');

      // Hero 1: ทำต่อจากล่าสุด
      const resumeCard = makeEl('section', 'lh-hero-card lh-resume-card');
      const resumeEyebrow = makeEl('div', 'lh-card-eyebrow');
      resumeEyebrow.innerHTML = `${iconSvg('compass', 15)}<span>ทำต่อจากล่าสุด</span>`;
      resumeCard.append(resumeEyebrow);

      const resumeData = summary?.resume || null;
      const shouldRevealGreeting = Boolean(summary && !greetingRevealed && typeof host.CalmKinetic?.revealWords === 'function');
      if (resumeData) {
        const resumeTitleText = getResumeHeadline(resumeData);
        const resumeTitleEl = makeEl('h2', 'lh-hero-title', resumeTitleText);
        if (shouldRevealGreeting) {
          greetingRevealed = true;
          host.CalmKinetic.revealWords(resumeTitleEl, resumeTitleText, { staggerMs: 48 });
        }
        resumeCard.append(
          resumeTitleEl,
          makeEl('p', 'lh-hero-sub', getResumeSubtitle(resumeData))
        );
        const resumeActions = makeEl('div', 'lh-hero-actions');
        const resumeBtn = makeEl('button', 'primary lh-resume-btn calm-btn-press', 'ทำต่อ');
        resumeBtn.type = 'button';
        resumeBtn.addEventListener('click', async () => {
          resumeBtn.disabled = true;
          try {
            if (typeof helpers.resume === 'function') {
              await helpers.resume();
            } else if (typeof host.StemStudyHome?.resume === 'function') {
              await host.StemStudyHome.resume();
            } else if (resumeData.kind === 'lab' && resumeData.chapter_id) {
              triggerNavigate(helpers, store, 'labs', {
                subject_id: resumeData.subject_id || '',
                chapter_id: resumeData.chapter_id,
                lab_id: resumeData.id || ''
              });
            } else if (resumeData.chapter_id) {
              triggerNavigate(helpers, store, 'practice', {
                subject_id: resumeData.subject_id || '',
                chapter_id: resumeData.chapter_id,
                question_id: resumeData.kind === 'question' ? (resumeData.id || '') : ''
              });
            } else {
              triggerNavigate(helpers, store, 'practice', {});
            }
          } catch (err) {
            host.StemStudyHome?.toast?.(getErrorMessage(helpers, err));
          } finally {
            resumeBtn.disabled = false;
          }
        });
        resumeActions.append(resumeBtn);
        resumeCard.append(resumeActions);
      } else {
        const emptyTitleText = 'เริ่มบทแรกเพื่อบันทึกความคืบหน้าอัตโนมัติ';
        const emptyTitleEl = makeEl('h2', 'lh-hero-title lh-is-empty', emptyTitleText);
        if (shouldRevealGreeting) {
          greetingRevealed = true;
          host.CalmKinetic.revealWords(emptyTitleEl, emptyTitleText, { staggerMs: 48 });
        }
        resumeCard.append(
          emptyTitleEl,
          makeEl('p', 'lh-hero-sub', 'เลือกบทเรียนด้านล่างเพื่อฝึกโจทย์ เล่น Lab หรืออ่านโน้ตสรุป')
        );
        const resumeActions = makeEl('div', 'lh-hero-actions');
        const pickBtn = makeEl('button', 'primary lh-pick-btn calm-btn-press', 'เลือกบทเรียน');
        pickBtn.type = 'button';
        pickBtn.addEventListener('click', () => {
          expanded.add('math');
          const panel = rootEl.querySelector('#lh-panel-math');
          const trigger = rootEl.querySelector('[data-lh-trigger="math"]');
          if (panel) panel.hidden = false;
          if (trigger) trigger.setAttribute('aria-expanded', 'true');
          const tracks = rootEl.querySelector('#lh-tracks');
          const reduced = host.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
          tracks?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        });
        resumeActions.append(pickBtn);
        resumeCard.append(resumeActions);
      }

      // Hero 2: ซ่อมจุดอ่อน (Review Due · N)
      const rq = readReviewQueue(summary);
      const dailyGoal = Math.min(5, rq.dueTotal);
      const reviewCard = makeEl('section', 'lh-hero-card lh-review-card');
      const reviewEyebrow = makeEl('div', 'lh-card-eyebrow');
      reviewEyebrow.innerHTML = `${iconSvg('checkCircle', 15)}<span>ซ่อมจุดอ่อน (Review Due · <span class="tabular-num">${escapeHtml(summary ? formatNumber(rq.dueTotal) : '–')}</span>)</span>`;
      reviewCard.append(reviewEyebrow);

      const backlogCls = summary
        ? (rq.dueTotal > 0 ? 'lh-calm-backlog is-gentle tabular-num' : 'lh-calm-backlog is-clear tabular-num')
        : 'lh-calm-backlog tabular-num';
      const breakdown = makeEl('p', backlogCls,
        summary
          ? (rq.dueTotal > 0
            ? `รอคัดกรอง ${formatNumber(rq.inbox)} · กำลังทบทวน ${formatNumber(rq.reviewing)} · ทั้งหมดในคิว ${formatNumber(rq.dueTotal)} รายการ`
            : `รอคัดกรอง ${formatNumber(rq.inbox)} · กำลังทบทวน ${formatNumber(rq.reviewing)}`)
          : 'กำลังโหลดคิวทบทวน…'
      );
      const reviewHeadline = makeEl('h2', 'lh-hero-title tabular-num',
        summary
          ? (rq.dueTotal > 0 ? `เป้าหมายวันนี้: ${formatNumber(dailyGoal)} ข้อ` : 'วันนี้ทบทวนครบแล้ว พักได้อย่างสบายใจ')
          : 'กำลังตรวจสอบคลังทบทวน'
      );
      reviewCard.append(reviewHeadline, breakdown);

      // Subtle subject chips when by_subject has counts
      const chipEntries = Object.entries(rq.bySubject)
        .filter(([, count]) => Number(count) > 0)
        .sort((a, b) => Number(b[1]) - Number(a[1]));
      if (chipEntries.length) {
        const chipRow = makeEl('div', 'lh-review-chips');
        for (const [rawKey, count] of chipEntries.slice(0, 4)) {
          const norm = normalizeSubjectKey(rawKey);
          const meta = SUBJECT_META[norm];
          const chip = makeEl('span', 'lh-review-chip tabular-num');
          const dot = makeEl('span', 'rv-dot');
          dot.style.background = meta ? meta.colorVar : 'var(--muted)';
          chip.append(dot, makeEl('span', '', `${meta ? meta.name_th : rawKey} ${formatNumber(count)}`));
          chipRow.append(chip);
        }
        reviewCard.append(chipRow);
      }

      const reviewActions = makeEl('div', 'lh-hero-actions');
      const openDrawerBtn = makeEl('button', rq.dueTotal > 0 ? 'primary lh-open-review calm-btn-press' : 'lh-open-review calm-btn-press', 'เปิดคลังทบทวน');
      openDrawerBtn.type = 'button';
      openDrawerBtn.addEventListener('click', () => {
        openReviewDrawer({
          store,
          api: helpers.api,
          requestOptions: helpers.requestOptions,
          message: helpers.message,
          startPractice: helpers.startPractice,
          trigger: openDrawerBtn
        });
      });
      reviewActions.append(openDrawerBtn);

      if (rq.dueTotal > 0) {
        const drillBtn = makeEl('button', 'lh-error-drill-btn calm-btn-press', 'ซ่อมจุดพลาด 10 ข้อ');
        drillBtn.type = 'button';
        drillBtn.addEventListener('click', async () => {
          drillBtn.disabled = true;
          try {
            await triggerStartPractice(helpers, {
              error_drill: true,
              subject_id: '',
              chapter_id: '',
              subtopic_id: '',
              collection_id: '',
              count: 10,
              title: 'ซ่อมจุดอ่อน (Error Drill)'
            });
          } finally {
            drillBtn.disabled = false;
          }
        });
        reviewActions.append(drillBtn);
      }

      const applyLink = makeEl('a', 'lh-apply-link');
      applyLink.href = APPLY_ERROR_RERUN_URL;
      applyLink.target = '_blank';
      applyLink.rel = 'noopener noreferrer';
      applyLink.append(makeEl('span', '', 'ฝึก Error Rerun ใน 3PApply'));
      const extIcon = makeExternalIcon();
      if (extIcon) applyLink.append(extIcon);
      reviewActions.append(applyLink);

      reviewCard.append(reviewActions);

      heroRow.append(resumeCard, reviewCard);

      // ----- Expandable 4-Subject STEM Tracks -----
      const tracksSection = makeEl('section', 'lh-tracks-section');
      tracksSection.id = 'lh-tracks';
      tracksSection.setAttribute('aria-label', 'เส้นทางการเรียนรู้ 4 รายวิชา STEM');

      const tracksHead = makeEl('div', 'lh-tracks-head');
      tracksHead.append(makeEl('h2', 'lh-section-title', 'รายวิชา STEM หลัก'));

      const pills = makeEl('div', 'lh-truth-pills');
      const curatedQ = summary?.pools?.curated_questions;
      const readyLabs = summary?.labs?.stem_ready_total;
      const curatedCols = summary?.collections?.curated_stem_count;
      const pillData = [
        `โจทย์พร้อมฝึก ${curatedQ != null ? formatNumber(curatedQ) : '–'} ข้อ`,
        `Lab พร้อมเล่น ${readyLabs != null ? formatNumber(readyLabs) : '–'} รายการ`,
        `ชุดข้อสอบ 3PMock ${curatedCols != null ? formatNumber(curatedCols) : '–'} ชุด`
      ];
      for (const label of pillData) {
        pills.append(makeEl('span', 'lh-truth-pill tabular-num', label));
      }
      tracksHead.append(pills);
      tracksSection.append(tracksHead);

      const tracksList = makeEl('div', 'lh-tracks-list');
      const summarySubjects = Array.isArray(summary?.subjects) ? summary.subjects : [];

      for (const def of STEM_SUBJECTS) {
        const subj = summarySubjects.find(s => s.id === def.id) || {
          id: def.id,
          name_th: def.name_th,
          curated_questions: null,
          ready_labs: null,
          bkt_mastery_pct: null,
          review_due: 0,
          chapters: []
        };
        const isExpanded = expanded.has(def.id);
        const track = makeEl('article', `lh-track is-${def.id}`);
        track.dataset.subjectId = def.id;

        const trigger = makeEl('button', 'lh-track-trigger');
        trigger.type = 'button';
        trigger.dataset.lhTrigger = def.id;
        trigger.setAttribute('aria-expanded', String(isExpanded));
        trigger.setAttribute('aria-controls', `lh-panel-${def.id}`);

        const left = makeEl('div', 'lh-track-left');
        const iconBadge = makeEl('span', 'lh-track-icon');
        iconBadge.style.color = def.colorVar;
        iconBadge.innerHTML = iconSvg(def.icon, 18);
        const nameWrap = makeEl('div', 'lh-track-name-wrap');
        nameWrap.append(makeEl('span', 'lh-track-name', subj.name_th || def.name_th));
        const qText = subj.curated_questions != null ? `${formatNumber(subj.curated_questions)} ข้อ` : '– ข้อ';
        const lText = subj.ready_labs != null ? `${formatNumber(subj.ready_labs)} Lab` : '– Lab';
        nameWrap.append(makeEl('span', 'lh-track-counts tabular-num', `${qText} · ${lText}`));
        left.append(iconBadge, nameWrap);

        const right = makeEl('div', 'lh-track-right');
        if (Number(subj.review_due || 0) > 0) {
          right.append(makeEl('span', 'lh-due-pill tabular-num', `ทบทวน ${formatNumber(subj.review_due)}`));
        }

        const mastery = getMasteryDisplay(subj.bkt_mastery_pct);
        const masteryWrap = makeEl('div', 'lh-mastery');
        const barTrack = makeEl('div', 'lh-mastery-bar');
        barTrack.setAttribute('role', 'progressbar');
        barTrack.setAttribute('aria-label', `ความแม่นยำ BKT ${subj.name_th || def.name_th}`);
        if (mastery.started) {
          barTrack.setAttribute('aria-valuenow', String(mastery.pct));
          barTrack.setAttribute('aria-valuemin', '0');
          barTrack.setAttribute('aria-valuemax', '100');
        } else {
          barTrack.setAttribute('aria-valuetext', 'ยังไม่เริ่ม');
        }
        const barFill = makeEl('div', 'lh-mastery-fill');
        barFill.style.background = def.colorVar;
        barFill.style.width = mastery.started ? `${mastery.pct}%` : '0%';
        barTrack.append(barFill);

        const masteryLabel = makeEl('span', `lh-mastery-label tabular-num${mastery.started ? '' : ' is-unstarted'}`, mastery.label);
        masteryWrap.append(barTrack, masteryLabel);

        const chevron = makeEl('span', 'lh-track-chevron');
        chevron.innerHTML = iconSvg('chevronRight', 16);

        right.append(masteryWrap, chevron);
        trigger.append(left, right);

        const panel = makeEl('div', 'lh-track-panel');
        panel.id = `lh-panel-${def.id}`;
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', `บทเรียน${subj.name_th || def.name_th}`);
        panel.hidden = !isExpanded;

        trigger.addEventListener('click', () => {
          const next = !expanded.has(def.id);
          if (next) expanded.add(def.id);
          else expanded.delete(def.id);
          trigger.setAttribute('aria-expanded', String(next));
          panel.hidden = !next;
        });

        const chapters = Array.isArray(subj.chapters) ? subj.chapters : [];
        if (!chapters.length) {
          panel.append(makeEl('p', 'lh-track-empty hint',
            summary ? 'ยังไม่มีบทเรียนในรายวิชานี้' : 'กำลังโหลดรายชื่อบทเรียน…'
          ));
        } else {
          const chList = makeEl('div', 'lh-chapter-list');
          for (const ch of chapters) {
            const row = makeEl('div', 'lh-chapter-row');
            row.dataset.chapterId = ch.id;

            const info = makeEl('div', 'lh-chapter-info');
            const titleLine = makeEl('div', 'lh-chapter-title-line');
            titleLine.append(makeEl('span', 'lh-chapter-name', ch.name_th || ch.id));
            if (Number(ch.review_due || 0) > 0) {
              titleLine.append(makeEl('span', 'lh-due-pill is-compact tabular-num', `ทบทวน ${formatNumber(ch.review_due)}`));
            }

            const chMastery = getMasteryDisplay(ch.bkt_mastery_pct);
            const subLine = makeEl('div', 'lh-chapter-meta');
            const chBar = makeEl('span', 'lh-chapter-bar');
            const chFill = makeEl('span', 'lh-chapter-bar-fill');
            chFill.style.background = def.colorVar;
            chFill.style.width = chMastery.started ? `${chMastery.pct}%` : '0%';
            chBar.append(chFill);
            subLine.append(
              chBar,
              makeEl('span', `lh-chapter-mastery tabular-num${chMastery.started ? '' : ' is-unstarted'}`, chMastery.label),
              makeEl('span', 'lh-chapter-counts tabular-num',
                `${formatNumber(ch.curated_questions ?? 0)} ข้อ · ${formatNumber(ch.ready_labs ?? 0)} Lab`
              )
            );
            info.append(titleLine, subLine);

            const actions = makeEl('div', 'lh-chapter-actions');
            const practiceBtn = makeEl('button', 'primary lh-ch-btn', 'ฝึก 10 ข้อ');
            practiceBtn.type = 'button';
            practiceBtn.addEventListener('click', async () => {
              practiceBtn.disabled = true;
              try {
                await triggerStartPractice(helpers, {
                  subject_id: def.id,
                  chapter_id: ch.id,
                  subtopic_id: '',
                  collection_id: '',
                  count: 10,
                  title: `${subj.name_th || def.name_th} · ${ch.name_th || ch.id}`
                });
              } finally {
                practiceBtn.disabled = false;
              }
            });

            const labBtn = makeEl('button', 'lh-ch-btn', 'Lab');
            labBtn.type = 'button';
            labBtn.addEventListener('click', () => {
              triggerNavigate(helpers, store, 'labs', { subject_id: def.id, chapter_id: ch.id });
            });

            const noteBtn = makeEl('button', 'lh-ch-btn', 'โน้ต');
            noteBtn.type = 'button';
            noteBtn.addEventListener('click', () => openChapterNotesDialog(subj, ch, helpers, store));

            actions.append(practiceBtn, labBtn, noteBtn);
            row.append(info, actions);
            chList.append(row);
          }
          panel.append(chList);
        }

        track.append(trigger, panel);
        tracksList.append(track);
      }

      tracksSection.append(tracksList);

      rootEl.append(heroRow, tracksSection);

      // ----- Subtle Secondary Archive Footer Strip -----
      const archiveTotal = Number(summary?.pools?.archive_en_total || 0);
      const archivePromoted = Number(summary?.pools?.archive_en_promoted || 0);
      const otherCollections = Number(summary?.collections?.curated_other_count || 0);
      if (archiveTotal > 0 || otherCollections > 0) {
        const footer = makeEl('footer', 'lh-archive-strip');
        const infoGroup = makeEl('div', 'lh-archive-info');
        if (archiveTotal > 0) {
          infoGroup.append(
            makeEl('span', 'lh-archive-text tabular-num',
              `คลังโจทย์กลาง EN: ${formatNumber(archiveTotal)} ข้อ (โปรโมตแล้ว ${formatNumber(archivePromoted)} ข้อ)`
            )
          );
        }
        if (otherCollections > 0) {
          infoGroup.append(
            makeEl('span', 'lh-archive-sub tabular-num',
              `ชุดข้อสอบนอกกลุ่ม STEM: ${formatNumber(otherCollections)} ชุด`
            )
          );
        }
        footer.append(infoGroup);
        if (archiveTotal > 0) {
          const searchArchBtn = makeEl('button', 'btn-quiet lh-archive-btn', 'ค้นหาคลัง EN');
          searchArchBtn.type = 'button';
          searchArchBtn.addEventListener('click', () => {
            triggerNavigate(helpers, store, 'practice', { subview: 'archive' });
          });
          footer.append(searchArchBtn);
        }
        rootEl.append(footer);
      }

      container.replaceChildren(rootEl);
    }

    const unsubscribe = typeof store?.subscribe === 'function'
      ? store.subscribe(() => render())
      : () => {};

    render();

    return {
      unmount() {
        unmounted = true;
        try { unsubscribe(); } catch {}
      },
      refresh: render
    };
  }

  return {
    mount,
    openReviewDrawer,
    closeReviewDrawer,
    STEM_SUBJECTS,
    CRYSTALLIZATION_EXTERNAL_URL,
    readReviewQueue,
    getMasteryDisplay,
    getResumeHeadline,
    escapeHtml
  };
});
