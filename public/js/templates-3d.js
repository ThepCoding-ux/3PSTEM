(function (host) {
  const GEOMETRY_SLICER_HTML = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 13px/1.45 system-ui, sans-serif; }
  .shell { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(210px, 1fr); gap: 10px; padding: 10px; min-height: 460px; }
  .stage-wrap { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  #stage3d { width: 100%; height: 390px; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 10px; }
  label { display: grid; gap: 4px; color: var(--secondary); font-size: 12px; }
  .val { color: var(--accent); font-family: ui-monospace, monospace; }
  .slice-box { display: grid; place-items: center; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 6px; }
  .readout { margin: 0; font-size: 12px; color: var(--secondary); }
  @media (max-width: 680px) { .shell { grid-template-columns: 1fr; } #stage3d { height: 290px; } }
</style>
</head>
<body>
<section class="shell">
  <div class="stage-wrap">
    <div id="stage3d" aria-label="แบบจำลองเรขาคณิต 3 มิติพร้อมระนาบตัด"></div>
    <div id="toolbar"></div>
  </div>
  <aside class="panel">
    <label>รูปทรงเรขาคณิต
      <select id="shape">
        <option value="cube">ลูกบาศก์ (Cube)</option>
        <option value="pyramid">พีระมิดฐานสี่เหลี่ยม</option>
        <option value="cylinder">ทรงกระบอก (Cylinder)</option>
        <option value="cone">กรวย (Cone)</option>
      </select>
    </label>
    <label>ระดับระนาบตัด y = <span id="hVal" class="val">0.00</span>
      <input id="height" type="range" min="-1.4" max="1.4" step="0.05" value="0">
    </label>
    <label>มุมเอียงระนาบ <span id="tVal" class="val">0 deg</span>
      <input id="tilt" type="range" min="-45" max="45" step="1" value="0">
    </label>
    <div class="slice-box">
      <canvas id="cross2d" width="180" height="150" aria-label="รูปหน้าตัด 2 มิติ"></canvas>
    </div>
    <p id="metrics" class="readout"></p>
  </aside>
</section>
<script type="module">
  const THREE = window.THREE;
  const Stem3D = window.Stem3D;
  const stage = Stem3D.createStage(document.getElementById('stage3d'), { autoPlay: true, clipping: true, preset: 'isometric' });
  stage.scene.add(Stem3D.createGrid(8, 8));
  stage.scene.add(Stem3D.createAxes(3.1));

  const slicer = Stem3D.createClippingPlane([0, 1, 0], 0, { visualSize: 4.2, color: 0x38bdf8, opacity: 0.22 });
  stage.scene.add(slicer.helperMesh);

  const solidMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf, roughness: 0.35, metalness: 0.1,
    side: THREE.DoubleSide, clippingPlanes: [slicer.plane], transparent: true, opacity: 0.9
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, wireframe: true, transparent: true, opacity: 0.18 });

  const shapeGroup = new THREE.Group();
  stage.scene.add(shapeGroup);

  const shapeSel = document.getElementById('shape');
  const hInput = document.getElementById('height');
  const tInput = document.getElementById('tilt');
  const hVal = document.getElementById('hVal');
  const tVal = document.getElementById('tVal');
  const metrics = document.getElementById('metrics');
  const ctx = document.getElementById('cross2d').getContext('2d');

  function makeGeo(kind) {
    if (kind === 'pyramid') return new THREE.ConeGeometry(1.75, 2.8, 4);
    if (kind === 'cylinder') return new THREE.CylinderGeometry(1.25, 1.25, 2.8, 36);
    if (kind === 'cone') return new THREE.ConeGeometry(1.45, 2.8, 36);
    return new THREE.BoxGeometry(2.4, 2.4, 2.4);
  }

  let currentMesh = null;
  let currentWire = null;
  function rebuildShape() {
    if (currentMesh) {
      shapeGroup.remove(currentMesh, currentWire);
      currentMesh.geometry.dispose();
    }
    const geo = makeGeo(shapeSel.value);
    currentMesh = new THREE.Mesh(geo, solidMat);
    currentWire = new THREE.Mesh(geo, wireMat);
    if (shapeSel.value === 'pyramid') {
      currentMesh.rotation.y = Math.PI / 4;
      currentWire.rotation.y = Math.PI / 4;
    }
    shapeGroup.add(currentMesh, currentWire);
    updateSlice();
  }

  function updateSlice() {
    const h = Number(hInput.value);
    const deg = Number(tInput.value);
    const rad = deg * Math.PI / 180;
    hVal.textContent = h.toFixed(2);
    tVal.textContent = deg + ' deg';
    slicer.setNormal([Math.sin(rad), -Math.cos(rad), 0], h * Math.cos(rad));

    ctx.clearRect(0, 0, 180, 150);
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(45,212,191,0.28)';
    ctx.lineWidth = 2;
    const cx = 90, cy = 75;
    const kind = shapeSel.value;
    let areaText = '';
    if (kind === 'cube') {
      const half = 1.2;
      const w = half * 2;
      const d = Math.max(0.2, Math.min(3.4, w / Math.max(0.35, Math.cos(rad))));
      const pw = Math.min(110, w * 32), ph = Math.min(110, d * 32);
      ctx.fillRect(cx - pw / 2, cy - ph / 2, pw, ph);
      ctx.strokeRect(cx - pw / 2, cy - ph / 2, pw, ph);
      areaText = 'พื้นที่หน้าตัดประมาณ ' + (w * d).toFixed(2) + ' ตร.หน่วย';
    } else if (kind === 'pyramid') {
      const ratio = Math.max(0, Math.min(1, (1.4 - h) / 2.8));
      const side = ratio * 2.47;
      const px = side * 34;
      ctx.fillRect(cx - px / 2, cy - px / 2, px, px);
      ctx.strokeRect(cx - px / 2, cy - px / 2, px, px);
      areaText = 'หน้าตัดสี่เหลี่ยม · พื้นที่ ' + (side * side).toFixed(2) + ' ตร.หน่วย';
    } else if (kind === 'cylinder') {
      const rx = 1.25;
      const ry = Math.min(2.1, rx / Math.max(0.45, Math.cos(rad)));
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 32, ry * 32, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      areaText = (deg === 0 ? 'หน้าตัดวงกลม' : 'หน้าตัดวงรี') + ' · พื้นที่ ' + (Math.PI * rx * ry).toFixed(2);
    } else {
      const ratio = Math.max(0, Math.min(1, (1.4 - h) / 2.8));
      const r = ratio * 1.45;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 34, r * 34 * (1 / Math.max(0.55, Math.cos(rad))), 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      areaText = (deg === 0 ? 'หน้าตัดวงกลม' : 'ภาคตัดกรวย') + ' · พื้นที่ ' + (Math.PI * r * r).toFixed(2);
    }
    metrics.textContent = areaText;
    stage.renderNow();
  }

  shapeSel.addEventListener('change', rebuildShape);
  hInput.addEventListener('input', updateSlice);
  tInput.addEventListener('input', updateSlice);
  stage.mountToolbar(document.getElementById('toolbar'), { playback: true, presets: true });

  stage.playback.pause();
  stage.onFrame((_dt, t) => {
    if (stage.playback.getState().playing) {
      hInput.value = (Math.sin(t * 1.1) * 1.15).toFixed(2);
      updateSlice();
    }
  });
  stage.onDispose(() => {
    slicer.dispose();
    solidMat.dispose();
    wireMat.dispose();
  });

  rebuildShape();
</script>
</body>
</html>`;

  const PHYSICS_PROJECTILE_HTML = `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 13px/1.45 system-ui, sans-serif; }
  .shell { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(220px, 1fr); gap: 10px; padding: 10px; min-height: 460px; }
  .stage-wrap { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  #stage3d { width: 100%; height: 390px; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  label { display: grid; gap: 3px; color: var(--secondary); font-size: 12px; }
  .val { color: var(--accent); font-family: ui-monospace, monospace; }
  canvas#plot2d { width: 100%; height: 115px; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; }
  .readout { margin: 0; font-size: 12px; color: var(--secondary); font-family: ui-monospace, monospace; }
  @media (max-width: 680px) { .shell { grid-template-columns: 1fr; } #stage3d { height: 290px; } }
</style>
</head>
<body>
<section class="shell">
  <div class="stage-wrap">
    <div id="stage3d" aria-label="การเคลื่อนที่แบบโปรเจกไทล์ 3 มิติพร้อมเวกเตอร์ความเร็วและลม"></div>
    <div id="toolbar"></div>
  </div>
  <aside class="panel">
    <label>ความเร็วต้น v0 = <span id="v0Val" class="val">18 m/s</span>
      <input id="v0" type="range" min="8" max="28" step="1" value="18">
    </label>
    <label>มุมเงย theta = <span id="angVal" class="val">45 deg</span>
      <input id="ang" type="range" min="15" max="75" step="1" value="45">
    </label>
    <label>แรงลมด้านข้าง ax = <span id="windVal" class="val">0.0 m/s2</span>
      <input id="wind" type="range" min="-4" max="4" step="0.2" value="0">
    </label>
    <label>แรงโน้มถ่วง g = <span id="gVal" class="val">9.8 m/s2</span>
      <input id="g" type="range" min="1.6" max="20" step="0.2" value="9.8">
    </label>
    <canvas id="plot2d" width="240" height="115" aria-label="กราฟความสูงตามเวลา"></canvas>
    <p id="readout" class="readout"></p>
  </aside>
</section>
<script type="module">
  const THREE = window.THREE;
  const Stem3D = window.Stem3D;
  const stage = Stem3D.createStage(document.getElementById('stage3d'), { autoPlay: true, preset: 'isometric', cameraPos: [10, 7, 13] });
  const grid = Stem3D.createGrid(18, 18);
  grid.position.set(4, 0, 0);
  stage.scene.add(grid, Stem3D.createAxes(4.2));

  const ballGeo = new THREE.SphereGeometry(0.28, 22, 16);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.28, metalness: 0.2 });
  const ball = new THREE.Mesh(ballGeo, ballMat);
  stage.scene.add(ball);

  const trailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
  const trailGeo = new THREE.BufferGeometry();
  const trailLine = new THREE.Line(trailGeo, trailMat);
  stage.scene.add(trailLine);

  let vArrow = null;
  let aArrow = null;

  const v0El = document.getElementById('v0');
  const angEl = document.getElementById('ang');
  const windEl = document.getElementById('wind');
  const gEl = document.getElementById('g');
  const v0Val = document.getElementById('v0Val');
  const angVal = document.getElementById('angVal');
  const windVal = document.getElementById('windVal');
  const gVal = document.getElementById('gVal');
  const readout = document.getElementById('readout');
  const pCtx = document.getElementById('plot2d').getContext('2d');

  const scale = 0.28;
  function getParams() {
    const v0 = Number(v0El.value);
    const rad = Number(angEl.value) * Math.PI / 180;
    const az = Number(windEl.value);
    const g = Number(gEl.value);
    const vx0 = v0 * Math.cos(rad);
    const vy0 = v0 * Math.sin(rad);
    const tFlight = Math.max(0.2, (2 * vy0) / g);
    return { v0, rad, vx0, vy0, az, g, tFlight };
  }

  function posAt(p, t) {
    return [
      p.vx0 * t * scale,
      Math.max(0, (p.vy0 * t - 0.5 * p.g * t * t) * scale),
      0.5 * p.az * t * t * scale
    ];
  }

  function updateTrailAndPlot(tNow) {
    const p = getParams();
    v0Val.textContent = p.v0 + ' m/s';
    angVal.textContent = angEl.value + ' deg';
    windVal.textContent = p.az.toFixed(1) + ' m/s2';
    gVal.textContent = p.g.toFixed(1) + ' m/s2';

    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const ti = (i / 48) * p.tFlight;
      pts.push(new THREE.Vector3(...posAt(p, ti)));
    }
    trailGeo.setFromPoints(pts);

    const t = tNow % p.tFlight;
    const pos = posAt(p, t);
    ball.position.set(...pos);

    const vx = p.vx0, vy = p.vy0 - p.g * t, vz = p.az * t;
    if (vArrow) { Stem3D.disposeObject3D?.(vArrow); stage.scene.remove(vArrow); }
    if (aArrow) { Stem3D.disposeObject3D?.(aArrow); stage.scene.remove(aArrow); }
    vArrow = Stem3D.createVectorArrow(pos, [vx * 0.12, vy * 0.12, vz * 0.12], { mode: 'dir', color: 0xf59e0b, label: 'v' });
    aArrow = Stem3D.createVectorArrow(pos, [0, -p.g * 0.14, p.az * 0.14], { mode: 'dir', color: 0xf87171, label: 'a' });
    stage.scene.add(vArrow, aArrow);

    const maxY = Math.max(1, (p.vy0 * p.vy0) / (2 * p.g));
    pCtx.clearRect(0, 0, 240, 115);
    pCtx.strokeStyle = '#334155';
    pCtx.strokeRect(20, 10, 210, 86);
    pCtx.strokeStyle = '#2dd4bf';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const ti = (i / 40) * p.tFlight;
      const yi = Math.max(0, p.vy0 * ti - 0.5 * p.g * ti * ti);
      const px = 20 + (i / 40) * 210;
      const py = 96 - (yi / maxY) * 80;
      if (i === 0) pCtx.moveTo(px, py); else pCtx.lineTo(px, py);
    }
    pCtx.stroke();
    const curX = 20 + (t / p.tFlight) * 210;
    const curY = 96 - (Math.max(0, p.vy0 * t - 0.5 * p.g * t * t) / maxY) * 80;
    pCtx.fillStyle = '#f59e0b';
    pCtx.beginPath(); pCtx.arc(curX, curY, 4, 0, Math.PI * 2); pCtx.fill();

    readout.textContent = 't=' + t.toFixed(2) + 's · T=' + p.tFlight.toFixed(2) + 's · Hmax=' + maxY.toFixed(1) + 'm';
    stage.renderNow();
  }

  for (const el of [v0El, angEl, windEl, gEl]) {
    el.addEventListener('input', () => updateTrailAndPlot(stage.playback.getState().elapsed));
  }
  stage.mountToolbar(document.getElementById('toolbar'), { playback: true, presets: true });
  stage.onFrame((_dt, elapsed) => updateTrailAndPlot(elapsed));
  stage.onDispose(() => {
    ballGeo.dispose();
    ballMat.dispose();
    trailGeo.dispose();
    trailMat.dispose();
  });
  updateTrailAndPlot(0);
