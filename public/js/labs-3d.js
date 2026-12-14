(function (host) {
  const DEFAULT_PRESETS = [
    { id: 'gaussian_wave', label: 'Gaussian + wave', expr: '2.2*exp(-0.22*(x^2 + y^2)) + 0.55*sin(1.4*x)*cos(1.4*y)' },
    { id: 'gaussian_hill', label: 'Gaussian hill', expr: '2.8*exp(-0.32*(x^2 + y^2))' },
    { id: 'paraboloid', label: 'Paraboloid', expr: '2.5 - 0.25*(x^2 + y^2)' },
    { id: 'saddle', label: 'Saddle', expr: '0.28*(x^2 - y^2)' },
    { id: 'sinusoidal_landscape', label: 'Sinusoidal landscape', expr: '1.1*sin(x) + 1.1*cos(y)' },
    { id: 'mexican_hat', label: 'Mexican hat', expr: '2.6*(1 - 0.35*(x^2 + y^2))*exp(-0.18*(x^2 + y^2))' },
    { id: 'rosenbrock', label: 'Rosenbrock', expr: '0.08*(1 - x)^2 + 0.2*(y - x^2)^2' },
    { id: 'himmelblau', label: 'Himmelblau', expr: '0.03*((x^2 + y - 3)^2 + (x + y^2 - 2)^2)' },
    { id: 'ripple', label: 'Ripple', expr: '1.6*cos(sqrt(x^2 + y^2 + 0.25))' },
    { id: 'custom', label: 'Custom', expr: 'x*y*exp(-0.2*(x^2 + y^2))' }
  ];

  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const fmtNum = v => (Number.isFinite(v) ? v.toFixed(3) : '—');
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isOneClick = () => document.documentElement.dataset.theme === 'oneclick';
  const isCream = () => document.documentElement.dataset.theme === 'cream' || isOneClick();

  let threePromise = null;
  function loadThree() {
    if (!threePromise) threePromise = import('/assets/three/three.module.min.js');
    return threePromise;
  }

  function heightColor(t, cream) {
    const u = Math.max(0, Math.min(1, t));
    if (cream) {
      if (u < 0.5) {
        const k = u * 2;
        return [(30 + (15 - 30) * k) / 255, (58 + (118 - 58) * k) / 255, (95 + (110 - 95) * k) / 255];
      }
      const k = (u - 0.5) * 2;
      return [(15 + (217 - 15) * k) / 255, (118 + (119 - 118) * k) / 255, (110 + (6 - 110) * k) / 255];
    }
    // CALYSTRIA Dark: Indigo Midnight (#162a4f) -> Neon Teal (#2dd4bf) -> Icy White (#ecfeff)
    if (u < 0.55) {
      const k = u / 0.55;
      return [(22 + (45 - 22) * k) / 255, (42 + (212 - 42) * k) / 255, (79 + (191 - 79) * k) / 255];
    }
    const k = (u - 0.55) / 0.45;
    return [(45 + (236 - 45) * k) / 255, (212 + (254 - 212) * k) / 255, (191 + (255 - 191) * k) / 255];
  }

  function paintIsoFallback(canvas, fn, state) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || 560));
    const h = Math.max(240, Math.round(rect.height || 360));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = isOneClick() ? '#ffffff' : (isCream() ? '#fdfbf7' : '#05070c');
    ctx.fillRect(0, 0, w, h);

    const N = 26;
    const minR = state.range[0];
    const maxR = state.range[1];
    const span = maxR - minR || 1;
    const cosA = Math.cos(state.theta);
    const sinA = Math.sin(state.theta);
    const scale = Math.min(w, h) / (span * 1.9);

    const project = (x, y, z) => {
      const rx = x * cosA - y * sinA;
      const ry = x * sinA + y * cosA;
      const sx = w * 0.5 + rx * scale;
      const sy = h * 0.56 + ry * scale * 0.48 - z * state.zScale * scale * 0.72;
      return [sx, sy];
    };

    const grid = [];
    for (let i = 0; i <= N; i++) {
      const row = [];
      const x = minR + (i / N) * span;
      for (let j = 0; j <= N; j++) {
        const y = minR + (j / N) * span;
        const z = fn({ x, y });
        row.push(Number.isFinite(z) ? project(x, y, Math.max(-10, Math.min(10, z))) : null);
      }
      grid.push(row);
    }

    ctx.lineWidth = 1;
    ctx.strokeStyle = isCream() ? 'rgba(15, 118, 110, 0.55)' : 'rgba(45, 212, 191, 0.58)';
    for (let i = 0; i <= N; i++) {
      ctx.beginPath();
      let started = false;
      for (let j = 0; j <= N; j++) {
        const p = grid[i][j];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p[0], p[1]); started = true; }
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    for (let j = 0; j <= N; j++) {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= N; i++) {
        const p = grid[i][j];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p[0], p[1]); started = true; }
        else ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }

    const pGrad = StemMathEval.gradient2D(fn, state.probe[0], state.probe[1]);
    if (Number.isFinite(pGrad.z)) {
      const [px, py] = project(state.probe[0], state.probe[1], pGrad.z);
      ctx.fillStyle = isCream() ? '#d97706' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function mount(container, rawSpec = {}) {
    const spec = {
      title: rawSpec.title || 'CALYSTRIA 3D Surface Explorer',
      expr: rawSpec.expr || DEFAULT_PRESETS[0].expr,
      range: Array.isArray(rawSpec.range) ? [...rawSpec.range] : [-4, 4],
      zScale: Number.isFinite(rawSpec.zScale) ? rawSpec.zScale : 1,
      probe: Array.isArray(rawSpec.probe) ? [...rawSpec.probe] : [0, 0],
      presets: Array.isArray(rawSpec.presets) && rawSpec.presets.length ? rawSpec.presets : DEFAULT_PRESETS,
      caption: rawSpec.caption || ''
    };

    let compiled = StemMathEval.tryCompile(spec.expr);
    let activeFn = compiled.ok ? compiled.fn : StemMathEval.compile('0');

    const state = {
      expr: spec.expr,
      range: [spec.range[0], spec.range[1]],
      zScale: spec.zScale,
      probe: [spec.probe[0], spec.probe[1]],
      wireframe: true,
      tangentPlane: true,
      autoOrbit: !isReducedMotion(),
      theta: 0.72,
      phi: 0.96,
      radius: 11.5
    };

    const wrap = document.createElement('div');
    wrap.className = 'lab-workbench';

    // Left: 3D Stage
    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'lab-canvas';
    canvas.setAttribute('aria-label', spec.title);

    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud-top';
    const hudMode = document.createElement('span');
    hudMode.className = 'pill-tag';
    hudMode.textContent = 'WebGL 3D Surface';

    const hudBtns = document.createElement('div');
    hudBtns.className = 'lab-hud-actions';

    const mkBtn = (ico, text, onClick, pressed = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-quiet';
      b.setAttribute('aria-pressed', String(pressed));
      b.innerHTML = `${icon(ico, 14)}<span>${StemMath.escape(text)}</span>`;
      b.addEventListener('click', () => onClick(b));
      return b;
    };

    let rebuildMesh = () => {};
    let updateProbeVisual = () => {};
    let updateThemeColors = () => {};

    const orbitBtn = mkBtn(state.autoOrbit ? 'pause' : 'play', 'หมุนอัตโนมัติ', b => {
      state.autoOrbit = !state.autoOrbit;
      b.setAttribute('aria-pressed', String(state.autoOrbit));
      b.innerHTML = `${icon(state.autoOrbit ? 'pause' : 'play', 14)}<span>หมุนอัตโนมัติ</span>`;
    }, state.autoOrbit);

    const wireBtn = mkBtn('grid', 'Wireframe', b => {
      state.wireframe = !state.wireframe;
      b.setAttribute('aria-pressed', String(state.wireframe));
      updateThemeColors();
    }, true);

    const tanBtn = mkBtn('layers', 'ระนาบสัมผัส', b => {
      state.tangentPlane = !state.tangentPlane;
      b.setAttribute('aria-pressed', String(state.tangentPlane));
      updateProbeVisual();
    }, true);

    const resetBtn = mkBtn('rotateCcw', 'รีเซ็ตมุมมอง', () => {
      state.theta = 0.72;
      state.phi = 0.96;
      state.radius = 11.5;
    });

    hudBtns.append(orbitBtn, wireBtn, tanBtn, resetBtn);
    hudTop.append(hudMode, hudBtns);
    stage.append(canvas, hudTop);

    // Right: Inspector
    const inspector = document.createElement('aside');
    inspector.className = 'lab-inspector';

    const formulaCard = document.createElement('div');
    formulaCard.className = 'lab-formula-card';
    const formulaOut = document.createElement('div');
    formulaOut.className = 'lab-katex-readout';
    const refreshFormula = () => {
      const tex = `$$z = f(x, y) = ${StemMathEval.toLatex(state.expr)}$$`;
      formulaOut.innerHTML = StemMath.render(tex);
    };
    refreshFormula();
    formulaCard.append(formulaOut);

    // Expression editor
    const exprGroup = document.createElement('div');
    exprGroup.className = 'lab-control-group';
    const exprLabel = document.createElement('label');
    exprLabel.textContent = 'สมการ z = f(x, y)';
    const exprRow = document.createElement('div');
    exprRow.className = 'inline-row';
    const exprInput = document.createElement('input');
    exprInput.type = 'text';
    exprInput.className = 'mono-input';
    exprInput.value = state.expr;
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'primary';
    applyBtn.textContent = 'Apply';
    const exprErr = document.createElement('p');
    exprErr.className = 'field-error';
    exprErr.hidden = true;
    exprRow.append(exprInput, applyBtn);
    exprGroup.append(exprLabel, exprRow, exprErr);

    const presetRow = document.createElement('div');
    presetRow.className = 'chip-row';
    const syncPresetChips = () => {
      const normalized = state.expr.replace(/\s+/g, '');
      let matched = false;
      for (const btn of presetRow.querySelectorAll('button')) {
        const hit = btn.dataset.expr && btn.dataset.expr.replace(/\s+/g, '') === normalized;
        if (hit) matched = true;
        btn.setAttribute('aria-pressed', String(!!hit));
      }
      if (!matched) {
        const customBtn = presetRow.querySelector('button[data-preset-id="custom"]');
        if (customBtn) customBtn.setAttribute('aria-pressed', 'true');
      }
    };

    const applyExpr = val => {
      const attempt = StemMathEval.tryCompile(val);
      if (!attempt.ok) {
        exprErr.textContent = attempt.error;
        exprErr.hidden = false;
        return false;
      }
      exprErr.hidden = true;
      state.expr = val.trim();
      activeFn = attempt.fn;
      exprInput.value = state.expr;
      syncPresetChips();
      refreshFormula();
      rebuildMesh();
      updateProbeVisual();
      refreshTelemetry();
      return true;
    };

    applyBtn.addEventListener('click', () => applyExpr(exprInput.value));
    exprInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyExpr(exprInput.value);
      }
    });

    // Presets
    for (const p of spec.presets) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip-btn';
      chip.textContent = p.label;
      chip.dataset.expr = p.expr;
      if (p.id) chip.dataset.presetId = p.id;
      chip.addEventListener('click', () => applyExpr(p.expr));
      presetRow.append(chip);
    }
    syncPresetChips();

    // Sliders
    const slidersBox = document.createElement('div');
    slidersBox.className = 'lab-sliders';

    function makeSlider(label, min, max, step, val, onChange) {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const head = document.createElement('div');
      head.className = 'slider-head';
      const nameEl = document.createElement('span');
      nameEl.textContent = label;
      const valEl = document.createElement('code');
      valEl.className = 'tabular-num';
      valEl.textContent = Number(val).toFixed(2);
      head.append(nameEl, valEl);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(val);
      input.addEventListener('input', () => {
        const num = Number(input.value);
        valEl.textContent = num.toFixed(2);
        onChange(num);
      });
      row.append(head, input);
      slidersBox.append(row);
      return input;
    }

    makeSlider('ขอบเขตโดเมน |x|, |y|', 2, 10, 0.5, Math.abs(state.range[1]), v => {
      state.range = [-v, v];
      probeXSlider.min = String(-v);
      probeXSlider.max = String(v);
      probeYSlider.min = String(-v);
      probeYSlider.max = String(v);
      rebuildMesh();
      updateProbeVisual();
      refreshTelemetry();
    });

    makeSlider('อัตราขยายแนวแกน Z', 0.25, 3, 0.05, state.zScale, v => {
      state.zScale = v;
      rebuildMesh();
      updateProbeVisual();
    });

    const probeXSlider = makeSlider('จุดสำรวจ x₀', state.range[0], state.range[1], 0.1, state.probe[0], v => {
      state.probe[0] = v;
      updateProbeVisual();
      refreshTelemetry();
    });
    const probeYSlider = makeSlider('จุดสำรวจ y₀', state.range[0], state.range[1], 0.1, state.probe[1], v => {
      state.probe[1] = v;
      updateProbeVisual();
      refreshTelemetry();
    });

    // Telemetry Readouts
    const telemetry = document.createElement('dl');
    telemetry.className = 'telemetry-grid';
    const cells = {};
    for (const [k, label] of [
      ['z', 'z = f(x₀, y₀)'],
      ['dx', '∂f / ∂x'],
      ['dy', '∂f / ∂y'],
      ['mag', '|∇f|']
    ]) {
      const box = document.createElement('div');
      box.className = 'telemetry-cell';
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.className = 'tabular-num';
      dd.textContent = '—';
      box.append(dt, dd);
      telemetry.append(box);
      cells[k] = dd;
    }

    function refreshTelemetry() {
      const g = StemMathEval.gradient2D(activeFn, state.probe[0], state.probe[1]);
      cells.z.textContent = fmtNum(g.z);
      cells.dx.textContent = fmtNum(g.dx);
      cells.dy.textContent = fmtNum(g.dy);
      cells.mag.textContent = fmtNum(g.mag);
    }
    refreshTelemetry();

    inspector.append(formulaCard, exprGroup, presetRow, slidersBox, telemetry);
    if (spec.caption) {
      const note = document.createElement('p');
      note.className = 'hint';
      note.textContent = spec.caption;
      inspector.append(note);
    }

    wrap.append(stage, inspector);
    container.replaceChildren(wrap);

    // Orbit pointer interactions
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    canvas.addEventListener('pointerdown', e => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      state.theta -= dx * 0.008;
      state.phi = Math.max(0.18, Math.min(Math.PI - 0.18, state.phi - dy * 0.008));
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('pointercancel', () => { dragging = false; });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      state.radius = Math.max(4.5, Math.min(28, state.radius + e.deltaY * 0.01));
    }, { passive: false });

    let destroyed = false;
    let paused = false;
    let resumeLoop = null;
    let rafId = 0;
    let renderer = null;
    let ro = null;

    const ac = new AbortController();

    loadThree().then(THREE => {
      if (destroyed || !wrap.isConnected) return;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      } catch {
        throw new Error('WEBGL_UNAVAILABLE');
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(44, 1.5, 0.1, 150);

      const ambient = new THREE.AmbientLight(0xffffff, 0.72);
      const dirLight = new THREE.DirectionalLight(0xffffff, 0.88);
      dirLight.position.set(7, 14, 9);
      const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.25);
      fillLight.position.set(-8, -5, -7);
      scene.add(ambient, dirLight, fillLight);

      const gridHelper = new THREE.GridHelper(12, 12, 0x334155, 0x131b2b);
      scene.add(gridHelper);

      const axesHelper = new THREE.AxesHelper(5.5);
      scene.add(axesHelper);

      const coneGeo = new THREE.ConeGeometry(0.14, 0.42, 12);
      const mkTip = (hex, x, y, z, rx, rz) => {
        const m = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: hex }));
        m.position.set(x, y, z);
        if (rx) m.rotation.x = rx;
        if (rz) m.rotation.z = rz;
        return m;
      };
      scene.add(
        mkTip(0xf87171, 5.6, 0, 0, 0, -Math.PI / 2),
        mkTip(0x2dd4bf, 0, 5.6, 0, 0, 0),
        mkTip(0x60a5fa, 0, 0, -5.6, -Math.PI / 2, 0)
      );

      const SEG = 60;
      const surfaceGeo = new THREE.BufferGeometry();
      const surfaceMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.12,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide
      });
      const surfaceMesh = new THREE.Mesh(surfaceGeo, surfaceMat);
      scene.add(surfaceMesh);

      const wireMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        wireframe: true,
        transparent: true,
        opacity: 0.22
      });
      const wireMesh = new THREE.Mesh(surfaceGeo, wireMat);
      wireMesh.visible = state.wireframe;
      scene.add(wireMesh);

      // Probe group: sphere + stem + tangent plane
      const probeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const probeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 18), probeMat);
      scene.add(probeSphere);

      const stemGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
      const stemLine = new THREE.Line(stemGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 }));
      scene.add(stemLine);

      const tanGeo = new THREE.BufferGeometry();
      const tanMat = new THREE.MeshBasicMaterial({
        color: 0xe5a84b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const tanMesh = new THREE.Mesh(tanGeo, tanMat);
      scene.add(tanMesh);

      updateThemeColors = () => {
        const oneClick = isOneClick();
        const cream = isCream();
        scene.background = new THREE.Color(oneClick ? 0xffffff : (cream ? 0xfdfbf7 : 0x05070c));
        wireMat.color.setHex(oneClick ? 0x2563eb : (cream ? 0x0f766e : 0x2dd4bf));
        wireMesh.visible = state.wireframe;
        probeMat.color.setHex(cream ? 0xd97706 : 0x38bdf8);
        rebuildMesh();
      };

      rebuildMesh = () => {
        const minR = state.range[0];
        const maxR = state.range[1];
        const span = maxR - minR || 1;
        const nVerts = (SEG + 1) * (SEG + 1);
        const positions = new Float32Array(nVerts * 3);
        const normals = new Float32Array(nVerts * 3);
        const colors = new Float32Array(nVerts * 3);
        const zVals = new Float32Array(nVerts);

        let minZ = Infinity;
        let maxZ = -Infinity;
        for (let iy = 0; iy <= SEG; iy++) {
          const y = minR + (iy / SEG) * span;
          for (let ix = 0; ix <= SEG; ix++) {
            const x = minR + (ix / SEG) * span;
            const raw = activeFn({ x, y });
            const clamped = Number.isFinite(raw) ? Math.max(-18, Math.min(18, raw)) : 0;
            const idx = iy * (SEG + 1) + ix;
            zVals[idx] = clamped;
            if (Number.isFinite(raw)) {
              if (clamped < minZ) minZ = clamped;
              if (clamped > maxZ) maxZ = clamped;
            }
          }
        }
        if (!Number.isFinite(minZ) || minZ === maxZ) {
          minZ = -1;
          maxZ = 1;
        }

        const cream = isCream();
        const eps = span / SEG;
        for (let iy = 0; iy <= SEG; iy++) {
          const y = minR + (iy / SEG) * span;
          for (let ix = 0; ix <= SEG; ix++) {
            const x = minR + (ix / SEG) * span;
            const idx = iy * (SEG + 1) + ix;
            const z = zVals[idx];
            // Map mathematical (x, y, z) -> Three.js (x, z*zScale, -y)
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = z * state.zScale;
            positions[idx * 3 + 2] = -y;

            const g = StemMathEval.gradient2D(activeFn, x, y, {}, eps * 0.5);
            const dfx = Number.isFinite(g.dx) ? g.dx * state.zScale : 0;
            const dfy = Number.isFinite(g.dy) ? g.dy * state.zScale : 0;
            // Normal to (x, z(x,y), -y) is (-dz/dx, 1, +dz/dy)
            const nx = -dfx;
            const ny = 1;
            const nz = dfy;
            const len = Math.hypot(nx, ny, nz) || 1;
            normals[idx * 3] = nx / len;
            normals[idx * 3 + 1] = ny / len;
            normals[idx * 3 + 2] = nz / len;

            const t = (z - minZ) / (maxZ - minZ || 1);
            const [r, gr, b] = heightColor(t, cream);
            colors[idx * 3] = r;
            colors[idx * 3 + 1] = gr;
            colors[idx * 3 + 2] = b;
          }
        }

        const indices = [];
        for (let iy = 0; iy < SEG; iy++) {
          for (let ix = 0; ix < SEG; ix++) {
            const a = iy * (SEG + 1) + ix;
            const b = a + 1;
            const c = (iy + 1) * (SEG + 1) + ix;
            const d = c + 1;
            indices.push(a, b, d, a, d, c);
          }
        }

        surfaceGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        surfaceGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        surfaceGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        surfaceGeo.setIndex(indices);
        surfaceGeo.computeBoundingSphere();
      };

      updateProbeVisual = () => {
        const [x0, y0] = state.probe;
        const g = StemMathEval.gradient2D(activeFn, x0, y0);
        const visible = Number.isFinite(g.z);
        probeSphere.visible = visible;
        stemLine.visible = visible;
        tanMesh.visible = visible && state.tangentPlane && Number.isFinite(g.dx) && Number.isFinite(g.dy);
        if (!visible) return;

        const yThree = g.z * state.zScale;
        probeSphere.position.set(x0, yThree, -y0);
        stemGeo.setFromPoints([
          new THREE.Vector3(x0, 0, -y0),
          new THREE.Vector3(x0, yThree, -y0)
        ]);

        if (tanMesh.visible) {
          const half = Math.max(0.6, (state.range[1] - state.range[0]) * 0.14);
          const pts = [];
          for (const [dx, dy] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
            const zPlane = (g.z + g.dx * dx + g.dy * dy) * state.zScale;
            pts.push(x0 + dx, zPlane, -(y0 + dy));
          }
          tanGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
          tanGeo.setIndex([0, 1, 2, 0, 2, 3]);
        }
      };

      const resize = () => {
        const rect = stage.getBoundingClientRect();
        const w = Math.max(260, Math.round(rect.width || 560));
        const h = Math.max(320, Math.round(rect.height || 400));
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };

      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(resize);
        ro.observe(stage);
      }

      window.addEventListener('3pstem:theme-change', updateThemeColors, { signal: ac.signal });

      updateThemeColors();
      updateProbeVisual();
      resize();

      const animate = () => {
        if (destroyed || !wrap.isConnected) {
          destroyed = true;
          rafId = 0;
          ac.abort();
          ro?.disconnect();
          surfaceGeo.dispose();
          tanGeo.dispose();
          stemGeo.dispose();
          renderer.dispose();
          return;
        }
        if (paused) {
          rafId = 0;
          return;
        }
        if (state.autoOrbit && !dragging) state.theta += 0.004;
        const sinP = Math.sin(state.phi);
        camera.position.set(
          state.radius * sinP * Math.cos(state.theta),
          state.radius * Math.cos(state.phi),
          state.radius * sinP * Math.sin(state.theta)
        );
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      };
      resumeLoop = () => {
        if (!destroyed && !paused && !rafId && wrap.isConnected) {
          rafId = requestAnimationFrame(animate);
        }
      };
      if (!paused) rafId = requestAnimationFrame(animate);
    }).catch(() => {
      // Fallback 2D Isometric Wireframe Canvas
      hudMode.textContent = '3D Iso Fallback';
      rebuildMesh = () => paintIsoFallback(canvas, activeFn, state);
      updateProbeVisual = () => paintIsoFallback(canvas, activeFn, state);
      updateThemeColors = () => paintIsoFallback(canvas, activeFn, state);
      const tickFallback = () => {
        if (destroyed || !wrap.isConnected) return;
        paintIsoFallback(canvas, activeFn, state);
      };
      canvas.addEventListener('pointermove', () => { if (dragging) tickFallback(); });
      window.addEventListener('3pstem:theme-change', tickFallback, { signal: ac.signal });
      tickFallback();
    });

    return {
      setPaused(val) {
        paused = Boolean(val);
        if (paused) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        } else {
          resumeLoop?.();
        }
      },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(rafId);
        rafId = 0;
        ac.abort();
        ro?.disconnect();
        renderer?.dispose();
      }
    };
  }

  host.StemLab3D = { mount };
})(window);
