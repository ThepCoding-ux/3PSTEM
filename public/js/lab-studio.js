/* vNext Clean Lab Studio: Unified Catalog, Scope Toggle & Split-Pane Stage (zero-build Vanilla JS) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.StemLabStudio = factory(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (host) {
  const CORE_STEM_IDS = new Set(['math', 'physics', 'chemistry', 'biology']);

  const SUBJECT_META = {
    math: { name: 'คณิตศาสตร์', color: 'var(--sub-math, #60a5fa)' },
    physics: { name: 'ฟิสิกส์', color: 'var(--sub-physics, #2dd4bf)' },
    chemistry: { name: 'เคมี', color: 'var(--sub-chemistry, #f59e0b)' },
    biology: { name: 'ชีววิทยา', color: 'var(--sub-biology, #34d399)' }
  };

  const RENDERER_BADGE = {
    threejs: '3D',
    '3d': '3D',
    surface_3d: '3D',
    mol3d_asset: '3D',
    anatomy_glb: '3D',
    circuit_sim: 'Circuit',
    graph_2d: '2D Graph',
    function_plot: '2D Graph',
    chem_lab: 'Chem',
    phet: 'PhET',
    geogebra: 'GeoGebra',
    desmos: 'Desmos',
    interactive_html: 'Widget',
    pathway_canvas: 'Pathway',
    cytoscape_pathway: 'Pathway',
    jsxgraph: 'JSXGraph',
    jsxgraph_v2: 'JSXGraph',
    mermaid: 'Mermaid',
    optics_wave: 'Optics',
    svg: 'SVG',
    sandbox_html: 'Widget', '2d_problem_lab': '2D Lab', glb_atlas_3d: '3D', molecular_3d: '3D', zoomable_chart: 'Chart', interactive_tool: 'Widget', host_audio: 'Audio'
  };

  const RENDERER_FILTER_ORDER = [
    '3D', 'Circuit', '2D Graph', 'Chem', 'PhET', 'GeoGebra', 'Optics', 'Pathway', 'JSXGraph', 'Mermaid', 'Widget', 'SVG'
  ];

  function isCoreStemSubject(subjectId) {
    return CORE_STEM_IDS.has(String(subjectId || '').trim().toLowerCase());
  }

  function rendererBadge(renderer) {
    const key = String(renderer || '').trim().toLowerCase();
    if (!key || key === 'image') return 'Widget';
    return RENDERER_BADGE[key] || key;
  }

  function isAllowedCatalogItem(item) {
    if (!item || typeof item !== 'object') return false;
    const renderer = String(item.renderer || '').trim().toLowerCase();
    const visibility = String(item.visibility || '').trim().toLowerCase();
    if (renderer === 'image') return false;
    if (visibility === 'solution_only') return false;
    return true;
  }

  function sanitizeText(raw, fallback = '') {
    let text = String(raw ?? '').trim();
    if (!text) return fallback;
    // Strip UUIDs (with or without surrounding brackets/separators)
    text = text.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ' ');
    // Strip raw file extensions (.pdf, .md)
    text = text.replace(/\.(?:pdf|md)\b/gi, ' ');
    // Strip ASCII/unicode arrows commonly leaked from Obsidian paths
    text = text.replace(/\s*(?:->|-->|=>|→|⟶)\s*/g, ' ');
    // Strip hashtag tokens (e.g. #physics #tag-1) while preserving numeric question refs (e.g. ข้อ #12)
    text = text.replace(/(^|\s)#(?!\d+\b)[a-zA-Z0-9_\u0E00-\u0E7F-]+/g, '$1');
    // Collapse whitespace and trim stray edge punctuation
    text = text.replace(/\s+/g, ' ').replace(/^[\s\-–—·:,;|/]+|[\s\-–—·:,;|/]+$/g, '').trim();
    return text || fallback;
  }

  function iconSvg(name, size = 15, cls = '') {
    return host.StemIcons?.svg ? host.StemIcons.svg(name, size, cls) : '';
  }

  function makeEl(tag, cls = '', text = '') {
    const el = host.document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== '') el.textContent = text;
    return el;
  }

  function subjectLabel(subjectId, taxonomy) {
    const id = String(subjectId || '').toLowerCase();
    if (SUBJECT_META[id]) return SUBJECT_META[id].name;
    const taxMatch = taxonomy?.subjects?.find(s => String(s.id || '').toLowerCase() === id);
    if (taxMatch?.name_th) return sanitizeText(taxMatch.name_th, id);
    return host.StemFlagshipTools?.SUBJECT_LABELS?.[id] || id || 'ทั่วไป';
  }

  function subjectColor(subjectId, taxonomy) {
    const id = String(subjectId || '').toLowerCase();
    if (SUBJECT_META[id]) return SUBJECT_META[id].color;
    const taxMatch = taxonomy?.subjects?.find(s => String(s.id || '').toLowerCase() === id);
    if (taxMatch?.color && /^#[0-9a-f]{3,8}$/i.test(taxMatch.color)) return taxMatch.color;
    return 'var(--muted, #838c9e)';
  }

  function chapterLabel(chapterId, taxonomy) {
    if (!chapterId) return '';
    for (const sub of taxonomy?.subjects || []) {
      const ch = (sub.chapters || []).find(c => c.id === chapterId);
      if (ch?.name_th) return sanitizeText(ch.name_th, chapterId);
    }
    return sanitizeText(chapterId, '');
  }

  function normalizeStarterItem(item) {
    const rawTitle = item.spec?.title || item.question_title || item.title || item.id;
    const rawDesc = item.summary_th || (item.question_title && item.spec?.title ? item.question_title : (item.spec?.caption || item.spec?.instructions || item.description || ''));
    return {
      id: String(item.id),
      source: item.buildSpec || item.hostModule ? 'flagship' : 'starter',
      subject_id: String(item.subject_id || '').toLowerCase(),
      chapter_id: item.chapter_id || '',
      renderer: String(item.renderer || 'interactive_html').toLowerCase(),
      badge: rendererBadge(item.hostModule ? 'host_audio' : item.renderer || 'interactive_html'),
      title: sanitizeText(rawTitle, rendererBadge(item.renderer)),
      description: sanitizeText(rawDesc, 'ห้องทดลองมาตรฐานพร้อมโต้ตอบทันที'),
      is_core_stem: isCoreStemSubject(item.subject_id),
      spec: item.spec || { title: rawTitle },
      raw: item
    };
  }

  function normalizeDbItem(item) {
    const subj = String(item.subject_id || '').toLowerCase();
    const rawTitle = item.display_title || item.title || item.spec?.title || item.lab_code || item.renderer || 'Interactive Lab';
    const rawDesc = item.description || item.spec?.summary || item.spec?.caption || item.chapter_title || item.subject_title || '';
    return {
      id: String(item.id || ('db:' + item.db_id)),
      db_id: item.db_id,
      source: item.source || 'diagram',
      subject_id: subj,
      chapter_id: item.chapter_id || '',
      renderer: String(item.renderer || 'interactive_html').toLowerCase(),
      badge: rendererBadge(item.renderer),
      title: sanitizeText(rawTitle, rendererBadge(item.renderer) + ' Lab'),
      description: sanitizeText(rawDesc, item.chapter_id ? 'ห้องทดลองเชื่อมโยงกับบทเรียนในคลัง' : 'ห้องทดลองโต้ตอบจากคลัง 3PSTEM'),
      is_core_stem: typeof item.is_core_stem === 'boolean' ? item.is_core_stem : isCoreStemSubject(subj),
      spec: item.spec || { title: rawTitle },
      raw: item
    };
  }

  // Server catalog is authoritative when available (including hidden prebuild preferences).
  // Local executable specs are joined by stable manifest ID, never synthesized from metadata.
  function mergeCatalog({ starterLabs = [], flagshipTools = [], dbItems = null, scope = 'stem' } = {}) {
    const local = new Map([...starterLabs, ...flagshipTools].map(item => [String(item.id), item]));
    const byId = new Map();
    const rows = dbItems === null ? [...local.values()].map(item => ({
      ...item, source: flagshipTools.includes(item) ? 'flagship' : 'starter'
    })) : dbItems;
    for (const row of rows) {
      if (row?.id == null || !isAllowedCatalogItem(row)) continue;
      let norm;
      if (['starter', 'flagship', 'builtin'].includes(row.source)) {
        const executable = local.get(String(row.id));
        if (!executable) continue;
        norm = normalizeStarterItem(executable);
        norm.source = row.source === 'builtin' ? norm.source : row.source;
        norm.title = sanitizeText(row.display_title || row.title, norm.title);
        if (norm.source === 'flagship') norm.renderer = row.renderer || 'sandbox_html';
        norm.is_core_stem = row.is_core_stem ?? norm.is_core_stem;
      } else {
        norm = normalizeDbItem(row);
      }
      if (scope === 'stem' && !norm.is_core_stem) continue;
      // Resource IDs and diagram IDs occupy independent namespaces.
      const key = norm.source + ':' + norm.id;
      if (!byId.has(key)) byId.set(key, norm);
    }
    return [...byId.values()];
  }

  function computeKpis(_store, items) {
    return {
      readyTotal: items.length,
      builtinCount: items.filter(i => i.source === 'starter').length,
      flagshipCount: items.filter(i => i.source === 'flagship').length,
      dbCount: items.filter(i => !['starter', 'flagship'].includes(i.source)).length
    };
  }

  function normalizeMountArgs(storeOrOpts, maybeHelpers) {
    if (storeOrOpts && typeof storeOrOpts === 'object' && ('state' in storeOrOpts || 'actions' in storeOrOpts || 'subscribe' in storeOrOpts)) {
      return { store: storeOrOpts, helpers: maybeHelpers || {} };
    }
    const opts = storeOrOpts && typeof storeOrOpts === 'object' ? storeOrOpts : {};
    const { store, ...rest } = opts;
    return { store: store || host.StemStore || null, helpers: { ...rest, ...(maybeHelpers || {}) } };
  }

  function defaultFetchCatalog(scope, helpers, signal) {
    const route = `/labs/catalog?scope=${encodeURIComponent(scope)}`;
    if (typeof helpers.api === 'function') {
      return helpers.api(route, signal ? { signal } : undefined);
    }
    return host.fetch('/bff' + route, signal ? { signal } : undefined).then(async res => {
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, data });
      }
      return res.json();
    });
  }

  function resolveIsAdmin(store, helpers) {
    if (typeof helpers.isAdmin === 'boolean') return helpers.isAdmin;
    if (store?.meta && typeof store.meta.isAdmin === 'boolean') return store.meta.isAdmin;
    if (store?.state?.summary?.ai_engine) return Boolean(store.state.summary.ai_engine.is_admin);
    return false;
  }

  function mount(container, storeOrOpts, maybeHelpers) {
    if (!container) return { unmount() {} };
    const { store, helpers } = normalizeMountArgs(storeOrOpts, maybeHelpers);
    const doc = host.document;

    let disposed = false;
    let fetchAbort = null;
    let autoOpenedRequested = false;

    const initialTarget = helpers.target || {};
    let scope = helpers.scope === 'all' ? 'all' : 'stem';
    let subjectFilter = '';
    if (initialTarget.subject_id) {
      const targetSubj = String(initialTarget.subject_id).toLowerCase();
      if (scope === 'all' || isCoreStemSubject(targetSubj)) subjectFilter = targetSubj;
    }
    let chapterFilter = initialTarget.chapter_id ? String(initialTarget.chapter_id) : '';
    let rendererFilter = '';
    let searchQuery = '';
    const requestedLabId = helpers.requestedLabId ? String(helpers.requestedLabId) : '';

    let catalogItems = [];
    let serverDbItems = [];
    let loading = true;
    let catalogError = '';

    // Active fullscreen stage references for deterministic cleanup
    let activeDialog = null;
    let activeLabInstance = null;
    let activeDockedCopilot = null;
    let lastTriggerEl = null;

    const getTaxonomy = () => helpers.taxonomy || store?.state?.taxonomy || null;

    function rebuildCatalog() {
      const starterLabs = host.StemStarterLabs?.LABS || [];
      const flagshipTools = host.StemFlagshipTools?.TOOLS || [];
      catalogItems = mergeCatalog({ starterLabs, flagshipTools, dbItems: serverDbItems, scope });
    }

    function disposeStage() {
      if (activeDockedCopilot) {
        try { activeDockedCopilot.unmount?.(); } catch {}
        activeDockedCopilot = null;
      }
      if (activeLabInstance) {
        try {
          if (typeof activeLabInstance.dispose === 'function') activeLabInstance.dispose();
          else activeLabInstance.destroy?.();
        } catch {}
        activeLabInstance = null;
      }
      if (activeDialog) {
        const dlg = activeDialog;
        activeDialog = null;
        try { host.StemDiagrams?.disposeWithin?.(dlg); } catch {}
        try {
          if (dlg.open && typeof dlg.close === 'function') dlg.close();
        } catch {}
        try { dlg.remove?.(); } catch {}
      }
      if (lastTriggerEl?.focus) {
        const trigger = lastTriggerEl;
        lastTriggerEl = null;
        try { trigger.focus(); } catch {}
      }
    }

    async function openStage(lab, triggerEl = null) {
      if (disposed || !lab) return;
      disposeStage();
      lastTriggerEl = triggerEl || doc.activeElement || null;

      const dialog = makeEl('dialog', 'ls-stage-dialog');
      dialog.setAttribute('aria-label', lab.title);

      const head = makeEl('header', 'ls-stage-head');
      const titleWrap = makeEl('div', 'ls-stage-title-wrap');
      const dot = makeEl('span', 'ls-subject-dot');
      dot.style.background = subjectColor(lab.subject_id, getTaxonomy());
      dot.setAttribute('aria-hidden', 'true');
      const titleEl = makeEl('h2', 'ls-stage-title', lab.title);
      const badgeEl = makeEl('span', 'ls-renderer-pill', lab.badge);
      titleWrap.append(dot, titleEl, badgeEl);
      if (lab.chapter_id) {
        const chText = chapterLabel(lab.chapter_id, getTaxonomy());
        if (chText) titleWrap.append(makeEl('span', 'ls-stage-chapter', chText));
      }

      const actions = makeEl('div', 'ls-stage-actions');
      const copilotToggle = makeEl('button', 'ls-copilot-btn');
      copilotToggle.type = 'button';
      copilotToggle.setAttribute('aria-pressed', 'false');
      copilotToggle.innerHTML = `${iconSvg('bot', 15)}<span>ถาม AI Copilot เกี่ยวกับ Lab นี้</span>`;

      const closeBtn = makeEl('button', 'btn-quiet ls-stage-close');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'ปิดหน้าต่าง Lab');
      closeBtn.innerHTML = `${iconSvg('x', 16)}<span>ปิด</span>`;
      if (lab.chapter_id && helpers.labContext && ['starter', 'diagram'].includes(lab.source)) {
        const context = helpers.labContext({ ...lab.raw, id: lab.id, chapter_id: lab.chapter_id });
        if (context) {
          const practice = makeEl('button', 'btn-quiet', 'ฝึกโจทย์คู่กับ Lab นี้');
          const pdf = makeEl('button', 'btn-quiet', 'เปิดชีท / PDF คู่ขนาน');
          practice.type = pdf.type = 'button';
          practice.addEventListener('click', async () => {
            practice.disabled = true;
            try {
              const launch = await context.practice();
              if (activeDialog === dialog) { disposeStage(); await launch(); }
            } catch (err) { if (activeDialog === dialog) practice.textContent = helpers.message?.(err) || String(err); }
            finally { practice.disabled = false; }
          });
          pdf.addEventListener('click', () => { disposeStage(); context.pdf(); });
          actions.append(practice, pdf);
        }
      }
      actions.append(copilotToggle, closeBtn);
      head.append(titleWrap, actions);

      const body = makeEl('div', 'ls-stage-body');
      const mainPane = makeEl('div', 'ls-stage-main');
      const stageMount = makeEl('div', 'ls-stage-mount');
      mainPane.append(stageMount);

      const copilotPane = makeEl('aside', 'ls-stage-copilot');
      copilotPane.setAttribute('aria-label', 'AI Copilot สำหรับ Lab นี้');
      copilotPane.hidden = true;

      body.append(mainPane, copilotPane);
      dialog.append(head, body);
      doc.body.append(dialog);
      activeDialog = dialog;

      let copilotOpen = false;
      const syncCopilot = nextOpen => {
        copilotOpen = Boolean(nextOpen);
        copilotToggle.setAttribute('aria-pressed', String(copilotOpen));
        body.classList.toggle('is-copilot-open', copilotOpen);
        copilotPane.hidden = !copilotOpen;
        if (copilotOpen) {
          if (!activeDockedCopilot && host.StemCopilot?.mountDocked) {
            activeDockedCopilot = host.StemCopilot.mountDocked(copilotPane, store, {
              lab_id: lab.id,
              subject_id: lab.subject_id || '',
              chapter_id: lab.chapter_id || '',
              questionId: lab.raw.question_id || lab.raw.bindings?.find(b => b.question_id)?.question_id,
              renderer: lab.renderer || '',
              label: lab.title,
              prefillPrompt: `ช่วยอธิบายแนวคิดและสิ่งที่ควรสังเกตใน Lab "${lab.title}"`,
              api: helpers.api,
              requestOptions: helpers.requestOptions,
              message: helpers.message,
              getTaxonomy
            });
          } else if (!host.StemCopilot?.mountDocked) {
            copilotPane.replaceChildren(makeEl('p', 'hint', 'ไม่พบโมดูล AI Copilot'));
          }
        } else if (activeDockedCopilot) {
          try { activeDockedCopilot.unmount?.(); } catch {}
          activeDockedCopilot = null;
        }
      };

      copilotToggle.addEventListener('click', () => syncCopilot(!copilotOpen));
      closeBtn.addEventListener('click', () => {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
        else disposeStage();
      });
      dialog.addEventListener('close', () => {
        if (activeDialog === dialog) disposeStage();
      }, { once: true });
      dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          if (dialog.open && typeof dialog.close === 'function') dialog.close();
          else disposeStage();
        }
      });

      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');

      if (lab.source === 'flagship' || lab.raw?.builtin_3d && lab.renderer === 'interactive_html') {
        host.StemResourceStudio?.launchBuiltinStarter?.(lab.raw, stageMount);
        activeLabInstance = { dispose: () => host.StemResourceStudio?.releaseActiveStage?.() };
      } else if (lab.source === 'resource') {
        let item = lab.raw;
        if (['glb_atlas_3d', 'molecular_3d', 'zoomable_chart', 'procedural_3d'].includes(item.resource_kind)) {
          try {
            const detail = await helpers.api('/registry/' + encodeURIComponent(item.id));
            if (activeDialog !== dialog || disposed) return;
            const resource = detail?.resource || {};
            item = { ...item, annotations: resource.annotations, credit_text: resource.credit_text };
          } catch {}
          if (activeDialog !== dialog || disposed) return;
        }
        if (item.resource_kind === '2d_problem_lab' && host.StemDualLabViewer?.mount) {
          activeLabInstance = host.StemDualLabViewer.mount(stageMount, {
            ...item, solution_unlocked: !item.solution_locked
          }, { showLockBanner: Boolean(item.solution_locked) });
        } else if (host.StemResourceStudio?.launchResourceViewer) {
          host.StemResourceStudio.launchResourceViewer(item, stageMount);
          activeLabInstance = { dispose: () => host.StemResourceStudio?.releaseActiveStage?.() };
        }
      } else if (host.StemDiagrams?.mountRenderer) {
        const spec = lab.spec || { title: lab.title };
        activeLabInstance = host.StemDiagrams.mountRenderer(stageMount, lab.renderer, spec, { inline: true, eager: true });
      }
      if (!stageMount.children.length && !activeLabInstance) stageMount.append(makeEl('p', 'hint', 'ไม่พบตัวแสดงผล Lab นี้'));

    }

    // Build shell structure
    const shell = makeEl('section', 'ls-shell');
    shell.setAttribute('aria-label', 'Lab Studio');

    const header = makeEl('header', 'ls-head');
    const headCopy = makeEl('div', 'ls-head-copy');
    headCopy.append(
      makeEl('h2', 'ls-title', 'Lab Studio'),
      makeEl('p', 'ls-subtitle', 'ห้องทดลองเสมือนและซิมูเลชันพร้อมโต้ตอบสำหรับสายวิทย์-คณิต')
    );

    const headActions = makeEl('div', 'ls-head-actions');
    const scopeGroup = makeEl('div', 'ls-scope-toggle');
    scopeGroup.setAttribute('role', 'group');
    scopeGroup.setAttribute('aria-label', 'ขอบเขตรายวิชา');
    const stemScopeBtn = makeEl('button', 'ls-scope-btn', 'STEM หลัก');
    stemScopeBtn.type = 'button';
    stemScopeBtn.dataset.scope = 'stem';
    const allScopeBtn = makeEl('button', 'ls-scope-btn', 'วิชาอื่นๆ/ทั่วไป');
    allScopeBtn.type = 'button';
    allScopeBtn.dataset.scope = 'all';
    scopeGroup.append(stemScopeBtn, allScopeBtn);
    headActions.append(scopeGroup);

    const manageBtnSlot = makeEl('span', 'ls-manage-slot');
    headActions.append(manageBtnSlot);
    header.append(headCopy, headActions);

    const kpiRow = makeEl('div', 'ls-kpis');
    kpiRow.setAttribute('aria-label', 'สรุปจำนวนห้องทดลอง');

    const filterPanel = makeEl('div', 'ls-filters');
    const searchRow = makeEl('div', 'ls-filter-top');
    const searchWrap = makeEl('div', 'ls-search-wrap');
    const searchIcon = makeEl('span', 'ls-search-icon');
    searchIcon.innerHTML = iconSvg('search', 15);
    const searchInput = makeEl('input', 'ls-search-input');
    searchInput.type = 'search';
    searchInput.placeholder = 'ค้นหาห้องทดลอง เช่น แรง คลื่น โมเลกุล แคลคูลัส...';
    searchInput.setAttribute('aria-label', 'ค้นหาห้องทดลอง');
    searchWrap.append(searchIcon, searchInput);

    const chapterChipSlot = makeEl('div', 'ls-chapter-chip-slot');
    searchRow.append(searchWrap, chapterChipSlot);

    const subjectRow = makeEl('div', 'ls-filter-row');
    subjectRow.setAttribute('role', 'group');
    subjectRow.setAttribute('aria-label', 'กรองตามรายวิชา');

    const rendererRow = makeEl('div', 'ls-filter-row');
    rendererRow.setAttribute('role', 'group');
    rendererRow.setAttribute('aria-label', 'กรองตามประเภทการแสดงผล');

    filterPanel.append(searchRow, subjectRow, rendererRow);

    const errorSlot = makeEl('div', 'ls-error-slot');
    const grid = makeEl('div', 'ls-grid');
    grid.setAttribute('aria-live', 'polite');

    const extra = makeEl('details', 'ls-extra');
    const extraHost = makeEl('div', '');
    extra.append(makeEl('summary', '', 'Resource อื่น / Notion / เพิ่ม Resource'), extraHost);
    extra.addEventListener('toggle', () => {
      if (extra.open && !extraHost.children.length) host.StemResourceStudio?.mount(extraHost, {
        includeBuiltins: false, excludeCatalogResources: true, subject_id: initialTarget.subject_id || '',
        chapter_id: initialTarget.chapter_id || '', isAdmin: resolveIsAdmin(store, helpers)
      });
    });
    shell.append(header, kpiRow, filterPanel, errorSlot, grid, extra);
    container.replaceChildren(shell);

    function renderManageButton() {
      manageBtnSlot.replaceChildren();
      if (!resolveIsAdmin(store, helpers)) return;
      const btn = makeEl('button', 'btn-quiet ls-manage-btn');
      btn.type = 'button';
      btn.textContent = 'กู้คืน Prebuild / จัดการ Lab';
      btn.addEventListener('click', () => {
        if (typeof store?.actions?.openAdminSheet === 'function') {
          store.actions.openAdminSheet('lab-manager');
        } else {
          host.StemAdminSheet?.open?.('lab-manager');
        }
      });
      const queue = makeEl('button', 'btn-quiet ls-manage-btn', 'คิวสร้าง Lab');
      queue.type = 'button';
      queue.addEventListener('click', () => host.StemAdminSheet?.open?.('lab-queue'));
      manageBtnSlot.append(queue, btn);
    }

    function renderKpis() {
      const kpis = computeKpis(store, catalogItems);
      const defs = [
        ['พร้อมใช้ทั้งหมด', kpis.readyTotal],
        ['Starter Labs', kpis.builtinCount],
        ['Flagship Tools', kpis.flagshipCount],
        ['Labs จากคลัง DB', kpis.dbCount]
      ];
      kpiRow.replaceChildren(...defs.map(([label, val]) => {
        const pill = makeEl('div', 'ls-kpi');
        pill.append(
          makeEl('span', 'ls-kpi-label', label),
          makeEl('strong', 'ls-kpi-val tabular-num', Number(val || 0).toLocaleString('th-TH'))
        );
        return pill;
      }));
    }

    function renderScopeToggle() {
      stemScopeBtn.setAttribute('aria-pressed', String(scope === 'stem'));
      allScopeBtn.setAttribute('aria-pressed', String(scope === 'all'));
    }

    function renderChapterChip() {
      chapterChipSlot.replaceChildren();
      if (!chapterFilter) return;
      const chip = makeEl('button', 'ls-chip ls-chapter-chip');
      chip.type = 'button';
      chip.setAttribute('aria-label', 'ล้างตัวกรองบทเรียน');
      const label = chapterLabel(chapterFilter, getTaxonomy()) || chapterFilter;
      chip.append(makeEl('span', '', `บท: ${label}`));
      const closeIcon = makeEl('span', 'ls-chip-x');
      closeIcon.innerHTML = iconSvg('x', 13);
      chip.append(closeIcon);
      chip.addEventListener('click', () => {
        chapterFilter = '';
        renderAll();
      });
      chapterChipSlot.append(chip);
    }

    function renderSubjectChips() {
      const tax = getTaxonomy();
      const ids = ['math', 'physics', 'chemistry', 'biology'];
      if (scope === 'all') {
        const extras = new Set();
        for (const item of catalogItems) {
          if (item.subject_id && !isCoreStemSubject(item.subject_id)) extras.add(item.subject_id);
        }
        for (const id of [...extras].sort()) ids.push(id);
      }
      const makeChip = (id, label, color = '') => {
        const btn = makeEl('button', 'ls-chip');
        btn.type = 'button';
        btn.dataset.subject = id;
        btn.setAttribute('aria-pressed', String(subjectFilter === id));
        if (color) {
          const dot = makeEl('span', 'ls-subject-dot is-inline');
          dot.style.background = color;
          dot.setAttribute('aria-hidden', 'true');
          btn.append(dot);
        }
        btn.append(makeEl('span', '', label));
        btn.addEventListener('click', () => {
          subjectFilter = id;
          if (chapterFilter && id && !chapterFilter.toLowerCase().startsWith(id + '.')) {
            chapterFilter = '';
          }
          renderAll();
        });
        return btn;
      };
      subjectRow.replaceChildren(
        makeChip('', 'ทั้งหมด'),
        ...ids.map(id => makeChip(id, subjectLabel(id, tax), subjectColor(id, tax)))
      );
    }

    function renderRendererChips() {
      const present = new Set(catalogItems.map(item => item.badge));
      const badges = RENDERER_FILTER_ORDER.filter(b => present.has(b));
      for (const b of present) {
        if (!badges.includes(b)) badges.push(b);
      }
      const makeChip = (badge, label) => {
        const btn = makeEl('button', 'ls-chip is-renderer');
        btn.type = 'button';
        btn.dataset.renderer = badge;
        btn.setAttribute('aria-pressed', String(rendererFilter === badge));
        btn.textContent = label;
        btn.addEventListener('click', () => {
          rendererFilter = badge;
          renderAll();
        });
        return btn;
      };
      rendererRow.replaceChildren(
        makeChip('', 'ทุกประเภท'),
        ...badges.map(b => makeChip(b, b))
      );
    }

    function renderError() {
      errorSlot.replaceChildren();
      if (!catalogError) return;
      const card = makeEl('div', 'ls-error-card');
      card.setAttribute('role', 'alert');
      const text = makeEl('div', 'ls-error-copy');
      text.append(
        makeEl('strong', '', 'โหลดรายการ Lab เพิ่มเติมจากคลังไม่สำเร็จ'),
        makeEl('p', 'hint', `${catalogError} — ยังสามารถเปิด Starter Labs และ PhET ได้ตามปกติ`)
      );
      const retryBtn = makeEl('button', 'btn-quiet ls-retry-btn');
      retryBtn.type = 'button';
      retryBtn.innerHTML = `${iconSvg('rotateCcw', 14)}<span>ลองใหม่</span>`;
      retryBtn.addEventListener('click', () => fetchCatalog());
      card.append(text, retryBtn);
      errorSlot.append(card);
    }

    function getFilteredItems() {
      const term = searchQuery.trim().toLowerCase();
      return catalogItems.filter(item => {
        if (scope === 'stem' && !item.is_core_stem) return false;
        if (subjectFilter && item.subject_id !== subjectFilter) return false;
        if (chapterFilter && item.chapter_id !== chapterFilter) return false;
        if (rendererFilter && item.badge !== rendererFilter) return false;
        if (term) {
          const hay = `${item.title} ${item.description} ${item.badge} ${item.subject_id} ${item.chapter_id} ${subjectLabel(item.subject_id, getTaxonomy())}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
    }

    function renderGrid() {
      const filtered = getFilteredItems();
      const tax = getTaxonomy();
      if (!filtered.length) {
        const empty = makeEl('div', 'ls-empty');
        empty.append(
          makeEl('h3', '', loading ? 'กำลังโหลดรายการห้องทดลอง...' : 'ไม่พบห้องทดลองที่ตรงกับเงื่อนไข'),
          makeEl('p', 'hint', loading ? 'โปรดรอสักครู่' : 'ลองเปลี่ยนคำค้นหา ล้างตัวกรอง หรือสลับขอบเขตรายวิชา')
        );
        if (!loading && (subjectFilter || chapterFilter || rendererFilter || searchQuery)) {
          const resetBtn = makeEl('button', 'btn-quiet', 'ล้างตัวกรองทั้งหมด');
          resetBtn.type = 'button';
          resetBtn.addEventListener('click', () => {
            subjectFilter = '';
            chapterFilter = '';
            rendererFilter = '';
            searchQuery = '';
            searchInput.value = '';
            renderAll();
          });
          empty.append(resetBtn);
        }
        grid.replaceChildren(empty);
        return;
      }

      const cards = filtered.map(lab => {
        const card = makeEl('article', 'ls-card');
        card.dataset.labId = lab.id;
        card.dataset.subjectId = lab.subject_id || '';
        card.dataset.rendererBadge = lab.badge;

        const top = makeEl('div', 'ls-card-head');
        const subjWrap = makeEl('span', 'ls-card-subject');
        const dot = makeEl('span', 'ls-subject-dot');
        dot.style.background = subjectColor(lab.subject_id, tax);
        dot.setAttribute('aria-hidden', 'true');
        subjWrap.append(dot, makeEl('span', '', subjectLabel(lab.subject_id, tax)));

        const pill = makeEl('span', 'ls-renderer-pill', lab.badge);
        top.append(subjWrap, pill);

        const title = makeEl('h3', 'ls-card-title', lab.title);
        const desc = makeEl('p', 'ls-card-desc', lab.description);

        const actions = makeEl('div', 'tools');
        const play = makeEl('button', 'primary', 'เปิดเล่น Lab');
        play.type = 'button';
        play.addEventListener('click', () => openStage(lab, play));
        actions.append(play);
        if (['starter', 'flagship'].includes(lab.source) && resolveIsAdmin(store, helpers)) {
          const hide = makeEl('button', 'btn-quiet', 'ซ่อน Prebuild');
          hide.type = 'button';
          hide.addEventListener('click', async () => {
            hide.disabled = true;
            try {
              const prefs = await helpers.api('/registry/preferences');
              const hidden = [...new Set([...(prefs?.hidden_builtin_ids || []), lab.id])];
              await helpers.api('/registry/preferences', helpers.requestOptions('PUT', { hidden_builtin_ids: hidden }));
              await fetchCatalog();
            } catch (err) { catalogError = helpers.message?.(err) || String(err); renderError(); }
            finally { hide.disabled = false; }
          });
          actions.append(hide);
        }
        if (lab.source === 'resource' && lab.raw.can_manage && resolveIsAdmin(store, helpers)) {
          const del = makeEl('button', 'btn-quiet is-danger', 'ลบ Lab');
          del.type = 'button';
          del.addEventListener('click', async () => {
            if (!host.confirm('ลบ Lab นี้จากคลังหรือไม่?')) return;
            del.disabled = true;
            try {
              await helpers.api('/registry/' + encodeURIComponent(lab.id), { method: 'DELETE' });
              host.dispatchEvent(new host.CustomEvent('3pstem:lab-queue-changed', { detail: { deleted_id: lab.id } }));
              host.dispatchEvent(new host.CustomEvent('3pstem:stats-changed'));
              await fetchCatalog();
            } catch (err) { catalogError = helpers.message?.(err) || String(err); renderError(); }
            finally { del.disabled = false; }
          });
          actions.append(del);
        }
        card.append(top, title, desc, actions);
        return card;
      });
      grid.replaceChildren(...cards);
    }

    function maybeAutoOpenRequested() {
      if (autoOpenedRequested || !requestedLabId || disposed) return;
      const match = catalogItems.find(item => item.id === requestedLabId);
      if (match) {
        autoOpenedRequested = true;
        openStage(match, null);
      }
    }

    function renderAll() {
      if (disposed) return;
      renderScopeToggle();
      renderManageButton();
      renderKpis();
      renderChapterChip();
      renderSubjectChips();
      renderRendererChips();
      renderError();
      renderGrid();
      maybeAutoOpenRequested();
    }

    async function fetchCatalog() {
      fetchAbort?.abort?.();
      fetchAbort = typeof AbortController === 'function' ? new AbortController() : null;
      const signal = fetchAbort?.signal;
      const requestScope = scope;
      loading = true;
      catalogError = '';
      renderError();

      try {
        const res = await defaultFetchCatalog(requestScope, helpers, signal);
        if (disposed || signal?.aborted || requestScope !== scope) return;
        const items = Array.isArray(res?.items) ? res.items : [];
        serverDbItems = items;
        loading = false;
        catalogError = '';
        rebuildCatalog();
        renderAll();
      } catch (err) {
        if (disposed || signal?.aborted || err?.name === 'AbortError') return;
        loading = false;
        if (!serverDbItems.length) {
          try {
            const prefs = await helpers.api('/registry/preferences', { signal });
            if (disposed || signal?.aborted) return;
            const hidden = new Set(prefs?.hidden_builtin_ids || []);
            serverDbItems = [...(host.StemStarterLabs?.LABS || []).map(item => ({ ...item, source: 'starter' })),
              ...(host.StemFlagshipTools?.TOOLS || []).map(item => ({ ...item, source: 'flagship' }))].filter(item => !hidden.has(item.id));
            rebuildCatalog();
          } catch {}
        }
        catalogError = (typeof helpers.message === 'function' ? helpers.message(err) : err?.message) || 'เชื่อมต่อไม่สำเร็จ';
        renderError();
        renderGrid();
      }
    }

    function switchScope(nextScope) {
      const normalized = nextScope === 'all' ? 'all' : 'stem';
      if (normalized === scope) return;
      scope = normalized;
      if (scope === 'stem' && subjectFilter && !isCoreStemSubject(subjectFilter)) {
        subjectFilter = '';
        chapterFilter = '';
      }
      serverDbItems = [];
      rebuildCatalog();
      renderAll();
      fetchCatalog();
    }

    stemScopeBtn.addEventListener('click', () => switchScope('stem'));
    allScopeBtn.addEventListener('click', () => switchScope('all'));
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value;
      renderGrid();
    });

    const eventRefresh = () => fetchCatalog();
    host.addEventListener?.('3pstem:lab-queue-changed', eventRefresh);
    host.addEventListener?.('3pstem:data-changed', eventRefresh);
    const storeUnsub = typeof store?.subscribe === 'function'
      ? store.subscribe(() => {
        if (disposed) return;
        renderManageButton();
        renderKpis();
      })
      : null;

    // Immediate local render (zero blank wait) then learner-safe DB catalog hydration
    rebuildCatalog();
    renderAll();
    fetchCatalog();

    function unmount() {
      if (disposed) return;
      disposed = true;
      fetchAbort?.abort?.();
      fetchAbort = null;
      host.removeEventListener?.('3pstem:lab-queue-changed', eventRefresh);
      host.removeEventListener?.('3pstem:data-changed', eventRefresh);
      try { storeUnsub?.(); } catch {}
      disposeStage();
      container.replaceChildren?.();
    }

    return {
      unmount,
      openLab: id => {
        const match = catalogItems.find(item => item.id === String(id));
        if (match) openStage(match, null);
      },
      setScope: switchScope,
      refresh: fetchCatalog
    };
  }

  return {
    mount,
    sanitizeText,
    rendererBadge,
    isCoreStemSubject,
    mergeCatalog,
    computeKpis
  };
});
