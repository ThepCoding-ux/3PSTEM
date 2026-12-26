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
    let selectedZ = 6; // Carbon default
    let view3d = 'bohr'; // bohr | orbital | crystal
    let infoTab = 'basic'; // basic | advanced
    let heatmapMode = 'category';
    let tempK = 298;
    let query = '';
    let catFilter = '';
    let blockFilter = '';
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
      .pt-shell { display: flex; flex-direction: column; gap: 10px; color: var(--text); font: 400 13px/1.45 system-ui, -apple-system, "IBM Plex Sans Thai", sans-serif; }
      .pt-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
      .pt-bar label { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--secondary); }
      .pt-bar input[type="search"] { min-width: 150px; }
      .pt-temp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; width: 100%; }
      .pt-temp-row input[type="range"] { flex: 1; min-width: 140px; }
      .pt-btn { cursor: pointer; font-size: 12px; padding: 4px 8px; }
      .pt-btn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
      .pt-grid-scroll { width: 100%; max-width: 100%; overflow-x: auto; padding-bottom: 4px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
      .pt-grid { display: grid; grid-template-columns: repeat(18, minmax(46px, 1fr)); grid-template-rows: repeat(7, 46px) 10px repeat(2, 46px); gap: 3px; min-width: 860px; padding: 8px; }
      .pt-cell { display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 6px; border: 1px solid transparent; padding: 2px; cursor: pointer; position: relative; transition: transform 120ms ease, border-color 120ms ease; line-height: 1.1; }
      .pt-cell:hover { transform: translateY(-1px); }
      .pt-cell.is-dim { opacity: 0.22; }
      .pt-cell.is-selected { outline: 2px solid var(--accent); outline-offset: 1px; z-index: 2; }
      .pt-cell-z { font-size: 9px; opacity: 0.85; align-self: flex-start; padding-left: 2px; }
      .pt-cell-sym { font-size: 14px; font-weight: 600; }
      .pt-cell-phase { position: absolute; top: 2px; right: 3px; font-size: 8px; font-weight: 600; opacity: 0.9; }
      .pt-cell-sub { font-size: 8px; opacity: 0.8; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .pt-gap-label { display: flex; align-items: center; justify-content: flex-end; font-size: 10px; color: var(--muted); padding-right: 4px; }
      .pt-inspector { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(240px, 1fr); gap: 10px; }
      .pt-stage-panel, .pt-info-panel, .pt-quiz-panel { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 10px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      .pt-stage3d { width: 100%; height: 320px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: var(--bg); }
      .pt-tabs { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
      .pt-note { margin: 0; font-size: 12px; color: var(--secondary); }
      .pt-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin: 0; }
      .pt-kv div { padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); }
      .pt-kv dt { font-size: 10px; color: var(--muted); }
      .pt-kv dd { margin: 2px 0 0; font-size: 12px; font-family: ui-monospace, monospace; word-break: break-word; }
      .pt-hero { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .pt-hero h2 { margin: 0; font-size: 18px; }
      .pt-badge { font-size: 11px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border); color: var(--accent); }
      .pt-quiz-opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px; }
      .pt-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; color: var(--secondary); }
      @media (max-width: 680px) { .pt-inspector { grid-template-columns: 1fr; } .pt-stage3d { height: 260px; } }
      @media (prefers-reduced-motion: reduce) { .pt-cell { transition: none; } .pt-cell:hover { transform: none; } }
    `;
    root.appendChild(style);

    // Controls Bar
    const bar = el('div', '', 'pt-bar');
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

    const quizToggle = el('button', 'Quiz Mode', 'pt-btn');
    quizToggle.type = 'button';
    quizToggle.setAttribute('aria-pressed', 'false');

    bar.append(searchInput, catSel, blockSel, heatSel, quizToggle);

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
    bar.appendChild(tempRow);

    // Quiz Panel
    const quizPanel = el('section', '', 'pt-quiz-panel');
    quizPanel.hidden = true;

    // 18-Column Scrollable Grid (Guardrail a)
    const gridScroll = el('div', '', 'pt-grid-scroll');
    const gridEl = el('div', '', 'pt-grid');
    gridScroll.appendChild(gridEl);

    // Inspector Split View
    const inspector = el('div', '', 'pt-inspector');
    const stagePanel = el('div', '', 'pt-stage-panel');
    const viewTabs = el('div', '', 'pt-tabs');
    const stageHost = el('div', '', 'pt-stage3d');
    const stageCaption = el('p', '', 'pt-note');
    const toolbarHost = el('div', '', 'pt-tabs');
    stagePanel.append(viewTabs, stageHost, stageCaption, toolbarHost);

    const infoPanel = el('div', '', 'pt-info-panel');
    const infoHeader = el('div', '', 'pt-hero');
    const infoTabs = el('div', '', 'pt-tabs');
    const infoBody = el('div', '', '');
    infoPanel.append(infoHeader, infoTabs, infoBody);

    inspector.append(stagePanel, infoPanel);
    root.append(bar, quizPanel, gridScroll, inspector);
    container.replaceChildren(root);

    const cellMap = new Map();
    const themeNow = () => (document.documentElement.dataset.theme === 'cream' ? 'cream' : 'dark');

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
        btn.append(zEl, pEl, symEl, subEl);
        btn.addEventListener('click', () => {
          selectedZ = item.z;
          paintSelectionAndInfo();
          rebuild3D();
        });
        gridEl.appendChild(btn);
        cellMap.set(item.z, { btn, pEl, subEl, item });
      }
      paintCells();
    }

    function paintCells() {
      const th = themeNow();
      const scale = logic.computeHeatmapScale(elements, heatmapMode);
      const matched = new Set(logic.filterElements(elements, { query, category: catFilter, block: blockFilter }).map(e => e.z));
      const phaseChar = { solid: 'S', liquid: 'L', gas: 'G', unknown: '?' };

      for (const [z, entry] of cellMap.entries()) {
        const c = logic.getElementHeatColor(entry.item, heatmapMode, th, scale);
        entry.btn.style.background = c.bg;
        entry.btn.style.borderColor = c.border;
        entry.btn.style.color = c.text;
        entry.btn.classList.toggle('is-dim', !matched.has(z));
        entry.btn.classList.toggle('is-selected', z === selectedZ);
        const phase = logic.getPhaseAtTemperature(entry.item, tempK);
        entry.pEl.textContent = phaseChar[phase] || '?';
        entry.subEl.textContent = heatmapMode === 'category'
          ? entry.item.name_en
          : (c.value === null ? 'N/A' : String(c.value));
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

    function rebuild3D() {
      const item = byZ.get(selectedZ) || elements[0];
      for (const b of viewTabs.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.view === view3d));
      }
      initStage();
      if (!stage || !host.THREE) {
        stageCaption.textContent = 'WebGL / Stem3D ไม่พร้อมใช้งานในบริบทนี้';
        return;
      }
      const T = host.THREE;
      clearActiveGroup();
      const group = new T.Group();
      activeModelGroup = group;

      if (view3d === 'bohr') {
        const nucGeo = new T.SphereGeometry(0.44 + Math.min(0.32, item.z * 0.0025), 24, 18);
        const nucMat = new T.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.15 });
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
        const spec = logic.getOrbitalVisualSpec(item.outer_orbital);
        group.add(host.Stem3D.createAxes(2.4));
        const posMat = new T.MeshStandardMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.76, roughness: 0.25 });
        const negMat = new T.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.76, roughness: 0.25 });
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
        stageCaption.textContent = spec.label_th + ' (สีต่างกันแทนเฟส + และ - ของฟังก์ชันคลื่น)';
      } else {
        const spec = logic.getCrystalLatticeSpec(item.crystal);
        if (!spec.atoms.length) {
          const noteGeo = new T.OctahedronGeometry(0.8, 0);
          const noteMat = new T.MeshBasicMaterial({ color: 0x64748b, wireframe: true });
          group.add(new T.Mesh(noteGeo, noteMat));
          stageCaption.textContent = `${item.symbol}: ${spec.label_th}`;
        } else {
          const roleColors = { corner: 0x38bdf8, face: 0x2dd4bf, center: 0xf59e0b };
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
            const bondMat = new T.LineBasicMaterial({ color: 0xf59e0b });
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
        infoBody.replaceChildren(
          kv([
            ['เลขอะตอม / มวลอะตอม', `${item.z} / ${item.mass}`],
            ['คาบ / หมู่ / บล็อก', `${item.period} / ${item.group} / ${item.block}`],
            ['อิเล็กตรอนในแต่ละชั้น', item.shells.join(', ')],
            ['เวเลนซ์อิเล็กตรอน', item.valence],
            [`สถานะที่ ${tempK} K`, curPhase],
            ['สถานะที่ 298 K', phaseLabel[logic.getPhaseAtTemperature(item, 298)]],
            ['โครงสร้างผลึก', item.crystal],
            ['การใช้งานหลัก', item.uses_th]
          ])
        );
      } else {
        infoBody.replaceChildren(
          kv([
            ['การจัดเรียงอิเล็กตรอน', item.config],
            ['ออร์บิทัลชั้นนอกสุด', item.outer_orbital.subshell],
            ['รัศมีอะตอม (pm)', item.radius_pm],
            ['IE1 (kJ/mol)', item.ie1_kj],
            ['EN (Pauling)', item.en_pauling],
            ['เลขออกซิเดชัน', item.oxidation_states.join(', ')],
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
      ? new MutationObserver(() => paintCells())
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
    rebuild3D();
    return { dispose };
  }

  host.StemPeriodicApp = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
