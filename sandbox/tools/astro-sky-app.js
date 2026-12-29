(function (host) {
  'use strict';

  function makeEl(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function disposeObjectTree(obj) {
    if (!obj || typeof obj.traverse !== 'function') return;
    obj.traverse(node => {
      if (node.geometry?.dispose) node.geometry.dispose();
      const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      for (const m of mats) {
        if (m?.map?.dispose) m.map.dispose();
        if (m?.dispose) m.dispose();
      }
    });
  }

  function buildCirclePoints(THREE, radius, segments, tiltRad = 0) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const x = radius * Math.cos(a);
      const z = radius * Math.sin(a);
      const y = z * Math.sin(tiltRad);
      pts.push(new THREE.Vector3(x, y, z * Math.cos(tiltRad)));
    }
    return pts;
  }

  function mount(container) {
    if (!container) return null;
    const logic = host.StemAstroSkyLogic;
    const Stem3D = host.Stem3D;
    const THREE = host.THREE || Stem3D?.THREE;
    if (!logic || !Stem3D || !THREE) {
      container.replaceChildren(makeEl('p', 'ไม่สามารถโหลดเอนจิน 3D Astro Sky ได้'));
      return null;
    }
    const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let latDeg = 13.75;
    let lstHours = 6;
    let depthLevel = 'L2_HS';
    let selectedId = logic.CONSTELLATIONS[0].id;
    let quizMode = false;
    let quiz = null;
    let activeQuizItem = null;
    let skyGroup = null;
    let horizonGroup = null;
    let disposed = false;

    const shell = makeEl('section', null, 'astro-shell');
    const style = makeEl('style');
    style.textContent = [
      '.astro-shell{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(240px,1fr);gap:10px;padding:8px;font-family:"Anuphan",system-ui,sans-serif}',
      '.astro-stage{width:100%;height:420px;border:1px solid var(--border);border-radius:10px;overflow:hidden}',
      '.astro-panel{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}',
      '.astro-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.astro-grid{display:flex;flex-wrap:wrap;gap:6px}',
      '.astro-grid button[aria-pressed="true"],.astro-row button[aria-pressed="true"]{border-color:var(--accent);color:var(--accent)}',
      '.astro-note{margin:0;font-size:13px;line-height:1.5;color:var(--secondary)}',
      '.astro-slider{display:grid;gap:2px;font-size:12px}',
      '@media(max-width:700px){.astro-shell{grid-template-columns:1fr}.astro-stage{height:300px}}',
      '@media(prefers-reduced-motion:reduce){.astro-shell *{transition:none!important}}'
    ].join('\n');

    const leftCol = makeEl('div');
    const stageHost = makeEl('div', null, 'astro-stage');
    const toolbar = makeEl('div', null, 'astro-row');
    toolbar.style.marginTop = '6px';
    leftCol.append(stageHost, toolbar);

    const panel = makeEl('aside', null, 'astro-panel');
    panel.append(makeEl('strong', '3D Celestial Sphere & Star Map'));

    const latLabel = makeEl('span', 'ละติจูดผู้สังเกต: ' + latDeg.toFixed(1) + '°');
    const latInput = document.createElement('input');
    latInput.type = 'range'; latInput.min = '-90'; latInput.max = '90'; latInput.step = '0.5'; latInput.value = String(latDeg);
    const latWrap = makeEl('label', null, 'astro-slider');
    latWrap.append(latLabel, latInput);

    const lstLabel = makeEl('span', 'เวลาดาราคติ (LST): ' + lstHours.toFixed(1) + ' ชม.');
    const lstInput = document.createElement('input');
    lstInput.type = 'range'; lstInput.min = '0'; lstInput.max = '24'; lstInput.step = '0.25'; lstInput.value = String(lstHours);
    const lstWrap = makeEl('label', null, 'astro-slider');
    lstWrap.append(lstLabel, lstInput);

    const controlsRow = makeEl('div', null, 'geo-row astro-row');
    const modeBtn = makeEl('button', 'โหมด Quiz ทายกลุ่มดาว');
    modeBtn.type = 'button';
    modeBtn.setAttribute('aria-pressed', 'false');
    const depthSel = document.createElement('select');
    depthSel.setAttribute('aria-label', 'ระดับความลึกดาราศาสตร์');
    for (const [v, l] of [['L1_BASIC', 'L1 พื้นฐาน'], ['L2_HS', 'L2 ม.ปลาย'], ['L3_OLYMPIAD', 'L3 โอลิมปิก'], ['L4_UNI', 'L4 มหาวิทยาลัย']]) {
      depthSel.add(new Option(l, v));
    }
    depthSel.value = depthLevel;
    controlsRow.append(modeBtn, depthSel);

    const listRow = makeEl('div', null, 'astro-grid');
    const infoTitle = makeEl('h4');
    infoTitle.style.margin = '4px 0 0';
    const infoMeta = makeEl('p', null, 'astro-note');
    const infoText = makeEl('p', null, 'astro-note');
    const quizBox = makeEl('div', null, 'astro-grid');
    quizBox.hidden = true;
    const quizStatus = makeEl('p', null, 'astro-note');

    panel.append(latWrap, lstWrap, controlsRow, listRow, infoTitle, infoMeta, infoText, quizBox, quizStatus);
    shell.append(style, leftCol, panel);
    container.replaceChildren(shell);

    const stage = Stem3D.createStage(stageHost, { grid: false, axes: false, cameraPos: [0, 2.2, 6.2], autoPlay: false });
    stage.mountToolbar(toolbar, { playback: false, presets: true });

    const RADIUS = 2.6;

    function clearSky() {
      if (skyGroup) {
        stage.scene.remove(skyGroup);
        disposeObjectTree(skyGroup);
        skyGroup = null;
      }
    }

    function clearHorizon() {
      if (horizonGroup) {
        stage.scene.remove(horizonGroup);
        disposeObjectTree(horizonGroup);
        horizonGroup = null;
      }
    }

    function rebuildSky() {
      if (disposed) return;
      clearSky();
      skyGroup = new THREE.Group();

      // Wireframe celestial sphere shell
      const shellGeo = new THREE.SphereGeometry(RADIUS, 24, 16);
      const shellMat = new THREE.MeshBasicMaterial({ color: 0x334155, wireframe: true, transparent: true, opacity: 0.16 });
      skyGroup.add(new THREE.Mesh(shellGeo, shellMat));

      // Celestial equator (cyan) & ecliptic (23.44 deg amber)
      const eqGeo = new THREE.BufferGeometry().setFromPoints(buildCirclePoints(THREE, RADIUS, 96, 0));
      skyGroup.add(new THREE.Line(eqGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
      const ecGeo = new THREE.BufferGeometry().setFromPoints(buildCirclePoints(THREE, RADIUS, 96, 23.44 * Math.PI / 180));
      skyGroup.add(new THREE.Line(ecGeo, new THREE.LineBasicMaterial({ color: 0xf59e0b })));

      // NCP & SCP markers
      const poleGeo = new THREE.SphereGeometry(0.08, 12, 10);
      const ncpMesh = new THREE.Mesh(poleGeo, new THREE.MeshBasicMaterial({ color: 0x2dd4bf }));
      ncpMesh.position.set(0, RADIUS, 0);
      skyGroup.add(ncpMesh);
      const scpMesh = new THREE.Mesh(poleGeo.clone(), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      scpMesh.position.set(0, -RADIUS, 0);
      skyGroup.add(scpMesh);

      for (const c of logic.CONSTELLATIONS) {
        const active = c.id === selectedId;
        const colorHex = active ? 0x2dd4bf : 0x94a3b8;
        const starPositions = c.stars.map(st => logic.raDecToVec3(st.raHours, st.decDeg, RADIUS - 0.02));
        for (let i = 0; i < starPositions.length; i++) {
          const p = starPositions[i];
          const size = active ? 0.07 : 0.04;
          const sg = new THREE.SphereGeometry(size, 10, 8);
          const sm = new THREE.MeshBasicMaterial({ color: active ? 0xfffbeb : 0xe2e8f0 });
          const mesh = new THREE.Mesh(sg, sm);
          mesh.position.set(p.x, p.y, p.z);
          skyGroup.add(mesh);
        }
        for (const [a, b] of c.edges) {
          const pa = starPositions[a];
          const pb = starPositions[b];
          const lg = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(pa.x, pa.y, pa.z),
            new THREE.Vector3(pb.x, pb.y, pb.z)
          ]);
          const lm = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: active ? 1 : 0.45 });
          skyGroup.add(new THREE.Line(lg, lm));
        }
      }

      stage.scene.add(skyGroup);
      stage.requestRender?.();
    }

    function rebuildHorizon() {
      if (disposed) return;
      clearHorizon();
      horizonGroup = new THREE.Group();
      const n = logic.lstLatitudeToHorizonNormal(lstHours, latDeg);
      const normalVec = new THREE.Vector3(n.x, n.y, n.z).normalize();
      const diskGeo = new THREE.CircleGeometry(RADIUS * 0.99, 48);
      const diskMat = new THREE.MeshBasicMaterial({
        color: 0x0f766e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14
      });
      const disk = new THREE.Mesh(diskGeo, diskMat);
      disk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normalVec);
      horizonGroup.add(disk);
      stage.scene.add(horizonGroup);
      stage.requestRender?.();
    }

    function updateInfo() {
      const c = logic.CONSTELLATIONS.find(x => x.id === selectedId) || logic.CONSTELLATIONS[0];
      const visCount = c.stars.filter(st => logic.isStarAboveHorizon(st, lstHours, latDeg)).length;
      if (quizMode && activeQuizItem) {
        infoTitle.textContent = 'ทายกลุ่มดาวที่ไฮไลต์สีฟ้าเขียวบนทรงกลมท้องฟ้า';
        infoMeta.textContent = 'ดาวเหนือขอบฟ้าปัจจุบัน: ' + visCount + '/' + c.stars.length + ' ดวง';
        infoText.textContent = 'คำใบ้: ' + c.season_th;
      } else {
        infoTitle.textContent = c.name_th;
        infoMeta.textContent = c.season_th + ' · เห็นเหนือขอบฟ้า ' + visCount + '/' + c.stars.length + ' ดวง';
        infoText.textContent = c.notes[depthLevel] || c.notes.L2_HS;
      }
      for (const b of listRow.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(!quizMode && b.dataset.id === c.id));
      }
    }

    function renderQuizPrompt() {
      if (!quiz) quiz = logic.createConstellationQuiz(logic.CONSTELLATIONS, { seed: Date.now() % 100000 });
      activeQuizItem = quiz.next();
      selectedId = activeQuizItem.target.id;
      rebuildSky();
      updateInfo();
      quizBox.replaceChildren();
      for (const opt of activeQuizItem.options) {
        const b = makeEl('button', opt.name_th);
        b.type = 'button';
        b.addEventListener('click', () => {
          const out = quiz.answer(opt.id);
          if (!out) return;
          quizStatus.textContent = (out.isCorrect ? 'ถูกต้อง! ' : 'ยังไม่ถูก (เฉลย: ' + activeQuizItem.target.name_th + ') ') +
            'Accuracy ' + out.accuracy + '% · Streak ' + out.streak;
          renderQuizPrompt();
        });
        quizBox.append(b);
      }
    }

    for (const c of logic.CONSTELLATIONS) {
      const b = makeEl('button', c.name);
      b.type = 'button';
      b.dataset.id = c.id;
      b.addEventListener('click', () => {
        if (quizMode) return;
        selectedId = c.id;
        rebuildSky();
        updateInfo();
      });
      listRow.append(b);
    }

    latInput.addEventListener('input', () => {
      latDeg = Number(latInput.value);
      latLabel.textContent = 'ละติจูดผู้สังเกต: ' + latDeg.toFixed(1) + '°';
      rebuildHorizon();
      updateInfo();
    });
    lstInput.addEventListener('input', () => {
      lstHours = Number(lstInput.value);
      lstLabel.textContent = 'เวลาดาราคติ (LST): ' + lstHours.toFixed(1) + ' ชม.';
      rebuildHorizon();
      updateInfo();
    });
    depthSel.addEventListener('change', () => {
      depthLevel = depthSel.value;
      updateInfo();
    });
    modeBtn.addEventListener('click', () => {
      quizMode = !quizMode;
      modeBtn.setAttribute('aria-pressed', String(quizMode));
      quizBox.hidden = !quizMode;
      if (quizMode) {
        quizStatus.textContent = reducedMotion ? 'โหมด Quiz พร้อม (Reduced Motion)' : 'เริ่มทายกลุ่มดาวได้เลย';
        renderQuizPrompt();
      } else {
        quizStatus.textContent = '';
        updateInfo();
      }
    });

    rebuildSky();
    rebuildHorizon();
    updateInfo();

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('3pstem:dispose', dispose);
      clearSky();
      clearHorizon();
      stage.dispose?.();
    };
    window.addEventListener('3pstem:dispose', dispose);
    return { dispose };
  }

  const api = { mount };
  host.StemAstroSkyApp = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
