(function (host) {
  'use strict';

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function isReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function mount(container) {
    const data = host.StemPeriodicData;
    const logic = host.StemPeriodicLogic;
    if (!container || !data || !logic) return null;

    const elements = data.ELEMENTS;
    const byZ = new Map(elements.map(e => [e.z, e]));
    let selectedZ = 24; // Chromium highlights real Aufbau exception & rich oxidation states
    let hoveredZ = null;
    let tableMode = 'properties'; // properties | electrons
    let view3d = 'bohr'; // bohr | orbital | crystal
    let infoTab = 'basic'; // basic | advanced
    let heatmapMode = 'category';
    let tempK = 298;
    let query = '';
    let catFilter = '';
    let blockFilter = '';
    let oxFilter = null;
    let showAllSubshells = false;
    let selectedOrbital = null; // { n, l, subshell, m }
    let quizOpen = false;
    let quizMode = 'property_guess';
    let quizInstance = null;
    let quizCurrent = null;

    let stage = null;
    let activeModelGroup = null;
    let orbitElectrons = [];

    const root = el('section', '', 'pt-shell');
    const style = document.createElement('style');
    style.textContent = `
      .pt-shell { display: flex; flex-direction: column; gap: 14px; padding-top: 4px; color: var(--text); font: 400 14px/1.5 "Anuphan", system-ui, sans-serif; }
      .pt-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 14px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
      .pt-mode-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; justify-content: space-between; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
      .pt-bar label { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; color: var(--secondary); }
      .pt-bar input[type="search"] { min-width: 160px; }
      .pt-temp-row, .pt-ox-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; }
      .pt-temp-row input[type="range"] { flex: 1; min-width: 140px; }
      .pt-btn { cursor: pointer; font-size: 13px; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--raised); color: var(--text); touch-action: manipulation; transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms cubic-bezier(0.22, 1, 0.36, 1); }
      .pt-btn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); background: var(--surface); }
      .pt-grid-scroll { width: 100%; max-width: 100%; overflow-x: auto; scroll-padding-top: 12px; padding-bottom: 4px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
      .pt-grid { display: grid; grid-template-columns: repeat(18, minmax(54px, 1fr)); grid-template-rows: repeat(7, minmax(60px, auto)) 14px repeat(2, minmax(60px, auto)); gap: 5px; min-width: 1010px; padding: 18px 14px 16px; }
      .pt-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid transparent; padding: 4px 3px; cursor: pointer; position: relative; transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms cubic-bezier(0.22, 1, 0.36, 1); line-height: 1.15; min-width: 0; }
      .pt-cell:hover { transform: translateY(-1px); }
      .pt-cell.is-dim { opacity: 0.2; }
      .pt-cell.is-selected { outline: 2px solid var(--accent); outline-offset: 1px; z-index: 2; }
      .pt-cell-z { font-size: 10px; font-family: "JetBrains Mono", ui-monospace, monospace; font-variant-numeric: tabular-nums; opacity: 0.85; align-self: flex-start; padding-left: 2px; }
      .pt-cell-sym { font-size: 15px; font-weight: 600; }
      .pt-cell-phase { position: absolute; top: 3px; right: 4px; font-size: 10px; font-family: "JetBrains Mono", ui-monospace, monospace; font-weight: 500; opacity: 0.85; }
      .pt-cell-sub { font-size: 10px; opacity: 0.85; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pt-cell-ox { display: flex; flex-wrap: wrap; justify-content: center; gap: 2px; max-width: 100%; overflow: hidden; max-height: 22px; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 10px; line-height: 1.05; }
      .pt-ox-common { font-weight: 600; opacity: 1; }
      .pt-ox-minor { font-weight: 400; opacity: 0.56; }
      .pt-gap-label { display: flex; align-items: center; justify-content: flex-end; font-size: 11px; font-family: ui-monospace, monospace; color: var(--muted); padding-right: 4px; }
      .pt-orbital-panel { border: 1px solid var(--border); border-radius: 12px; background: var(--surface); padding: 12px 16px; display: flex; flex-direction: column; gap: 12px; }
      .pt-orbital-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
      .pt-orbital-head h3 { margin: 0; font-size: 15px; font-weight: 500; }
      .pt-orbital-meta { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 12px; color: var(--secondary); font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; }
      .pt-orbital-strip { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
      .pt-subshell { display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); }
      .pt-subshell.is-valence { border-color: var(--accent); }
      .pt-subshell-label { font-size: 12px; font-family: ui-monospace, monospace; color: var(--secondary); display: flex; justify-content: space-between; gap: 8px; }
      .pt-boxes { display: flex; gap: 4px; }
      .pt-box { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 32px; min-height: 36px; border-radius: 4px; border: 1px solid var(--border); background: var(--surface); color: var(--text); cursor: pointer; padding: 2px; font-family: ui-monospace, monospace; transition: border-color 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 140ms cubic-bezier(0.22, 1, 0.36, 1); }
      .pt-box:hover, .pt-box[aria-pressed="true"] { border-color: var(--accent); background: var(--raised); }
      .pt-box-arrows { font-size: 14px; line-height: 1.1; letter-spacing: 1px; }
      .pt-box-m { font-size: 10px; color: var(--muted); }
      .pt-exception-note { margin: 0; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); font-size: 13px; color: var(--text); }
      .pt-inspector { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(260px, 1fr); gap: 12px; }
      .pt-stage-panel, .pt-info-panel, .pt-quiz-panel { border: 1px solid var(--border); border-radius: 12px; background: var(--surface); padding: 12px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      .pt-stage3d { width: 100%; height: 320px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--bg); }
      .pt-tabs { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .pt-note { margin: 0; font-size: 13px; color: var(--secondary); }
      .pt-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0; }
      .pt-kv div { padding: 8px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); }
      .pt-kv dt { font-size: 12px; color: var(--muted); }
      .pt-kv dd { margin: 4px 0 0; font-size: 13px; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; word-break: break-word; }
      .pt-hero { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
      .pt-hero h2 { margin: 0; font-size: 18px; font-weight: 500; }
      .pt-badge { font-size: 12px; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums; padding: 2px 8px; border-radius: 6px; border: 1px solid var(--border); color: var(--accent); background: var(--bg); }
      .pt-phase-key { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; color: var(--secondary); }
      .pt-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 4px; vertical-align: middle; margin-right: 4px; }
      .pt-quiz-opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
      .pt-legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: var(--secondary); }
      @media (max-width: 720px) { .pt-inspector { grid-template-columns: 1fr; } .pt-stage3d { height: 260px; } }
      @media (prefers-reduced-motion: reduce) { .pt-cell, .pt-btn, .pt-box { transition: none; } .pt-cell:hover { transform: none; } }
    `;
    root.appendChild(style);

    // Top Controls Bar
    const bar = el('div', '', 'pt-bar');
    const modeRow = el('div', '', 'pt-mode-row');
    const modeTabs = el('div', '', 'pt-tabs');
    const modePropBtn = el('button', 'สมบัติ & สถานะ (Properties)', 'pt-btn');
    modePropBtn.type = 'button';
    modePropBtn.setAttribute('aria-pressed', 'true');
    const modeElecBtn = el('button', 'อิเล็กตรอน & เลขออกซิเดชัน (Electrons & Oxidation)', 'pt-btn');
    modeElecBtn.type = 'button';
    modeElecBtn.setAttribute('aria-pressed', 'false');
    const quizToggle = el('button', 'Quiz Mode', 'pt-btn');
    quizToggle.type = 'button';
    quizToggle.setAttribute('aria-pressed', 'false');
    modeTabs.append(modePropBtn, modeElecBtn, quizToggle);
    modeRow.append(modeTabs);

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = 'ค้นหา: ชื่อไทย / EN / สัญลักษณ์ / Z';
    searchInput.setAttribute('aria-label', 'ค้นหาธาตุ');

    const catSel = document.createElement('select');
    catSel.setAttribute('aria-label', 'กรองหมวดหมู่ธาตุ');
    catSel.appendChild(new Option('ทุกหมวดหมู่', ''));
    for (const [k, v] of Object.entries(logic.CATEGORIES)) {
      catSel.appendChild(new Option(v.label_th, k));
    }

    const blockSel = document.createElement('select');
    blockSel.setAttribute('aria-label', 'กรองบล็อก');
    blockSel.appendChild(new Option('ทุกบล็อก', ''));
    for (const b of ['s', 'p', 'd', 'f']) {
      blockSel.appendChild(new Option(`Block ${b}`, b));
    }

    const heatSel = document.createElement('select');
    heatSel.setAttribute('aria-label', 'โหมด Heatmap');
    for (const m of logic.HEATMAP_MODES) {
      heatSel.appendChild(new Option(m.label_th + (m.unit ? ` (${m.unit})` : ''), m.id));
    }

    const filterRow = el('div', '', 'pt-tabs');
    filterRow.append(searchInput, catSel, blockSel, heatSel);

    const tempRow = el('div', '', 'pt-temp-row');
    const tempLbl = el('label', 'อุณหภูมิ: ');
    const tempOut = el('span', '298 K (25 C)', 'pt-badge');
    const tempSlider = document.createElement('input');
    tempSlider.type = 'range';
    tempSlider.min = '0';
    tempSlider.max = '6000';
    tempSlider.step = '1';
    tempSlider.value = '298';
    tempSlider.setAttribute('aria-label', 'อุณหภูมิเคลวิน');
    tempLbl.appendChild(tempOut);
    tempRow.append(tempLbl, tempSlider);
    for (const preset of [0, 298, 1000, 3000, 6000]) {
      const b = el('button', `${preset} K`, 'pt-btn');
      b.type = 'button';
      b.addEventListener('click', () => {
        tempK = preset;
        tempSlider.value = String(preset);
        syncTemp();
      });
      tempRow.appendChild(b);
    }
    const legend = el('div', '', 'pt-legend');
    legend.append(el('span', 'S = ของแข็ง'), el('span', 'L = ของเหลว'), el('span', 'G = แก๊ส'), el('span', '? = ไม่ทราบข้อมูล'));
    tempRow.appendChild(legend);

    // Oxidation State Quick-Filter Bar (visible in Electrons & Oxidation States mode)
    const oxBar = el('div', '', 'pt-ox-bar');
    oxBar.hidden = true;
    oxBar.append(el('span', 'กรองเลขออกซิเดชัน:', 'pt-note'));
    const oxButtons = new Map();
    const oxAllBtn = el('button', 'ทั้งหมด', 'pt-btn');
    oxAllBtn.type = 'button';
    oxAllBtn.setAttribute('aria-pressed', 'true');
    oxAllBtn.addEventListener('click', () => {
      oxFilter = null;
      syncOxButtons();
      paintCells();
    });
    oxBar.append(oxAllBtn);
    for (const val of [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7]) {
      const btn = el('button', logic.formatOxidationState(val), 'pt-btn');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        oxFilter = oxFilter === val ? null : val;
        syncOxButtons();
        paintCells();
      });
      oxButtons.set(val, btn);
      oxBar.append(btn);
    }
    function syncOxButtons() {
      oxAllBtn.setAttribute('aria-pressed', String(oxFilter === null));
      for (const [val, btn] of oxButtons.entries()) {
        btn.setAttribute('aria-pressed', String(oxFilter === val));
      }
    }

    bar.append(modeRow, filterRow, tempRow, oxBar);

    // Quiz Panel
    const quizPanel = el('section', '', 'pt-quiz-panel');
    quizPanel.hidden = true;

    // Live Spin Orbital Box Diagram Panel (1s..7p, 4f, 5f)
    const orbitalPanel = el('section', '', 'pt-orbital-panel');
    orbitalPanel.setAttribute('aria-label', 'แผนภาพกล่องออร์บิทัลและสปินอิเล็กตรอน');
    const orbitalHead = el('div', '', 'pt-orbital-head');
    const orbitalTitle = el('h3', 'Spin Orbital Box Diagram (1s–7p, 4f, 5f)');
    const orbitalHeadTools = el('div', '', 'pt-tabs');
    const toggleAllSubBtn = el('button', 'แสดงครบ 1s–7p', 'pt-btn');
    toggleAllSubBtn.type = 'button';
    toggleAllSubBtn.setAttribute('aria-pressed', 'false');
    toggleAllSubBtn.addEventListener('click', () => {
      showAllSubshells = !showAllSubshells;
      toggleAllSubBtn.setAttribute('aria-pressed', String(showAllSubshells));
      paintOrbitalBoxes();
    });
    orbitalHeadTools.append(toggleAllSubBtn);
    orbitalHead.append(orbitalTitle, orbitalHeadTools);
    const orbitalMeta = el('div', '', 'pt-orbital-meta');
    const orbitalException = el('p', '', 'pt-exception-note');
    orbitalException.hidden = true;
    const orbitalStrip = el('div', '', 'pt-orbital-strip');
    orbitalPanel.append(orbitalHead, orbitalMeta, orbitalException, orbitalStrip);

    // 18-Column Scrollable Grid
    const gridScroll = el('div', '', 'pt-grid-scroll');
    const gridEl = el('div', '', 'pt-grid');
    gridScroll.appendChild(gridEl);

    // Inspector Split View
    const inspector = el('div', '', 'pt-inspector');
    const stagePanel = el('div', '', 'pt-stage-panel');
    const viewTabs = el('div', '', 'pt-tabs');
    const quantumBar = el('div', '', 'pt-tabs');
    quantumBar.hidden = true;
    const stageHost = el('div', '', 'pt-stage3d');
    const stageCaption = el('p', '', 'pt-note');
    const toolbarHost = el('div', '', 'pt-tabs');
    stagePanel.append(viewTabs, quantumBar, stageHost, stageCaption, toolbarHost);

    const infoPanel = el('div', '', 'pt-info-panel');
    const infoHeader = el('div', '', 'pt-hero');
    const infoTabs = el('div', '', 'pt-tabs');
    const infoBody = el('div', '', '');
    infoPanel.append(infoHeader, infoTabs, infoBody);

    inspector.append(stagePanel, infoPanel);
    root.append(bar, quizPanel, orbitalPanel, gridScroll, inspector);
    container.replaceChildren(root);

    const cellMap = new Map();
    const themeNow = () => (document.documentElement.dataset.theme === 'cream' ? 'cream' : 'dark');
    const activeElement = () => byZ.get(hoveredZ ?? selectedZ) || byZ.get(selectedZ) || elements[0];

    function setTableMode(nextMode) {
      tableMode = nextMode === 'electrons' ? 'electrons' : 'properties';
      modePropBtn.setAttribute('aria-pressed', String(tableMode === 'properties'));
      modeElecBtn.setAttribute('aria-pressed', String(tableMode === 'electrons'));
      tempRow.hidden = tableMode === 'electrons';
      heatSel.hidden = tableMode === 'electrons';
      oxBar.hidden = tableMode !== 'electrons';
      if (tableMode === 'electrons' && view3d === 'bohr') {
        view3d = 'orbital';
      }
      paintCells();
      paintOrbitalBoxes();
      rebuild3D();
    }

    modePropBtn.addEventListener('click', () => setTableMode('properties'));
    modeElecBtn.addEventListener('click', () => setTableMode('electrons'));

    function buildGrid() {
      gridEl.replaceChildren();
      cellMap.clear();

      const lnTag = el('div', '57-71', 'pt-gap-label');
      lnTag.style.gridRow = '9';
      lnTag.style.gridColumn = '3';
      const acTag = el('div', '89-103', 'pt-gap-label');
      acTag.style.gridRow = '10';
      acTag.style.gridColumn = '3';
      gridEl.append(lnTag, acTag);

      for (const item of elements) {
        const btn = el('button', '', 'pt-cell');
        btn.type = 'button';
        btn.style.gridRow = String(item.gridRow);
        btn.style.gridColumn = String(item.gridCol);
        btn.title = `${item.z} ${item.symbol} - ${item.name_th} (${item.name_en})`;
        const zEl = el('span', item.z, 'pt-cell-z');
        const pEl = el('span', '', 'pt-cell-phase');
        const symEl = el('span', item.symbol, 'pt-cell-sym');
        const subEl = el('span', item.name_en, 'pt-cell-sub');
        const oxEl = el('span', '', 'pt-cell-ox');
        oxEl.hidden = true;
        btn.append(zEl, pEl, symEl, subEl, oxEl);

        btn.addEventListener('click', () => {
          selectedZ = item.z;
          hoveredZ = null;
          selectedOrbital = null;
          paintSelectionAndInfo();
          paintOrbitalBoxes();
          rebuild3D();
        });
        btn.addEventListener('pointerenter', () => {
          hoveredZ = item.z;
          paintOrbitalBoxes();
        });
        btn.addEventListener('focus', () => {
          hoveredZ = item.z;
          paintOrbitalBoxes();
        });
        gridEl.appendChild(btn);
        cellMap.set(item.z, { btn, pEl, subEl, oxEl, item });
      }
      gridEl.addEventListener('pointerleave', () => {
        if (hoveredZ !== null) {
          hoveredZ = null;
          paintOrbitalBoxes();
        }
      });
      paintCells();
    }

    function paintCells() {
      const th = themeNow();
      const effectiveHeat = tableMode === 'electrons' ? 'category' : heatmapMode;
      const scale = logic.computeHeatmapScale(elements, effectiveHeat);
      const matched = new Set(logic.filterElements(elements, { query, category: catFilter, block: blockFilter }).map(e => e.z));
      const phaseChar = { solid: 'S', liquid: 'L', gas: 'G', unknown: '?' };

      for (const [z, entry] of cellMap.entries()) {
        const c = logic.getElementHeatColor(entry.item, effectiveHeat, th, scale);
        entry.btn.style.background = c.bg;
        entry.btn.style.borderColor = c.border;
        entry.btn.style.color = c.text;
        const oxMatches = oxFilter === null || entry.item.oxidation_states.includes(oxFilter);
        entry.btn.classList.toggle('is-dim', !matched.has(z) || !oxMatches);
        entry.btn.classList.toggle('is-selected', z === selectedZ);

        if (tableMode === 'electrons') {
          entry.pEl.textContent = entry.item.block;
          entry.subEl.hidden = true;
          entry.oxEl.hidden = false;
          entry.oxEl.replaceChildren();
          const oxDisp = logic.getOxidationDisplay(entry.item);
          const shown = oxDisp.entries.slice(0, 6);
          for (const o of shown) {
            entry.oxEl.appendChild(el('span', o.label, o.isCommon ? 'pt-ox-common' : 'pt-ox-minor'));
          }
        } else {
          const phase = logic.getPhaseAtTemperature(entry.item, tempK);
          entry.pEl.textContent = phaseChar[phase] || '?';
          entry.subEl.hidden = false;
          entry.oxEl.hidden = true;
          entry.subEl.textContent = heatmapMode === 'category'
            ? entry.item.name_en
            : (c.value === null ? 'N/A' : String(c.value));
        }
      }
    }

    function paintOrbitalBoxes() {
      const item = activeElement();
      const diag = logic.computeSpinOrbitalDiagram(item);
      const oxDisp = logic.getOxidationDisplay(item);
      orbitalTitle.textContent = `${item.z} ${item.symbol} (${item.name_th}) · ${item.config}`;

      orbitalMeta.replaceChildren(
        el('span', `e- รวม: ${diag.totalElectrons}`, 'pt-badge'),
        el('span', `Unpaired: ${diag.unpairedCount} (${diag.magneticType === 'paramagnetic' ? 'Paramagnetic' : 'Diamagnetic'})`, 'pt-badge'),
        el('span', `Last e-: (n=${diag.lastElectron.n}, l=${diag.lastElectron.l}, m=${diag.lastElectron.m}, s=${diag.lastElectron.s > 0 ? '+1/2' : '-1/2'})`, 'pt-badge'),
        el('span', `Oxidation เด่น: ${oxDisp.compactText}`, 'pt-badge')
      );

      if (diag.isAufbauException) {
        orbitalException.hidden = false;
        orbitalException.textContent = `Aufbau Exception: ${diag.exceptionReason_th}`;
      } else {
        orbitalException.hidden = true;
      }

      const visibleSubshells = showAllSubshells
        ? diag.subshells
        : diag.subshells.filter(s => s.isValence);
      orbitalStrip.replaceChildren();

      const curOrb = selectedOrbital || {
        n: diag.lastElectron.n,
        l: diag.lastElectron.l_symbol,
        subshell: `${diag.lastElectron.n}${diag.lastElectron.l_symbol}`,
        m: diag.lastElectron.m
      };

      for (const sub of visibleSubshells) {
        const subWrap = el('div', '', 'pt-subshell' + (sub.isValence ? ' is-valence' : ''));
        const lbl = el('div', '', 'pt-subshell-label');
        lbl.append(el('strong', sub.subshell), el('span', `${sub.count}/${sub.capacity}`));
        const boxesRow = el('div', '', 'pt-boxes');
        for (const box of sub.boxes) {
          const bBtn = el('button', '', 'pt-box');
          bBtn.type = 'button';
          const arrows = box.spins.map(s => (s === 'up' ? '↑' : '↓')).join('') || '·';
          bBtn.append(el('span', arrows, 'pt-box-arrows'), el('span', String(box.m), 'pt-box-m'));
          const isCur = curOrb.subshell === sub.subshell && curOrb.m === box.m;
          bBtn.setAttribute('aria-pressed', String(isCur));
          bBtn.title = `แสดงออร์บิทัล 3 มิติ ${sub.subshell} (n=${sub.n}, l=${sub.l}, m=${box.m})`;
          bBtn.addEventListener('click', () => {
            selectedZ = item.z;
            hoveredZ = null;
            selectedOrbital = { n: sub.n, l: sub.l_symbol, subshell: sub.subshell, m: box.m };
            view3d = 'orbital';
            paintSelectionAndInfo();
            paintOrbitalBoxes();
            rebuild3D();
          });
          boxesRow.appendChild(bBtn);
        }
        subWrap.append(lbl, boxesRow);
        orbitalStrip.appendChild(subWrap);
      }
    }

    function syncTemp() {
      const c = tempK - 273.15;
      tempOut.textContent = `${tempK} K (${Math.round(c)} C)`;
      paintCells();
      paintInfo();
    }

    function clearActiveGroup() {
      orbitElectrons = [];
      if (activeModelGroup && stage) {
        stage.scene.remove(activeModelGroup);
        host.Stem3D?.disposeObject3D?.(activeModelGroup);
        activeModelGroup = null;
      }
    }

    function initStage() {
      if (stage || !host.Stem3D || !host.THREE) return;
      stage = host.Stem3D.createStage(stageHost, {
        autoPlay: !isReducedMotion(),
        preset: 'isometric',
        cameraPos: [5.4, 3.8, 6.2]
      });
      stage.mountToolbar(toolbarHost, { playback: true, presets: true });
      stage.onFrame((_dt, elapsed) => {
        if (view3d !== 'bohr' || !orbitElectrons.length) return;
        for (const e of orbitElectrons) {
          const ang = e.angle0 + elapsed * e.omega;
          e.mesh.position.set(Math.cos(ang) * e.radius, 0, Math.sin(ang) * e.radius);
        }
      });
    }

    function renderQuantumControls(spec, outerObj) {
      quantumBar.hidden = view3d !== 'orbital';
      if (view3d !== 'orbital') return;
      quantumBar.replaceChildren();
      const q = spec.quantum;
      quantumBar.append(el('span', `(n=${q.n}, l=${q.l}, m=${q.m}) · ${q.orbital_name}`, 'pt-badge'));
      for (let mVal = -q.l; mVal <= q.l; mVal++) {
        const b = el('button', `m=${mVal > 0 ? '+' + mVal : mVal}`, 'pt-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(q.m === mVal));
        b.addEventListener('click', () => {
          selectedOrbital = { n: outerObj.n, l: outerObj.l, subshell: outerObj.subshell, m: mVal };
          paintOrbitalBoxes();
          rebuild3D();
        });
        quantumBar.appendChild(b);
      }
      const key = el('span', '', 'pt-phase-key');
      const swPos = el('span', '', 'pt-swatch');
      swPos.style.background = spec.phaseColors.pos;
      const swNeg = el('span', '', 'pt-swatch');
      swNeg.style.background = spec.phaseColors.neg;
      const posWrap = el('span');
      posWrap.append(swPos, document.createTextNode('เฟส +'));
      const negWrap = el('span');
      negWrap.append(swNeg, document.createTextNode('เฟส -'));
      key.append(posWrap, negWrap);
      quantumBar.appendChild(key);
    }

    function rebuild3D() {
      const item = byZ.get(selectedZ) || elements[0];
      const diag = logic.computeSpinOrbitalDiagram(item);
      for (const b of viewTabs.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.view === view3d));
      }
      initStage();
      if (!stage || !host.THREE) {
        quantumBar.hidden = true;
        stageCaption.textContent = 'WebGL / Stem3D ไม่พร้อมใช้งานในบริบทนี้';
        return;
      }
      const T = host.THREE;
      // Guardrail (d): always dispose previous Three.js group/geometries/materials before building next
      clearActiveGroup();
      const group = new T.Group();
      activeModelGroup = group;

      if (view3d === 'bohr') {
        quantumBar.hidden = true;
        const nucGeo = new T.SphereGeometry(0.44 + Math.min(0.32, item.z * 0.0025), 24, 18);
        const nucMat = new T.MeshStandardMaterial({ color: 0xe0804f, roughness: 0.32, metalness: 0.15 });
        group.add(new T.Mesh(nucGeo, nucMat));

        const numShells = item.shells.length;
        item.shells.forEach((count, idx) => {
          const r = 0.95 + idx * (2.2 / Math.max(1, numShells - 0.3));
          const pivot = new T.Group();
          pivot.rotation.x = (idx % 3 === 0 ? 0.25 : idx % 3 === 1 ? -0.45 : 0.72);
          pivot.rotation.z = (idx * 0.38);

          const ringGeo = new T.TorusGeometry(r, 0.018, 8, 64);
          const ringMat = new T.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.55 });
          const ring = new T.Mesh(ringGeo, ringMat);
          ring.rotation.x = Math.PI / 2;
          pivot.add(ring);

          const eGeo = new T.SphereGeometry(0.095, 12, 10);
          const eMat = new T.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x0f766e, roughness: 0.2 });
          const omega = 1.65 / (idx + 1);
          for (let j = 0; j < count; j++) {
            const angle0 = (j * Math.PI * 2) / count;
            const em = new T.Mesh(eGeo, eMat);
            em.position.set(Math.cos(angle0) * r, 0, Math.sin(angle0) * r);
            pivot.add(em);
            orbitElectrons.push({ mesh: em, radius: r, angle0, omega });
          }
          group.add(pivot);
        });
        stageCaption.textContent = `แบบจำลอง Bohr 3 มิติ: ${item.symbol} (${item.shells.join(', ')}) อิเล็กตรอนทั้งหมด ${item.z}`;
      } else if (view3d === 'orbital') {
        const outerObj = selectedOrbital || {
          n: diag.lastElectron.n,
          l: diag.lastElectron.l_symbol,
          subshell: `${diag.lastElectron.n}${diag.lastElectron.l_symbol}`
        };
        const mVal = selectedOrbital ? selectedOrbital.m : diag.lastElectron.m;
        const spec = logic.getOrbitalVisualSpec(outerObj, mVal, themeNow());
        renderQuantumControls(spec, outerObj);

        group.add(host.Stem3D.createAxes(2.4));
        const posMat = new T.MeshStandardMaterial({ color: spec.phaseColors.pos, transparent: true, opacity: 0.82, roughness: 0.22, metalness: 0.08 });
        const negMat = new T.MeshStandardMaterial({ color: spec.phaseColors.neg, transparent: true, opacity: 0.82, roughness: 0.22, metalness: 0.08 });
        const coreGeo = new T.SphereGeometry(0.14, 16, 12);
        const coreMat = new T.MeshStandardMaterial({ color: 0xf59e0b });
        group.add(new T.Mesh(coreGeo, coreMat));
        for (const lobe of spec.lobes) {
          const geo = new T.SphereGeometry(1, 24, 18);
          const mesh = new T.Mesh(geo, lobe.phase >= 0 ? posMat : negMat);
          mesh.position.set(...lobe.pos);
          mesh.scale.set(...lobe.scale);
          group.add(mesh);
        }
        if (spec.torus) {
          const torusGeo = new T.TorusGeometry(spec.torus.radius, spec.torus.tube, 18, 48);
          const torusMesh = new T.Mesh(torusGeo, spec.torus.phase >= 0 ? posMat : negMat);
          torusMesh.rotation.x = Math.PI / 2;
          group.add(torusMesh);
        }
        stageCaption.textContent = `${spec.label_th} · คลิกกล่องออร์บิทัลหรือปุ่ม m เพื่อเปลี่ยนทิศทาง`;
      } else {
        quantumBar.hidden = true;
        const spec = logic.getCrystalLatticeSpec(item.crystal);
        if (!spec.atoms.length) {
          const noteGeo = new T.OctahedronGeometry(0.8, 0);
          const noteMat = new T.MeshBasicMaterial({ color: 0x64748b, wireframe: true });
          group.add(new T.Mesh(noteGeo, noteMat));
          stageCaption.textContent = `${item.symbol}: ${spec.label_th}`;
        } else {
          const roleColors = { corner: 0x38bdf8, face: 0x2dd4bf, center: 0xe0804f };
          for (const atom of spec.atoms) {
            const g = new T.SphereGeometry(atom.role === 'center' ? 0.26 : 0.2, 18, 14);
            const m = new T.MeshStandardMaterial({ color: roleColors[atom.role] || 0x2dd4bf, roughness: 0.28, metalness: 0.25 });
            const mesh = new T.Mesh(g, m);
            mesh.position.set(...atom.pos);
            group.add(mesh);
          }
          const lineMat = new T.LineBasicMaterial({ color: 0x94a3b8 });
          const edgePts = spec.box || spec.atoms.map(a => a.pos);
          for (const [i, j] of spec.edges) {
            if (!edgePts[i] || !edgePts[j]) continue;
            const lg = new T.BufferGeometry().setFromPoints([new T.Vector3(...edgePts[i]), new T.Vector3(...edgePts[j])]);
            group.add(new T.Line(lg, lineMat));
          }
          if (Array.isArray(spec.bonds)) {
            const bondMat = new T.LineBasicMaterial({ color: 0xe0804f });
            for (const [i, j] of spec.bonds) {
              if (!spec.atoms[i] || !spec.atoms[j]) continue;
              const bg = new T.BufferGeometry().setFromPoints([new T.Vector3(...spec.atoms[i].pos), new T.Vector3(...spec.atoms[j].pos)]);
              group.add(new T.Line(bg, bondMat));
            }
          }
          stageCaption.textContent = `โครงสร้างผลึก ${item.symbol}: ${spec.label_th}`;
        }
      }

      stage.scene.add(group);
      stage.renderNow();
    }

    function paintSelectionAndInfo() {
      paintCells();
      paintInfo();
    }

    function kv(pairs) {
      const dl = el('dl', '', 'pt-kv');
      for (const [k, v] of pairs) {
        const box = el('div');
        box.append(el('dt', k), el('dd', v === null || v === undefined || v === '' ? 'N/A' : String(v)));
        dl.appendChild(box);
      }
      return dl;
    }

    function paintInfo() {
      const item = byZ.get(selectedZ) || elements[0];
      const oxDisp = logic.getOxidationDisplay(item);
      const phaseLabel = { solid: 'ของแข็ง (S)', liquid: 'ของเหลว (L)', gas: 'แก๊ส (G)', unknown: 'ไม่ทราบสถานะ' };
      const curPhase = phaseLabel[logic.getPhaseAtTemperature(item, tempK)];
      const catLabel = logic.CATEGORIES[item.category]?.label_th || item.category;

      infoHeader.replaceChildren(
        el('h2', `${item.z}. ${item.symbol} · ${item.name_th} (${item.name_en})`),
        el('span', catLabel, 'pt-badge')
      );
      for (const b of infoTabs.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.tab === infoTab));
      }

      if (infoTab === 'basic') {
        const tempC = Math.round(tempK - 273.15);
        infoBody.replaceChildren(
          kv([
            ['เลขอะตอม / มวลอะตอม', `${item.z} / ${item.mass}`],
            ['คาบ / หมู่ / บล็อก', `${item.period} / ${item.group} / ${item.block}`],
            ['อิเล็กตรอนในแต่ละชั้น', item.shells.join(', ')],
            ['เวเลนซ์อิเล็กตรอน', item.valence],
            ['เลขออกซิเดชันที่พบบ่อย', oxDisp.compactText],
            [`สถานะที่ ${tempK} K (${tempC} °C)`, curPhase],
            ['โครงสร้างผลึก', item.crystal],
            ['การใช้งานหลัก', item.uses_th]
          ])
        );
      } else {
        infoBody.replaceChildren(
          kv([
            ['การจัดเรียงอิเล็กตรอน', item.config],
            ['ออร์บิทัลชั้นนอกสุด', item.outer_orbital.subshell],
            ['เลขออกซิเดชันทั้งหมด', oxDisp.entries.map(e => e.label + (e.isCommon ? '*' : '')).join(', ')],
            ['รัศมีอะตอม (pm)', item.radius_pm],
            ['IE1 (kJ/mol)', item.ie1_kj],
            ['EN (Pauling)', item.en_pauling],
            ['จุดหลอมเหลว', item.melt_k !== null ? `${item.melt_k} K (${(item.melt_k - 273.15).toFixed(1)} C)` : 'N/A'],
            ['จุดเดือด', item.boil_k !== null ? `${item.boil_k} K (${(item.boil_k - 273.15).toFixed(1)} C)` : 'N/A'],
            ['ความหนาแน่น (g/cm3)', item.density],
            ['ไอโซโทปเด่น', item.isotopes]
          ])
        );
      }
    }

    function startQuiz(mode) {
      quizMode = mode;
      quizInstance = logic.createPeriodicQuiz(elements, { mode, seed: Date.now() });
      renderQuizQuestion();
    }

    function renderQuizQuestion(feedbackText = '') {
      if (!quizInstance) startQuiz(quizMode);
      const st = quizInstance.getStats();
      quizPanel.replaceChildren();

      const head = el('div', '', 'pt-tabs');
      for (const [m, lbl] of [
        ['property_guess', 'ทายจากสมบัติ'],
        ['electron_config', 'ทายจาก Electron Config'],
        ['trend_compare', 'เปรียบเทียบแนวโน้ม 2 ธาตุ']
      ]) {
        const b = el('button', lbl, 'pt-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(quizMode === m));
        b.addEventListener('click', () => startQuiz(m));
        head.appendChild(b);
      }
      head.appendChild(el('span', `Accuracy: ${st.accuracy}% (${st.correct}/${st.answered}) · Streak: ${st.streak} (Best ${st.bestStreak})`, 'pt-badge'));
      quizPanel.appendChild(head);

      quizCurrent = quizInstance.nextQuestion();
      quizPanel.appendChild(el('p', quizCurrent.prompt));
      const optsWrap = el('div', '', 'pt-quiz-opts');
      const fb = el('p', feedbackText, 'pt-note');

      for (const opt of quizCurrent.options) {
        const b = el('button', opt.label, 'pt-btn');
        b.type = 'button';
        b.addEventListener('click', () => {
          const res = quizInstance.submitAnswer(opt.id);
          const msg = (res.isCorrect ? 'ถูกต้อง: ' : 'ยังไม่ถูก: ') + res.explanation;
          renderQuizQuestion(msg);
        });
        optsWrap.appendChild(b);
      }
      quizPanel.append(optsWrap, fb);
    }

    // Build View & Info Tabs
    for (const [key, label] of [['bohr', '3D Bohr Shells'], ['orbital', '3D Quantum Orbital'], ['crystal', '3D Crystal Lattice']]) {
      const b = el('button', label, 'pt-btn');
      b.type = 'button';
      b.dataset.view = key;
      b.addEventListener('click', () => { view3d = key; rebuild3D(); });
      viewTabs.appendChild(b);
    }
    for (const [key, label] of [['basic', 'Basic'], ['advanced', 'Advanced']]) {
      const b = el('button', label, 'pt-btn');
      b.type = 'button';
      b.dataset.tab = key;
      b.addEventListener('click', () => { infoTab = key; paintInfo(); });
      infoTabs.appendChild(b);
    }

    searchInput.addEventListener('input', () => { query = searchInput.value; paintCells(); });
    catSel.addEventListener('change', () => { catFilter = catSel.value; paintCells(); });
    blockSel.addEventListener('change', () => { blockFilter = blockSel.value; paintCells(); });
    heatSel.addEventListener('change', () => { heatmapMode = heatSel.value; paintCells(); });
    tempSlider.addEventListener('input', () => { tempK = Number(tempSlider.value); syncTemp(); });
    quizToggle.addEventListener('click', () => {
      quizOpen = !quizOpen;
      quizPanel.hidden = !quizOpen;
      quizToggle.setAttribute('aria-pressed', String(quizOpen));
      if (quizOpen) startQuiz(quizMode);
    });

    const mo = typeof MutationObserver === 'function'
      ? new MutationObserver(() => {
        paintCells();
        if (view3d === 'orbital') rebuild3D();
      })
      : null;
    try { mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch {}

    function dispose() {
      mo?.disconnect();
      clearActiveGroup();
      stage?.dispose();
      stage = null;
    }
    window.addEventListener('3pstem:dispose', dispose, { once: true });

    buildGrid();
    syncTemp();
    paintOrbitalBoxes();
    rebuild3D();
    return { dispose };
  }

  host.StemPeriodicApp = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
