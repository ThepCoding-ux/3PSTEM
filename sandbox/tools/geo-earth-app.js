(function (host) {
  'use strict';

  function makeEl(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function buildEarthTexture(THREE, logic, opts = {}) {
    const showClimate = Boolean(opts.showClimate);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const isCream = document.documentElement?.dataset?.theme === 'cream';

    ctx.fillStyle = isCream ? '#2c6b8e' : '#0f2942';
    ctx.fillRect(0, 0, 512, 256);

    if (showClimate) {
      for (const band of logic.CLIMATE_BANDS) {
        const yTopNorth = ((90 - band.maxLat) / 180) * 256;
        const yBotNorth = ((90 - band.minLat) / 180) * 256;
        const yTopSouth = ((90 + band.minLat) / 180) * 256;
        const yBotSouth = ((90 + band.maxLat) / 180) * 256;
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = band.color;
        ctx.fillRect(0, yTopNorth, 512, yBotNorth - yTopNorth);
        ctx.fillRect(0, yTopSouth, 512, yBotSouth - yTopSouth);
      }
      ctx.globalAlpha = 1;
    }

    const toXY = (lat, lon) => [((lon + 180) / 360) * 512, ((90 - lat) / 180) * 256];

    ctx.fillStyle = isCream ? '#4d7c5c' : '#264d42';
    ctx.strokeStyle = isCream ? '#7ba687' : '#3d7a67';
    ctx.lineWidth = 1.5;
    for (const poly of logic.CONTINENTS) {
      ctx.beginPath();
      poly.forEach(([lat, lon], idx) => {
        const [x, y] = toXY(lat, lon);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Mountain relief highlight near Himalayas and Andes
    ctx.fillStyle = isCream ? '#c4a97d' : '#7a6850';
    for (const [lat, lon, r] of [[29, 86, 12], [-20, -68, 9], [45, 10, 7]]) {
      const [x, y] = toXY(lat, lon);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle lat/lon graticule on texture
    ctx.strokeStyle = isCream ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 0.8;
    for (let lat = -60; lat <= 60; lat += 30) {
      const [, y] = toXY(lat, 0);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let lon = -150; lon <= 180; lon += 30) {
      const [x] = toXY(0, lon);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    // Equator emphasis
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.65)';
    ctx.lineWidth = 1.4;
    const [, eqY] = toXY(0, 0);
    ctx.beginPath();
    ctx.moveTo(0, eqY);
    ctx.lineTo(512, eqY);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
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

  function mount(container) {
    if (!container) return null;
    const logic = host.StemGeoEarthLogic;
    const Stem3D = host.Stem3D;
    const THREE = host.THREE || Stem3D?.THREE;
    if (!logic || !Stem3D || !THREE) {
      container.replaceChildren(makeEl('p', 'ไม่สามารถโหลดเอนจิน 3D Geo Earth ได้'));
      return null;
    }
    const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let showPlates = true;
    let showClimate = false;
    let depthLevel = 'L2_HS';
    let selectedId = logic.LANDMARKS[0].id;
    let autoSpin = !reducedMotion;
    let globeGroup = null;
    let earthTex = null;
    let disposed = false;

    const shell = makeEl('section', null, 'geo-shell');
    const style = makeEl('style');
    style.textContent = [
      '.geo-shell{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(240px,1fr);gap:10px;padding:8px;font-family:"Anuphan",system-ui,sans-serif}',
      '.geo-stage{width:100%;height:420px;border:1px solid var(--border);border-radius:10px;overflow:hidden}',
      '.geo-panel{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}',
      '.geo-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.geo-pins{display:flex;flex-wrap:wrap;gap:6px}',
      '.geo-pins button[aria-pressed="true"],.geo-row button[aria-pressed="true"]{border-color:var(--accent);color:var(--accent)}',
      '.geo-note{margin:0;font-size:13px;line-height:1.5;color:var(--secondary)}',
      '@media(max-width:700px){.geo-shell{grid-template-columns:1fr}.geo-stage{height:300px}}',
      '@media(prefers-reduced-motion:reduce){.geo-shell *{transition:none!important}}'
    ].join('\n');

    const leftCol = makeEl('div');
    const stageHost = makeEl('div', null, 'geo-stage');
    const toolbar = makeEl('div', null, 'geo-row');
    toolbar.style.marginTop = '6px';
    leftCol.append(stageHost, toolbar);

    const panel = makeEl('aside', null, 'geo-panel');
    panel.append(makeEl('strong', '3D Earth Relief & Tectonics Globe'));

    const toggles = makeEl('div', null, 'geo-row');
    const plateBtn = makeEl('button', 'แนวแผ่นเปลือกโลก');
    plateBtn.type = 'button';
    plateBtn.setAttribute('aria-pressed', String(showPlates));
    const climateBtn = makeEl('button', 'เขตภูมิอากาศ');
    climateBtn.type = 'button';
    climateBtn.setAttribute('aria-pressed', String(showClimate));
    const spinBtn = makeEl('button', autoSpin ? 'หยุดหมุนโลก' : 'หมุนโลกอัตโนมัติ');
    spinBtn.type = 'button';
    spinBtn.setAttribute('aria-pressed', String(autoSpin));
    const depthSel = document.createElement('select');
    depthSel.setAttribute('aria-label', 'ระดับความลึกเนื้อหา');
    for (const [v, l] of [['L1_BASIC', 'L1 พื้นฐาน'], ['L2_HS', 'L2 ม.ปลาย'], ['L3_OLYMPIAD', 'L3 โอลิมปิก'], ['L4_UNI', 'L4 มหาวิทยาลัย']]) {
      depthSel.add(new Option(l, v));
    }
    depthSel.value = depthLevel;
    toggles.append(plateBtn, climateBtn, spinBtn, depthSel);

    const pinRow = makeEl('div', null, 'geo-pins');
    const infoTitle = makeEl('h4');
    infoTitle.style.margin = '4px 0 0';
    const infoMeta = makeEl('p', null, 'geo-note');
    const infoText = makeEl('p', null, 'geo-note');

    panel.append(toggles, makeEl('small', 'เลือกจุดสำคัญบนโลก:'), pinRow, infoTitle, infoMeta, infoText);
    shell.append(style, leftCol, panel);
    container.replaceChildren(shell);

    const stage = Stem3D.createStage(stageHost, { grid: false, axes: false, cameraPos: [0, 1.8, 5.2], autoPlay: autoSpin });
    stage.mountToolbar(toolbar, { playback: false, presets: true });

    const RADIUS = 2.0;

    function updateInfo() {
      const lm = logic.LANDMARKS.find(x => x.id === selectedId) || logic.LANDMARKS[0];
      const zone = logic.classifyClimateZone(lm.lat);
      infoTitle.textContent = lm.name_th;
      infoMeta.textContent = 'พิกัด ' + lm.lat.toFixed(2) + '°, ' + lm.lon.toFixed(2) + '° · ความสูง ' + lm.elevation_m.toLocaleString('en-US') + ' ม. · ' + zone.label_th;
      infoText.textContent = lm.notes[depthLevel] || lm.notes.L2_HS;
      for (const b of pinRow.querySelectorAll('button')) {
        b.setAttribute('aria-pressed', String(b.dataset.id === lm.id));
      }
    }

    function clearGlobe() {
      if (globeGroup) {
        stage.scene.remove(globeGroup);
        disposeObjectTree(globeGroup);
        globeGroup = null;
      }
      if (earthTex) {
        earthTex.dispose();
        earthTex = null;
      }
    }

    function rebuildGlobe() {
      if (disposed) return;
      clearGlobe();
      globeGroup = new THREE.Group();

      earthTex = buildEarthTexture(THREE, logic, { showClimate });
      const sphereGeo = new THREE.SphereGeometry(RADIUS, 48, 32);
      const sphereMat = new THREE.MeshStandardMaterial({
        map: earthTex,
        roughness: 0.78,
        metalness: 0.08
      });
      globeGroup.add(new THREE.Mesh(sphereGeo, sphereMat));

      if (showPlates) {
        for (const plate of logic.TECTONIC_PLATES) {
          const pts = plate.points.map(([lat, lon]) => {
            const p = logic.latLonToVec3(lat, lon, RADIUS + 0.03);
            return new THREE.Vector3(p.x, p.y, p.z);
          });
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(plate.color) });
          globeGroup.add(new THREE.Line(lineGeo, lineMat));
        }
      }

      for (const lm of logic.LANDMARKS) {
        const isSel = lm.id === selectedId;
        const p = logic.latLonToVec3(lm.lat, lm.lon, RADIUS + 0.08);
        const pinGeo = new THREE.SphereGeometry(isSel ? 0.08 : 0.05, 14, 12);
        const pinMat = new THREE.MeshStandardMaterial({
          color: isSel ? 0x2dd4bf : (lm.elevation_m < 0 ? 0x38bdf8 : 0xf59e0b),
          emissive: isSel ? 0x0f766e : 0x000000,
          emissiveIntensity: isSel ? 0.65 : 0
        });
        const pin = new THREE.Mesh(pinGeo, pinMat);
        pin.position.set(p.x, p.y, p.z);
        globeGroup.add(pin);
      }

      stage.scene.add(globeGroup);
      stage.requestRender?.();
    }

    for (const lm of logic.LANDMARKS) {
      const btn = makeEl('button', lm.name_th);
      btn.type = 'button';
      btn.dataset.id = lm.id;
      btn.addEventListener('click', () => {
        selectedId = lm.id;
        rebuildGlobe();
        updateInfo();
      });
      pinRow.append(btn);
    }

    plateBtn.addEventListener('click', () => {
      showPlates = !showPlates;
      plateBtn.setAttribute('aria-pressed', String(showPlates));
      rebuildGlobe();
    });
    climateBtn.addEventListener('click', () => {
      showClimate = !showClimate;
      climateBtn.setAttribute('aria-pressed', String(showClimate));
      rebuildGlobe();
    });
    spinBtn.addEventListener('click', () => {
      autoSpin = !autoSpin;
      spinBtn.textContent = autoSpin ? 'หยุดหมุนโลก' : 'หมุนโลกอัตโนมัติ';
      spinBtn.setAttribute('aria-pressed', String(autoSpin));
      if (autoSpin) stage.playback?.play?.();
      else stage.playback?.pause?.();
    });
    depthSel.addEventListener('change', () => {
      depthLevel = depthSel.value;
      updateInfo();
    });

    stage.onFrame?.(dt => {
      if (globeGroup && autoSpin && !reducedMotion) {
        globeGroup.rotation.y += dt * 0.22;
      }
    });

    rebuildGlobe();
    updateInfo();

    const dispose = () => {
      if (disposed) return;
      disposed = true;
      window.removeEventListener('3pstem:dispose', dispose);
      clearGlobe();
      stage.dispose?.();
    };
    window.addEventListener('3pstem:dispose', dispose);
    return { dispose };
  }

  const api = { mount };
  host.StemGeoEarthApp = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