</script>
</body>
</html>`;

  const TEMPLATES = [
    {
      id: 'builtin-3d-geometry-slicer',
      subject_id: 'math',
      chapter_id: 'math.geometry',
      renderer: 'interactive_html',
      visibility: 'always',
      starter: true,
      builtin_3d: true,
      question_title: 'เรขาคณิต 3 มิติ และระนาบตัดหน้าตัด (Cross-Section Slicer)',
      spec: {
        title: '3D Geometry Cross-Section Slicer',
        html: GEOMETRY_SLICER_HTML,
        libs: ['three'],
        height: 490,
        summary: 'หมุนสำรวจรูปทรงเรขาคณิต 3 มิติ เลื่อนและเอียงระนาบตัดเพื่อดูรูปหน้าตัดและพื้นที่หน้าตัดแบบเรียลไทม์'
      }
    },
    {
      id: 'builtin-3d-physics-projectile',
      subject_id: 'physics',
      chapter_id: 'physics.mechanics',
      renderer: 'interactive_html',
      visibility: 'always',
      starter: true,
      builtin_3d: true,
      question_title: 'ฟิสิกส์ 3D Projectile และเวกเตอร์ความเร็ว/ความเร่ง',
      spec: {
        title: '3D Projectile and Vector Field Lab',
        html: PHYSICS_PROJECTILE_HTML,
        libs: ['three'],
        height: 490,
        summary: 'ปรับความเร็วต้น มุมเงย แรงลม และแรงโน้มถ่วง พร้อมแอนิเมชันวิถี 3 มิติ เวกเตอร์ความเร็ว ความเร่ง และกราฟเวลา'
      }
    }
  ];

  const api = { TEMPLATES };
  host.StemTemplates3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
