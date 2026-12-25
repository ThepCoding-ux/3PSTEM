(function (host) {
  const icon = (name, size = 14) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const isOneClick = () => document.documentElement.dataset.theme === 'oneclick';
  const isCream = () => document.documentElement.dataset.theme === 'cream' || isOneClick();
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const palette = () => {
    if (isOneClick()) {
      return { bg: '#ffffff', grid: 'rgba(15,23,42,0.06)', axis: 'rgba(15,23,42,0.45)', text: '#475569', ink: '#0f172a', accent: '#2563eb', cyan: '#0284c7', warn: '#d97706', neg: '#dc2626' };
    }
    if (document.documentElement.dataset.theme === 'cream') {
      return { bg: '#fdfbf7', grid: 'rgba(31,27,22,0.08)', axis: 'rgba(31,27,22,0.45)', text: '#5e554a', ink: '#1f1b16', accent: '#0f766e', cyan: '#0284c7', warn: '#d97706', neg: '#dc2626' };
    }
    return { bg: '#0b0d14', grid: 'rgba(238,240,245,0.07)', axis: 'rgba(238,240,245,0.42)', text: '#a3a9b8', ink: '#eef0f5', accent: '#2dd4bf', cyan: '#38bdf8', warn: '#e5a84b', neg: '#e5484d' };
  };

  function setupDpr(canvas, minH = 340) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.round(rect.width || 560));
    const h = Math.max(minH, Math.round(rect.height || 360));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  // =========================================================================
  // 1. Interactive 2D Graph + Calculus Explorer (graph_2d)
  // =========================================================================
  function mountGraph2D(container, spec) {
    const xDom0 = Array.isArray(spec.xDomain) ? [...spec.xDomain] : [-6, 6];
    const yDom0 = Array.isArray(spec.yDomain) ? [...spec.yDomain] : [-5, 5];
    const state = {
      xDom: [...xDom0],
      yDom: [...yDom0],
      vars: Object.fromEntries((spec.params || []).map(p => [p.name, p.value])),
      tangentAt: spec.tangentAt !== undefined ? Number(spec.tangentAt) : null,
      integral: Array.isArray(spec.integral) ? [...spec.integral] : null,
      sweeping: false
    };

    const compiledFns = (spec.functions || []).map((f, idx) => {
      const res = StemMathEval.tryCompile(f.expr);
      return {
        ...f,
        fn: res.ok ? res.fn : null,
        color: f.color || ['#2dd4bf', '#38bdf8', '#e5a84b', '#4cc38a'][idx % 4]
      };
    });

    const wrap = document.createElement('div');
    wrap.className = 'lab-workbench';

    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'lab-canvas';
    canvas.setAttribute('aria-label', spec.title || '2D Function Graph');

    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud-top';
    const tag = document.createElement('span');
    tag.className = 'pill-tag';
    tag.textContent = '2D Parametric & Calculus';
    const hudBtns = document.createElement('div');
    hudBtns.className = 'lab-hud-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-quiet';
    resetBtn.innerHTML = `${icon('rotateCcw', 14)}<span>รีเซ็ตกราฟ</span>`;
    resetBtn.addEventListener('click', () => {
      state.xDom = [...xDom0];
      state.yDom = [...yDom0];
      draw();
    });
    hudBtns.append(resetBtn);

    let sweepBtn = null;
    if ((spec.params || []).length) {
      sweepBtn = document.createElement('button');
      sweepBtn.type = 'button';
      sweepBtn.className = 'btn-quiet';
      sweepBtn.setAttribute('aria-pressed', 'false');
      sweepBtn.innerHTML = `${icon('play', 14)}<span>Sweep พารามิเตอร์</span>`;
      hudBtns.append(sweepBtn);
    }

    hudTop.append(tag, hudBtns);
    stage.append(canvas, hudTop);

    const inspector = document.createElement('aside');
    inspector.className = 'lab-inspector';

    // Function legend with KaTeX
    const legend = document.createElement('div');
    legend.className = 'lab-legend';
    for (const item of compiledFns) {
      const row = document.createElement('div');
      row.className = 'legend-row';
      const dot = document.createElement('span');
      dot.className = 'legend-dot';
      dot.style.background = item.color;
      const mathEl = document.createElement('span');
      const lbl = item.label ? StemMath.escape(item.label) + ' : ' : '';
      mathEl.innerHTML = lbl + StemMath.render('$' + StemMathEval.toLatex(item.expr) + '$');
      row.append(dot, mathEl);
      legend.append(row);
    }
    inspector.append(legend);

    // Parameter sliders
    const sliders = document.createElement('div');
    sliders.className = 'lab-sliders';
    const paramInputs = [];

    function addSlider(label, min, max, step, val, onInput) {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const head = document.createElement('div');
      head.className = 'slider-head';
      const name = document.createElement('span');
      name.textContent = label;
      const out = document.createElement('code');
      out.className = 'tabular-num';
      out.textContent = Number(val).toFixed(2);
      head.append(name, out);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(val);
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        out.textContent = v.toFixed(2);
        onInput(v);
      });
      row.append(head, inp);
      sliders.append(row);
      return { inp, out };
    }

    for (const p of (spec.params || [])) {
      const ctrl = addSlider(p.label || p.name, p.min, p.max, p.step, p.value, v => {
        state.vars[p.name] = v;
        draw();
      });
      paramInputs.push({ p, ...ctrl });
    }

    if (state.tangentAt !== null) {
      addSlider('จุดเส้นสัมผัส x₀', state.xDom[0], state.xDom[1], 0.05, state.tangentAt, v => {
        state.tangentAt = v;
        draw();
      });
    }
    if (state.integral) {
      addSlider('ขอบเขตล่างอินทิกรัล a', state.xDom[0], state.xDom[1], 0.1, state.integral[0], v => {
        state.integral[0] = Math.min(v, state.integral[1]);
        draw();
      });
      addSlider('ขอบเขตบนอินทิกรัล b', state.xDom[0], state.xDom[1], 0.1, state.integral[1], v => {
        state.integral[1] = Math.max(v, state.integral[0]);
        draw();
      });
    }

    inspector.append(sliders);

    const telemetry = document.createElement('dl');
    telemetry.className = 'telemetry-grid';
    const cells = {};
    if (compiledFns[0]?.fn) {
      const items = [['fx', 'f(x₀)'], ['dfx', "f'(x₀)"]];
      if (state.integral) items.push(['area', '∫ₐᵇ f(x) dx']);
      for (const [k, label] of items) {
        const box = document.createElement('div');
        box.className = 'telemetry-cell';
        const dt = document.createElement('dt');
        dt.textContent = label;
        const dd = document.createElement('dd');
        dd.className = 'tabular-num';
        box.append(dt, dd);
        telemetry.append(box);
        cells[k] = dd;
      }
      inspector.append(telemetry);
    }

    wrap.append(stage, inspector);
    container.replaceChildren(wrap);

    function draw() {
      const { ctx, w, h } = setupDpr(canvas);
      const pal = palette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      const [xMin, xMax] = state.xDom;
      const [yMin, yMax] = state.yDom;
      const xSpan = xMax - xMin || 1;
      const ySpan = yMax - yMin || 1;
      const padL = 44, padR = 16, padT = 36, padB = 28;
      const pw = w - padL - padR;
      const ph = h - padT - padB;
      const toX = x => padL + ((x - xMin) / xSpan) * pw;
      const toY = y => padT + (1 - (y - yMin) / ySpan) * ph;

      // Grid lines
      const niceStep = span => {
        const raw = span / 8;
        const pow10 = Math.pow(10, Math.floor(Math.log10(raw)));
        const d = raw / pow10;
        if (d < 1.5) return pow10;
        if (d < 3.5) return 2 * pow10;
        if (d < 7.5) return 5 * pow10;
        return 10 * pow10;
      };
      const sx = niceStep(xSpan);
      const sy = niceStep(ySpan);

      ctx.lineWidth = 1;
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillStyle = pal.text;

      for (let gx = Math.ceil(xMin / sx) * sx; gx <= xMax; gx += sx) {
        const px = toX(gx);
        ctx.strokeStyle = Math.abs(gx) < sx * 0.01 ? pal.axis : pal.grid;
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + ph); ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillText(Math.abs(gx) < 1e-9 ? '0' : Number(gx.toFixed(2)).toString(), px, padT + ph + 16);
      }
      for (let gy = Math.ceil(yMin / sy) * sy; gy <= yMax; gy += sy) {
        const py = toY(gy);
        ctx.strokeStyle = Math.abs(gy) < sy * 0.01 ? pal.axis : pal.grid;
        ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + pw, py); ctx.stroke();
        ctx.textAlign = 'right';
        ctx.fillText(Math.abs(gy) < 1e-9 ? '0' : Number(gy.toFixed(2)).toString(), padL - 6, py + 4);
      }

      // Clip plotting area
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, pw, ph);
      ctx.clip();

      const primary = compiledFns[0];
      // Definite integral shading
      if (state.integral && primary?.fn) {
        const [a, b] = state.integral;
        const samples = 90;
        const yZero = Math.max(padT, Math.min(padT + ph, toY(0)));
        ctx.fillStyle = isCream() ? 'rgba(15, 118, 110, 0.16)' : 'rgba(45, 212, 191, 0.16)';
        ctx.beginPath();
        ctx.moveTo(toX(a), yZero);
        for (let i = 0; i <= samples; i++) {
          const xi = a + (i / samples) * (b - a);
          const yi = primary.fn({ ...state.vars, x: xi });
          if (Number.isFinite(yi)) ctx.lineTo(toX(xi), toY(yi));
        }
        ctx.lineTo(toX(b), yZero);
        ctx.closePath();
        ctx.fill();
      }

      // Function curves
      const steps = Math.max(240, Math.round(pw));
      for (const item of compiledFns) {
        if (!item.fn) continue;
        ctx.strokeStyle = item.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        let penDown = false;
        let prevY = null;
        for (let i = 0; i <= steps; i++) {
          const x = xMin + (i / steps) * xSpan;
          const y = item.fn({ ...state.vars, x });
          if (!Number.isFinite(y) || (prevY !== null && Math.abs(y - prevY) > ySpan * 1.4)) {
            penDown = false;
            prevY = Number.isFinite(y) ? y : null;
            continue;
          }
          const px = toX(x), py = toY(y);
          if (!penDown) { ctx.moveTo(px, py); penDown = true; }
          else ctx.lineTo(px, py);
          prevY = y;
        }
        ctx.stroke();
      }

      // Tangent line & probe dot
      if (primary?.fn) {
        const x0 = state.tangentAt !== null ? state.tangentAt : (xMin + xMax) / 2;
        const fx = primary.fn({ ...state.vars, x: x0 });
        const slope = StemMathEval.derivative1D(primary.fn, x0, state.vars);
        if (state.tangentAt !== null && Number.isFinite(fx) && Number.isFinite(slope)) {
          const dx = xSpan * 0.28;
          ctx.strokeStyle = pal.warn;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(toX(x0 - dx), toY(fx - slope * dx));
          ctx.lineTo(toX(x0 + dx), toY(fx + slope * dx));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = pal.warn;
          ctx.beginPath();
          ctx.arc(toX(x0), toY(fx), 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (cells.fx) cells.fx.textContent = Number.isFinite(fx) ? fx.toFixed(3) : '—';
        if (cells.dfx) cells.dfx.textContent = Number.isFinite(slope) ? slope.toFixed(3) : '—';
        if (cells.area && state.integral) {
          const area = StemMathEval.integrate1D(primary.fn, state.integral[0], state.integral[1], state.vars);
          cells.area.textContent = Number.isFinite(area) ? area.toFixed(3) : '—';
        }
      }
      ctx.restore();
    }

    // Pan & Zoom
    let dragging = false, lastPt = null;
    canvas.addEventListener('pointerdown', e => {
      dragging = true;
      lastPt = [e.clientX, e.clientY];
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (!dragging || !lastPt) return;
      const rect = canvas.getBoundingClientRect();
      const dx = (e.clientX - lastPt[0]) / Math.max(100, rect.width - 60) * (state.xDom[1] - state.xDom[0]);
      const dy = (e.clientY - lastPt[1]) / Math.max(100, rect.height - 64) * (state.yDom[1] - state.yDom[0]);
      lastPt = [e.clientX, e.clientY];
      state.xDom = [state.xDom[0] - dx, state.xDom[1] - dx];
      state.yDom = [state.yDom[0] + dy, state.yDom[1] + dy];
      draw();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.1 : 0.9;
      const cx = (state.xDom[0] + state.xDom[1]) / 2;
      const cy = (state.yDom[0] + state.yDom[1]) / 2;
      const hx = ((state.xDom[1] - state.xDom[0]) / 2) * factor;
      const hy = ((state.yDom[1] - state.yDom[0]) / 2) * factor;
      state.xDom = [cx - hx, cx + hx];
      state.yDom = [cy - hy, cy + hy];
      draw();
    }, { passive: false });

    let sweepRaf = 0, dir = 1;
    if (sweepBtn && paramInputs.length) {
      const targetParam = paramInputs[0];
      const tick = () => {
        if (!state.sweeping || !wrap.isConnected) return;
        const { min, max, name } = targetParam.p;
        const span = max - min;
        let next = state.vars[name] + dir * span * 0.006;
        if (next >= max) { next = max; dir = -1; }
        if (next <= min) { next = min; dir = 1; }
        state.vars[name] = next;
        targetParam.inp.value = String(next);
        targetParam.out.textContent = next.toFixed(2);
        draw();
        sweepRaf = requestAnimationFrame(tick);
      };
      sweepBtn.addEventListener('click', () => {
        state.sweeping = !state.sweeping;
        sweepBtn.setAttribute('aria-pressed', String(state.sweeping));
        sweepBtn.innerHTML = `${icon(state.sweeping ? 'pause' : 'play', 14)}<span>Sweep พารามิเตอร์</span>`;
        if (state.sweeping) sweepRaf = requestAnimationFrame(tick);
        else cancelAnimationFrame(sweepRaf);
      });
    }

    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', draw, { signal: ac.signal });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    ro?.observe(stage);
    draw();

    return {
      destroy() {
        state.sweeping = false;
        cancelAnimationFrame(sweepRaf);
        ac.abort();
        ro?.disconnect();
      }
    };
  }

  // =========================================================================
  // 2. Interactive Physics Simulator (optics_wave)
  // =========================================================================
  function mountOpticsWave(container, spec) {
    const mode = spec.mode || 'wave_interference';
    const params = { ...(spec.params || {}) };
    const state = {
      playing: !isReducedMotion(),
      t: 0
    };

    const SLIDER_SPECS = {
      wave_interference: [
        ['wavelength', 'ความยาวคลื่น λ (m)', 0.5, 3.0, 0.1, 1.4],
        ['separation', 'ระยะห่างแหล่งกำเนิด d (m)', 0.8, 6.0, 0.2, 3.2],
        ['frequency', 'ความถี่ f (Hz)', 0.4, 3.5, 0.1, 1.5],
        ['phaseShift', 'ต่างเฟส Δφ (rad)', 0, 6.28, 0.2, 0]
      ],
      ray_optics: [
        ['focalLength', 'ความยาวโฟกัส f (m)', -3.5, 3.5, 0.1, 1.8],
        ['objectDist', 'ระยะวัตถุ s (m)', 0.6, 7.0, 0.1, 3.4],
        ['objectHeight', 'ความสูงวัตถุ h (m)', 0.4, 2.2, 0.1, 1.2]
      ],
      projectile: [
        ['v0', 'ความเร็วต้น u (m/s)', 5, 40, 1, 22],
        ['angleDeg', 'มุมยิง θ (deg)', 10, 82, 1, 48],
        ['gravity', 'ความโน้มถ่วง g (m/s²)', 2, 18, 0.2, 9.8],
        ['height0', 'ความสูงเริ่มต้น h₀ (m)', 0, 15, 0.5, 0]
      ],
      shm: [
        ['amplitude', 'แอมพลิจูด A (m)', 0.4, 3.0, 0.1, 2.2],
        ['omega', 'ความถี่เชิงมุม ω (rad/s)', 0.5, 6.0, 0.1, 2.4],
        ['phase0', 'เฟสเริ่มต้น φ₀ (rad)', 0, 6.28, 0.2, 0],
        ['damping', 'ความหน่วง ζ', 0, 0.35, 0.02, 0.04]
      ]
    }[mode] || [];

    for (const [k, , , , , def] of SLIDER_SPECS) {
      if (!Number.isFinite(Number(params[k]))) params[k] = def;
    }

    const wrap = document.createElement('div');
    wrap.className = 'lab-workbench';

    const stage = document.createElement('div');
    stage.className = 'lab-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'lab-canvas';
    canvas.setAttribute('aria-label', spec.title || mode);

    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud-top';
    const badge = document.createElement('span');
    badge.className = 'pill-tag';
    badge.textContent = {
      wave_interference: 'Physics · Wave Interference',
      ray_optics: 'Physics · Thin Lens Ray Optics',
      projectile: 'Physics · Projectile Kinematics',
      shm: 'Physics · Simple Harmonic Motion'
    }[mode] || 'Physics Sim';

    const hudBtns = document.createElement('div');
    hudBtns.className = 'lab-hud-actions';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'btn-quiet';
    const syncPlayLabel = () => {
      playBtn.setAttribute('aria-pressed', String(state.playing));
      playBtn.innerHTML = `${icon(state.playing ? 'pause' : 'play', 14)}<span>${state.playing ? 'หยุดชั่วคราว' : 'เล่นซิม'}</span>`;
    };
    syncPlayLabel();
    playBtn.addEventListener('click', () => {
      state.playing = !state.playing;
      syncPlayLabel();
    });
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-quiet';
    resetBtn.innerHTML = `${icon('rotateCcw', 14)}<span>ตั้งเวลา 0</span>`;
    resetBtn.addEventListener('click', () => { state.t = 0; renderFrame(); });
    hudBtns.append(playBtn, resetBtn);
    hudTop.append(badge, hudBtns);
    stage.append(canvas, hudTop);

    const inspector = document.createElement('aside');
    inspector.className = 'lab-inspector';

    const eqMap = {
      wave_interference: '$$|r_1 - r_2| = n\\lambda \\quad \\text{(Antinode)}$$',
      ray_optics: '$$\\frac{1}{f} = \\frac{1}{s} + \\frac{1}{s\'}, \\quad M = -\\frac{s\'}{s}$$',
      projectile: '$$R = \\frac{u^2 \\sin 2\\theta}{g}, \\quad H = \\frac{u^2 \\sin^2\\theta}{2g}$$',
      shm: '$$x(t) = A e^{-\\zeta t} \\cos(\\omega t + \\phi_0)$$'
    };
    const formulaCard = document.createElement('div');
    formulaCard.className = 'lab-formula-card';
    formulaCard.innerHTML = StemMath.render(eqMap[mode] || '');

    const sliders = document.createElement('div');
    sliders.className = 'lab-sliders';
    for (const [k, label, min, max, step] of SLIDER_SPECS) {
      const row = document.createElement('div');
      row.className = 'slider-row';
      const head = document.createElement('div');
      head.className = 'slider-head';
      const name = document.createElement('span');
      name.textContent = label;
      const out = document.createElement('code');
      out.className = 'tabular-num';
      out.textContent = Number(params[k]).toFixed(2);
      head.append(name, out);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(params[k]);
      inp.addEventListener('input', () => {
        const val = Number(inp.value);
        params[k] = val;
        out.textContent = val.toFixed(2);
        renderFrame();
      });
      row.append(head, inp);
      sliders.append(row);
    }

    const readout = document.createElement('div');
    readout.className = 'telemetry-grid';
    inspector.append(formulaCard, sliders, readout);
    wrap.append(stage, inspector);
    container.replaceChildren(wrap);

    function setReadout(pairs) {
      readout.replaceChildren(...pairs.map(([k, v]) => {
        const box = document.createElement('div');
        box.className = 'telemetry-cell';
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.className = 'tabular-num'; dd.textContent = v;
        box.append(dt, dd);
        return box;
      }));
    }

    const offCanvas = document.createElement('canvas');
    function renderFrame() {
      const { ctx, w, h } = setupDpr(canvas);
      const pal = palette();
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      if (mode === 'wave_interference') {
        const iw = 156, ih = 96;
        if (offCanvas.width !== iw) { offCanvas.width = iw; offCanvas.height = ih; }
        const octx = offCanvas.getContext('2d');
        const img = octx.createImageData(iw, ih);
        const lam = Math.max(0.2, Number(params.wavelength));
        const d = Number(params.separation);
        const kWave = (2 * Math.PI) / lam;
        const omega = 2 * Math.PI * Number(params.frequency);
        const phiShift = Number(params.phaseShift);
        const sx1 = iw * 0.22, sy1 = ih * 0.5 - (d / 10) * ih * 0.4;
        const sx2 = iw * 0.22, sy2 = ih * 0.5 + (d / 10) * ih * 0.4;
        const scaleM = 10 / ih;

        for (let py = 0; py < ih; py++) {
          for (let px = 0; px < iw; px++) {
            const r1 = Math.hypot(px - sx1, py - sy1) * scaleM;
            const r2 = Math.hypot(px - sx2, py - sy2) * scaleM;
            const amp = 0.5 * (Math.sin(kWave * r1 - omega * state.t) + Math.sin(kWave * r2 - omega * state.t + phiShift));
            const idx = (py * iw + px) * 4;
            if (isCream()) {
              const norm = (amp + 1) * 0.5;
              img.data[idx] = Math.round(240 - norm * 165);
              img.data[idx + 1] = Math.round(242 - Math.abs(amp) * 90);
              img.data[idx + 2] = Math.round(234 + (norm - 0.5) * 35);
            } else {
              const pos = Math.max(0, amp);
              const neg = Math.max(0, -amp);
              img.data[idx] = Math.round(11 + pos * 42 + neg * 20);
              img.data[idx + 1] = Math.round(13 + pos * 198 + neg * 110);
              img.data[idx + 2] = Math.round(20 + pos * 185 + neg * 225);
            }
            img.data[idx + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(offCanvas, 0, 0, w, h);

        // Sources
        for (const [label, sy] of [['S1', (sy1 / ih) * h], ['S2', (sy2 / ih) * h]]) {
          const sx = 0.22 * w;
          ctx.fillStyle = pal.warn;
          ctx.beginPath(); ctx.arc(sx, sy, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.ink;
          ctx.font = '12px "JetBrains Mono", monospace';
          ctx.fillText(label, sx - 24, sy + 4);
        }
        setReadout([
          ['d / λ', (d / lam).toFixed(2)],
          ['Nodal lines max', String(Math.floor(d / lam + 0.5) * 2)],
          ['Phase Δφ', phiShift.toFixed(2) + ' rad'],
          ['Time t', state.t.toFixed(2) + ' s']
        ]);
      } else if (mode === 'ray_optics') {
        const f = Math.abs(Number(params.focalLength)) < 0.2 ? 0.2 : Number(params.focalLength);
        const s = Number(params.objectDist);
        const hObj = Number(params.objectHeight);
        const denom = s - f;
        const sPrime = Math.abs(denom) < 0.05 ? 999 : (s * f) / denom;
        const mag = -sPrime / s;
        const hImg = hObj * mag;

        const cx = w * 0.52, cy = h * 0.52;
        const pxPerM = Math.min(w / 14, h / 6);
        // Principal axis
        ctx.strokeStyle = pal.axis; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(20, cy); ctx.lineTo(w - 20, cy); ctx.stroke();

        // Lens
        ctx.strokeStyle = pal.cyan; ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (f > 0) {
          ctx.moveTo(cx, cy - 110);
          ctx.quadraticCurveTo(cx + 16, cy, cx, cy + 110);
          ctx.quadraticCurveTo(cx - 16, cy, cx, cy - 110);
        } else {
          ctx.moveTo(cx - 8, cy - 110); ctx.lineTo(cx + 8, cy - 110);
          ctx.quadraticCurveTo(cx + 2, cy, cx + 8, cy + 110);
          ctx.lineTo(cx - 8, cy + 110);
          ctx.quadraticCurveTo(cx - 2, cy, cx - 8, cy - 110);
        }
        ctx.stroke();

        // Focal marks
        for (const mult of [-2, -1, 1, 2]) {
          const fx = cx + mult * f * pxPerM;
          ctx.fillStyle = pal.text;
          ctx.beginPath(); ctx.arc(fx, cy, 3, 0, Math.PI * 2); ctx.fill();
          ctx.font = '11px "JetBrains Mono", monospace';
          ctx.fillText((Math.abs(mult) === 2 ? '2F' : 'F') + (mult < 0 ? "'" : ''), fx - 6, cy + 16);
        }

        const ox = cx - s * pxPerM;
        const oy = cy - hObj * pxPerM;
        const ix = cx + Math.max(-w * 0.8, Math.min(w * 0.8, sPrime * pxPerM));
        const iy = cy - Math.max(-h * 0.45, Math.min(h * 0.45, hImg * pxPerM));

        // Object arrow
        ctx.strokeStyle = pal.accent; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ox, cy); ctx.lineTo(ox, oy); ctx.stroke();

        // Rays
        ctx.strokeStyle = pal.warn; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(cx, oy); ctx.lineTo(ix, iy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ix, iy); ctx.stroke();

        // Image arrow
        ctx.strokeStyle = sPrime > 0 ? pal.cyan : pal.neg;
        ctx.setLineDash(sPrime > 0 ? [] : [5, 4]);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ix, cy); ctx.lineTo(ix, iy); ctx.stroke();
        ctx.setLineDash([]);

        setReadout([
          ["ระยะภาพ s'", Math.abs(sPrime) > 100 ? '∞ (ขนาน)' : sPrime.toFixed(2) + ' m'],
          ['กำลังขยาย M', Math.abs(mag) > 50 ? '∞' : mag.toFixed(2) + '×'],
          ['ชนิดภาพ', sPrime > 0 ? (hImg < 0 ? 'จริง หัวกลับ' : 'จริง') : 'เสมือน หัวตั้ง'],
          ['ชนิดเลนส์', f > 0 ? 'เลนส์นูน (+f)' : 'เลนส์เว้า (-f)']
        ]);
      } else if (mode === 'projectile') {
        const u = Number(params.v0);
        const rad = (Number(params.angleDeg) * Math.PI) / 180;
        const g = Number(params.gravity);
        const h0 = Number(params.height0);
        const ux = u * Math.cos(rad);
        const uy = u * Math.sin(rad);
        const tFlight = (uy + Math.sqrt(uy * uy + 2 * g * h0)) / g;
        const range = ux * tFlight;
        const hMax = h0 + (uy * uy) / (2 * g);

        const maxViewX = Math.max(20, range * 1.15);
        const maxViewY = Math.max(10, hMax * 1.25);
        const padL = 40, padB = 30, padT = 40, padR = 24;
        const pw = w - padL - padR, ph = h - padT - padB;
        const toX = x => padL + (x / maxViewX) * pw;
        const toY = y => padT + ph - (y / maxViewY) * ph;

        // Ground
        ctx.strokeStyle = pal.axis; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(padL, toY(0)); ctx.lineTo(w - padR, toY(0)); ctx.stroke();

        // Path
        ctx.strokeStyle = pal.accent; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
        ctx.beginPath();
        for (let i = 0; i <= 70; i++) {
          const ti = (i / 70) * tFlight;
          const px = toX(ux * ti), py = toY(h0 + uy * ti - 0.5 * g * ti * ti);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.setLineDash([]);

        const curT = state.t % Math.max(0.2, tFlight + 0.4);
        const clampedT = Math.min(curT, tFlight);
        const curX = ux * clampedT;
        const curY = h0 + uy * clampedT - 0.5 * g * clampedT * clampedT;
        const curVy = uy - g * clampedT;

        const ballX = toX(curX), ballY = toY(Math.max(0, curY));
        ctx.fillStyle = pal.cyan;
        ctx.beginPath(); ctx.arc(ballX, ballY, 6, 0, Math.PI * 2); ctx.fill();

        // Velocity vector
        ctx.strokeStyle = pal.warn; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ballX, ballY);
        ctx.lineTo(ballX + ux * 1.4, ballY - curVy * 1.4);
        ctx.stroke();

        setReadout([
          ['t ปัจจุบัน', clampedT.toFixed(2) + ' s'],
          ['ระยะตก R', range.toFixed(2) + ' m'],
          ['จุดสูงสุด H', hMax.toFixed(2) + ' m'],
          ['|v| ปัจจุบัน', Math.hypot(ux, curVy).toFixed(2) + ' m/s']
        ]);
      } else {
        // SHM
        const A = Number(params.amplitude);
        const w0 = Number(params.omega);
        const phi0 = Number(params.phase0);
        const damp = Number(params.damping);
        const curEnv = A * Math.exp(-damp * state.t);
        const xVal = curEnv * Math.cos(w0 * state.t + phi0);
        const vVal = -curEnv * w0 * Math.sin(w0 * state.t + phi0);

        const wallX = 48, centerY = h * 0.34;
        const eqX = w * 0.46;
        const massX = eqX + xVal * (w * 0.11);

        // Spring coils
        ctx.strokeStyle = pal.text; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wallX, centerY);
        const coils = 12;
        for (let i = 1; i < coils; i++) {
          const sx = wallX + (i / coils) * (massX - wallX - 18);
          const sy = centerY + (i % 2 === 0 ? -12 : 12);
          ctx.lineTo(sx, sy);
        }
        ctx.lineTo(massX - 18, centerY);
        ctx.stroke();

        ctx.fillStyle = pal.accent;
        ctx.fillRect(massX - 18, centerY - 18, 36, 36);

        // Waveform plot below
        const basePlotY = h * 0.74;
        ctx.strokeStyle = pal.axis; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(40, basePlotY); ctx.lineTo(w - 24, basePlotY); ctx.stroke();
        ctx.strokeStyle = pal.cyan; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 160; i++) {
          const dt = (i / 160) * 6;
          const val = A * Math.exp(-damp * (state.t + dt - 6)) * Math.cos(w0 * (state.t + dt - 6) + phi0);
          const px = 40 + (i / 160) * (w - 64);
          const py = basePlotY - val * 18;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();

        setReadout([
          ['x(t)', xVal.toFixed(2) + ' m'],
          ['v(t)', vVal.toFixed(2) + ' m/s'],
          ['คาบ T', ((2 * Math.PI) / w0).toFixed(2) + ' s'],
          ['ความถี่ f', (w0 / (2 * Math.PI)).toFixed(2) + ' Hz']
        ]);
      }
    }

    let rafId = 0, lastTs = 0, paused = false;
    const step = ts => {
      if (!wrap.isConnected || paused) { rafId = 0; return; }
      if (lastTs && state.playing) {
        state.t += Math.min(0.05, (ts - lastTs) / 1000);
        renderFrame();
      }
      lastTs = ts;
      rafId = requestAnimationFrame(step);
    };
    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', renderFrame, { signal: ac.signal });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(renderFrame) : null;
    ro?.observe(stage);
    renderFrame();
    rafId = requestAnimationFrame(step);

    function dispose() {
      state.playing = false;
      cancelAnimationFrame(rafId);
      rafId = 0;
      ac.abort();
      ro?.disconnect();
    }

    return {
      setPaused(val) {
        paused = Boolean(val);
        if (paused) {
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        } else if (!rafId && wrap.isConnected) {
          lastTs = 0;
          rafId = requestAnimationFrame(step);
        }
      },
      destroy: dispose, dispose
    };
  }

  // =========================================================================
  // 3. Biology / Chemistry Zoomable Pathway Canvas (pathway_canvas)
  // =========================================================================
  function mountPathway(container, spec) {
    const nodes = spec.nodes || [];
    const edges = spec.edges || [];
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y);
    const minX = Math.min(...xs) - 90, maxX = Math.max(...xs) + 120;
    const minY = Math.min(...ys) - 70, maxY = Math.max(...ys) + 80;
    const vbW = Math.max(480, maxX - minX);
    const vbH = Math.max(300, maxY - minY);

    let zoom = 1, panX = 0, panY = 0, selectedId = nodes[0]?.id || '', query = '';
    let quizMode = false, playing = false, playTimer = null, stepIdx = 0;
    const revealedIds = new Set();

    // Build ordered traversal sequence (BFS from root nodes, appending remaining nodes)
    const stepOrder = [];
    {
      const inDeg = new Map(nodes.map(n => [n.id, 0]));
      for (const e of edges) if (inDeg.has(e.to)) inDeg.set(e.to, inDeg.get(e.to) + 1);
      const queue = nodes.filter(n => inDeg.get(n.id) === 0).map(n => n.id);
      const seen = new Set(queue);
      while (queue.length) {
        const id = queue.shift();
        stepOrder.push(id);
        for (const e of edges) {
          if (e.from === id && !seen.has(e.to) && nodeMap.has(e.to)) {
            seen.add(e.to);
            queue.push(e.to);
          }
        }
      }
      for (const n of nodes) if (!seen.has(n.id)) stepOrder.push(n.id);
    }

    const wrap = document.createElement('div');
    wrap.className = 'lab-workbench';

    const stage = document.createElement('div');
    stage.className = 'lab-stage pathway-stage';

    const ns = 'http://www.w3.org/2000/svg';
    const svgEl = document.createElementNS(ns, 'svg');
    svgEl.setAttribute('class', 'pathway-svg');
    svgEl.setAttribute('role', 'img');
    svgEl.setAttribute('aria-label', spec.title || 'Pathway Canvas');

    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud-top';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'hud-search';
    searchInput.placeholder = 'ค้นหาโหนด / เอนไซม์...';
    const hudBtns = document.createElement('div');
    hudBtns.className = 'lab-hud-actions';

    const playBtn = document.createElement('button'); playBtn.type = 'button'; playBtn.className = 'btn-quiet'; playBtn.dataset.pathwayAction = 'play'; playBtn.textContent = '▶ เล่น'; playBtn.setAttribute('aria-pressed', 'false');
    const stepBtn = document.createElement('button'); stepBtn.type = 'button'; stepBtn.className = 'btn-quiet'; stepBtn.dataset.pathwayAction = 'step'; stepBtn.textContent = '⏭ ขั้นถัดไป';
    const resetStepBtn = document.createElement('button'); resetStepBtn.type = 'button'; resetStepBtn.className = 'btn-quiet'; resetStepBtn.dataset.pathwayAction = 'reset'; resetStepBtn.textContent = '↺';
    const quizBtn = document.createElement('button'); quizBtn.type = 'button'; quizBtn.className = 'btn-quiet'; quizBtn.dataset.pathwayAction = 'quiz'; quizBtn.textContent = 'ซ่อนชื่อโหนด'; quizBtn.setAttribute('aria-pressed', 'false');
    const stepStatus = document.createElement('span'); stepStatus.className = 'pill-tag is-subtle'; stepStatus.setAttribute('role', 'status');
    const zoomOut = document.createElement('button'); zoomOut.type = 'button'; zoomOut.className = 'btn-quiet'; zoomOut.textContent = '−';
    const zoomIn = document.createElement('button'); zoomIn.type = 'button'; zoomIn.className = 'btn-quiet'; zoomIn.textContent = '+';
    const fitBtn = document.createElement('button'); fitBtn.type = 'button'; fitBtn.className = 'btn-quiet'; fitBtn.textContent = 'Fit';
    hudBtns.append(playBtn, stepBtn, resetStepBtn, quizBtn, stepStatus, zoomOut, zoomIn, fitBtn);
    hudTop.append(searchInput, hudBtns);
    stage.append(svgEl, hudTop);

    const inspector = document.createElement('aside');
    inspector.className = 'lab-inspector';
    const card = document.createElement('div');
    card.className = 'pathway-node-card';
    inspector.append(card);

    wrap.append(stage, inspector);
    container.replaceChildren(wrap);

    function applyViewBox() {
      const cw = vbW / zoom, ch = vbH / zoom;
      const vx = minX + (vbW - cw) / 2 + panX;
      const vy = minY + (vbH - ch) / 2 + panY;
      svgEl.setAttribute('viewBox', `${vx} ${vy} ${cw} ${ch}`);
    }

    function updateStatusPill() {
      if (quizMode) {
        stepStatus.textContent = `เปิดแล้ว ${revealedIds.size} / ${nodes.length}`;
      } else if (stepOrder.length) {
        const cur = Math.max(1, Math.min(stepIdx + 1, stepOrder.length));
        stepStatus.textContent = `ขั้นที่ ${cur}/${stepOrder.length}`;
      } else {
        stepStatus.textContent = '';
      }
    }

    function stopPlayback() {
      playing = false;
      if (playTimer) { clearInterval(playTimer); playTimer = null; }
      playBtn.textContent = '▶ เล่น';
      playBtn.setAttribute('aria-pressed', 'false');
    }

    function advanceStep() {
      if (!stepOrder.length) return;
      stepIdx = (stepIdx + 1) % stepOrder.length;
      const id = stepOrder[stepIdx];
      selectedId = id;
      if (quizMode) revealedIds.add(id);
      renderSvg();
      renderInspector();
      updateStatusPill();
    }

    function togglePlay() {
      if (playing) {
        stopPlayback();
        return;
      }
      if (!stepOrder.length) return;
      playing = true;
      playBtn.textContent = '⏸ หยุด';
      playBtn.setAttribute('aria-pressed', 'true');
      selectedId = stepOrder[stepIdx];
      if (quizMode) revealedIds.add(selectedId);
      renderSvg();
      renderInspector();
      updateStatusPill();
      playTimer = setInterval(advanceStep, 1100);
    }

    function displayLabel(n) {
      if (quizMode && !revealedIds.has(n.id)) {
        const idx = nodes.findIndex(item => item.id === n.id) + 1;
        return `#${idx} ?`;
      }
      return n.label;
    }

    function selectNode(id) {
      selectedId = id;
      const idx = stepOrder.indexOf(id);
      if (idx >= 0) stepIdx = idx;
      if (quizMode) revealedIds.add(id);
      renderSvg();
      renderInspector();
      updateStatusPill();
    }

    function renderInspector() {
      const n = nodeMap.get(selectedId);
      if (!n) { card.textContent = 'คลิกโหนดในแผนผังเพื่อดูรายละเอียด'; return; }
      const incoming = edges.filter(e => e.to === n.id);
      const outgoing = edges.filter(e => e.from === n.id);
      const isHidden = quizMode && !revealedIds.has(n.id);
      card.replaceChildren();

      if (n.group) {
        const g = document.createElement('span');
        g.className = 'pill-tag';
        g.textContent = n.group;
        card.append(g);
      }
      const h3 = document.createElement('h3');
      h3.textContent = isHidden ? `${displayLabel(n)} (คลิกโหนดเพื่อเฉลยชื่อ)` : n.label;
      card.append(h3);

      if (!isHidden && n.formula) {
        const fEl = document.createElement('div');
        fEl.className = 'lab-formula-card';
        fEl.innerHTML = (host.StemMath ? host.StemMath.render('$' + n.formula + '$') : n.formula);
        card.append(fEl);
      }
      if (!isHidden && n.detail) {
        const p = document.createElement('p');
        p.innerHTML = (host.StemMath ? host.StemMath.render(n.detail) : n.detail);
        card.append(p);
      }

      const relGroup = document.createElement('div');
      relGroup.className = 'pathway-links';
      for (const e of incoming) {
        const src = nodeMap.get(e.from);
        if (!src) continue;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip-btn';
        b.textContent = '← ' + displayLabel(src) + (!isHidden && e.label ? ' (' + e.label + ')' : '');
        b.addEventListener('click', () => selectNode(src.id));
        relGroup.append(b);
      }
      for (const e of outgoing) {
        const dst = nodeMap.get(e.to);
        if (!dst) continue;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip-btn';
        b.textContent = '→ ' + displayLabel(dst) + (!isHidden && e.label ? ' (' + e.label + ')' : '');
        b.addEventListener('click', () => selectNode(dst.id));
        relGroup.append(b);
      }
      if (relGroup.children.length) card.append(relGroup);
    }

    function renderSvg() {
      const pal = palette();
      const s = (tagName, attrs = {}) => {
        const el = document.createElementNS(ns, tagName);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
        return el;
      };
      svgEl.replaceChildren();
      const defs = s('defs');
      for (const [id, color, shape] of [
        ['pw-arrow', pal.text, 'M0,0 L8,4 L0,8 Z'],
        ['pw-act', pal.accent, 'M0,0 L8,4 L0,8 Z'],
        ['pw-inh', pal.neg, 'M6,0 L8,0 L8,8 L6,8 Z']
      ]) {
        const m = s('marker', { id, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' });
        m.append(s('path', { d: shape, fill: color }));
        defs.append(m);
      }
      svgEl.append(defs);

      for (const e of edges) {
        const from = nodeMap.get(e.from), to = nodeMap.get(e.to);
        if (!from || !to) continue;
        const activeEdge = e.from === selectedId || e.to === selectedId;
        const dx = to.x - from.x, dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        const x1 = from.x + (dx / dist) * 52;
        const y1 = from.y + (dy / dist) * 20;
        const x2 = to.x - (dx / dist) * 52;
        const y2 = to.y - (dy / dist) * 20;
        const cx1 = x1 + dx * 0.35;
        const cy1 = y1 + (Math.abs(dy) < 20 ? -24 : 0);
        const cx2 = x2 - dx * 0.35;
        const cy2 = y2 + (Math.abs(dy) < 20 ? 24 : 0);
        const color = e.kind === 'inhibit' ? pal.neg : (e.kind === 'activate' || activeEdge ? pal.accent : pal.text);
        const markerEnd = e.kind === 'inhibit' ? 'url(#pw-inh)' : (e.kind === 'activate' || activeEdge ? 'url(#pw-act)' : 'url(#pw-arrow)');
        const attrs = {
          d: `M${x1},${y1} C${cx1},${cy1} ${cx2},${cy2} ${x2},${y2}`,
          fill: 'none',
          stroke: color,
          'stroke-width': activeEdge ? 2.8 : (e.kind === 'activate' ? 2.1 : 1.7),
          'marker-end': markerEnd
        };
        if (e.kind === 'reversible') attrs['stroke-dasharray'] = '5,4';
        svgEl.append(s('path', attrs));

        if (e.label && !(quizMode && !revealedIds.has(e.from) && !revealedIds.has(e.to))) {
          const t = s('text', { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 8, 'text-anchor': 'middle', fill: pal.text, 'font-size': 11 });
          t.textContent = e.label;
          svgEl.append(t);
        }
      }

      const q = query.trim().toLowerCase();
      for (const n of nodes) {
        const isSelected = n.id === selectedId;
        const isMasked = quizMode && !revealedIds.has(n.id);
        const isMatch = !isMasked && q && (n.label.toLowerCase().includes(q) || (n.group || '').toLowerCase().includes(q) || (n.detail || '').toLowerCase().includes(q));
        const g = s('g', { transform: `translate(${n.x},${n.y})`, style: 'cursor:pointer', 'data-node-id': n.id });
        const rectAttrs = {
          x: -68, y: -22, width: 136, height: 44, rx: 12,
          fill: pal.bg,
          stroke: isSelected ? pal.accent : (isMasked ? pal.warn : (isMatch ? pal.warn : pal.axis)),
          'stroke-width': isSelected || isMatch ? 2.2 : 1.4
        };
        if (isMasked) rectAttrs['stroke-dasharray'] = '5,3';
        const rect = s('rect', rectAttrs);
        const dot = s('circle', { cx: -52, cy: 0, r: 4, fill: isSelected ? pal.accent : (isMasked || isMatch ? pal.warn : pal.cyan) });
        const label = s('text', { x: 6, y: 4, 'text-anchor': 'middle', fill: pal.ink, 'font-size': 12 });
        const shown = displayLabel(n);
        label.textContent = shown.length > 18 ? shown.slice(0, 16) + '…' : shown;
        g.append(rect, dot, label);
        g.addEventListener('click', () => selectNode(n.id));
        svgEl.append(g);
      }
      applyViewBox();
    }

    playBtn.addEventListener('click', togglePlay);
    stepBtn.addEventListener('click', () => { stopPlayback(); advanceStep(); });
    resetStepBtn.addEventListener('click', () => {
      stopPlayback();
      stepIdx = 0;
      selectedId = stepOrder[0] || '';
      revealedIds.clear();
      renderSvg();
      renderInspector();
      updateStatusPill();
    });
    quizBtn.addEventListener('click', () => {
      quizMode = !quizMode;
      revealedIds.clear();
      quizBtn.setAttribute('aria-pressed', String(quizMode));
      quizBtn.textContent = quizMode ? 'เฉลยชื่อทั้งหมด' : 'ซ่อนชื่อโหนด';
      renderSvg();
      renderInspector();
      updateStatusPill();
    });
    zoomIn.addEventListener('click', () => { zoom = Math.min(2.8, zoom * 1.2); applyViewBox(); });
    zoomOut.addEventListener('click', () => { zoom = Math.max(0.45, zoom / 1.2); applyViewBox(); });
    fitBtn.addEventListener('click', () => { zoom = 1; panX = 0; panY = 0; applyViewBox(); });
    searchInput.addEventListener('input', () => { query = searchInput.value; renderSvg(); });
    svgEl.addEventListener('wheel', e => {
      e.preventDefault();
      zoom = e.deltaY < 0 ? Math.min(2.8, zoom * 1.12) : Math.max(0.45, zoom / 1.12);
      applyViewBox();
    }, { passive: false });

    let panning = false, lastPt = null;
    svgEl.addEventListener('pointerdown', e => {
      if (e.target.closest('g')) return;
      panning = true;
      lastPt = [e.clientX, e.clientY];
    });
    svgEl.addEventListener('pointermove', e => {
      if (!panning || !lastPt) return;
      panX -= (e.clientX - lastPt[0]) / zoom;
      panY -= (e.clientY - lastPt[1]) / zoom;
      lastPt = [e.clientX, e.clientY];
      applyViewBox();
    });
    svgEl.addEventListener('pointerup', () => { panning = false; });

    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', renderSvg, { signal: ac.signal });
    renderSvg();
    renderInspector();
    updateStatusPill();

    return {
      destroy() { stopPlayback(); ac.abort(); },
      dispose() { stopPlayback(); ac.abort(); },
      setPaused(val) { if (val) stopPlayback(); }
    };
  }

  // =========================================================================
  // 4. Clean Circuit Schematic Preview (circuit_sim — upgraded in Phase 3)
  // =========================================================================
  function mountCircuitPreview(container, spec) {
    const grid = spec.grid || { cols: 14, rows: 9 };
    const step = 44, pad = 28;
    const w = grid.cols * step + pad * 2;
    const h = grid.rows * step + pad * 2;
    const pt = ([gx, gy]) => [pad + gx * step, pad + gy * step];
    const ns = 'http://www.w3.org/2000/svg';
    const s = (tag, attrs = {}) => {
      const el = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      return el;
    };

    const wrap = document.createElement('div');
    wrap.className = 'circuit-preview';
    const pal = palette();
    const svgEl = s('svg', { viewBox: `0 0 ${w} ${h}`, class: 'circuit-svg', role: 'img', 'aria-label': spec.title || 'Circuit Schematic' });

    for (let x = 0; x <= grid.cols; x++) {
      for (let y = 0; y <= grid.rows; y++) {
        const [px, py] = pt([x, y]);
        svgEl.append(s('circle', { cx: px, cy: py, r: 1.5, fill: pal.grid }));
      }
    }
    for (const wire of (spec.wires || [])) {
      const [x1, y1] = pt(wire.from), [x2, y2] = pt(wire.to);
      svgEl.append(s('line', { x1, y1, x2, y2, stroke: pal.accent, 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
    }
    for (const c of (spec.components || [])) {
      const [cx, cy] = pt([c.x, c.y]);
      const g = s('g', { transform: `translate(${cx},${cy})` });
      g.append(s('rect', { x: -19, y: -13, width: 38, height: 26, rx: 6, fill: pal.bg, stroke: pal.cyan, 'stroke-width': 1.6 }));
      const abbr = { battery: 'V', resistor: 'R', bulb: 'L', switch: c.closed ? 'S-ON' : 'S-OFF', ammeter: 'A', voltmeter: 'V_m', capacitor: 'C', ground: 'GND', current_source: 'I' }[c.type] || c.type.slice(0, 3);
      const t = s('text', { x: 0, y: 4, 'text-anchor': 'middle', fill: pal.ink, 'font-size': 10, 'font-family': 'JetBrains Mono, monospace' });
      t.textContent = abbr;
      g.append(t);
      const valText = c.label || (c.value != null ? `${c.value}${c.unit || ''}` : '');
      if (valText) {
        const lbl = s('text', { x: 0, y: -17, 'text-anchor': 'middle', fill: pal.text, 'font-size': 10 });
        lbl.textContent = valText;
        g.append(lbl);
      }
      svgEl.append(g);
    }

    wrap.append(svgEl);
    if (spec.instructions) {
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = spec.instructions;
      wrap.append(p);
    }
    container.replaceChildren(wrap);
  }

  host.StemLab2D = { mountGraph2D, mountOpticsWave, mountPathway, mountCircuitPreview };
})(window);
