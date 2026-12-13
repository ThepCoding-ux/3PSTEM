(function (host) {
  const icon = (name, size = 14) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const isCream = () => document.documentElement.dataset.theme === 'cream';
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const COMPONENT_META = {
    battery: { label: 'แบตเตอรี่ (V)', short: 'V', defaultValue: 12, unit: 'V', units: ['V', 'mV', 'kV'] },
    resistor: { label: 'ตัวต้านทาน (R)', short: 'R', defaultValue: 100, unit: 'ohm', units: ['ohm', 'kohm', 'Mohm'] },
    bulb: { label: 'หลอดไฟ (L)', short: 'L', defaultValue: 50, unit: 'ohm', units: ['ohm', 'kohm'] },
    switch: { label: 'สวิตช์ (SW)', short: 'SW', defaultValue: null, unit: '', units: [] },
    ammeter: { label: 'แอมมิเตอร์ (A)', short: 'A', defaultValue: null, unit: '', units: [] },
    voltmeter: { label: 'โวลต์มิเตอร์ (Vm)', short: 'Vm', defaultValue: null, unit: '', units: [] },
    capacitor: { label: 'ตัวเก็บประจุ (C)', short: 'C', defaultValue: 100, unit: 'uF', units: ['uF', 'mF', 'F', 'nF'] },
    ground: { label: 'กราวด์ (GND)', short: 'GND', defaultValue: null, unit: '', units: [] },
    current_source: { label: 'แหล่งจ่ายกระแส (I)', short: 'I', defaultValue: 0.5, unit: 'A', units: ['A', 'mA'] }
  };

  const PALETTE_ITEMS = [
    ['select', 'เลือก / ย้าย'],
    ['wire', 'เดินสายไฟ'],
    ['battery', 'แบตเตอรี่'],
    ['resistor', 'ตัวต้านทาน'],
    ['bulb', 'หลอดไฟ'],
    ['switch', 'สวิตช์'],
    ['ammeter', 'แอมมิเตอร์'],
    ['voltmeter', 'โวลต์มิเตอร์'],
    ['capacitor', 'ตัวเก็บประจุ'],
    ['ground', 'กราวด์'],
    ['current_source', 'แหล่งกระแส'],
    ['delete', 'ลบชิ้นส่วน']
  ];

  function cloneSpec(raw = {}) {
    return {
      title: raw.title || 'Interactive DC Circuit',
      grid: { cols: Number(raw.grid?.cols) || 14, rows: Number(raw.grid?.rows) || 9 },
      components: Array.isArray(raw.components) ? raw.components.map(c => ({ ...c })) : [],
      wires: Array.isArray(raw.wires) ? raw.wires.map(w => ({ from: [...w.from], to: [...w.to] })) : [],
      instructions: raw.instructions || ''
    };
  }

  function themePalette(forceLight = false) {
    const light = forceLight || isCream();
    return light
      ? {
          bg: forceLight ? '#ffffff' : '#fdfbf7',
          gridDot: 'rgba(31, 27, 22, 0.16)',
          wire: '#334155',
          wireActive: '#0f766e',
          ink: '#1f1b16',
          muted: '#5e554a',
          accent: '#0f766e',
          cyan: '#0284c7',
          particle: '#0f766e',
          electron: '#0284c7',
          bulbGlow: 'rgba(217, 119, 6, ',
          bulbCore: '#d97706',
          select: '#0284c7',
          neg: '#dc2626'
        }
      : {
          bg: '#0b0d14',
          gridDot: 'rgba(238, 240, 245, 0.15)',
          wire: '#64748b',
          wireActive: '#2dd4bf',
          ink: '#eef0f5',
          muted: '#a3a9b8',
          accent: '#2dd4bf',
          cyan: '#38bdf8',
          particle: '#2dd4bf',
          electron: '#38bdf8',
          bulbGlow: 'rgba(229, 168, 75, ',
          bulbCore: '#fbbf24',
          select: '#38bdf8',
          neg: '#e5484d'
        };
  }

  function mount(container, rawSpec = {}, options = {}) {
    let spec = cloneSpec(rawSpec);
    if (!spec.components.length && !spec.wires.length && !options.blank) {
      spec = cloneSpec(host.StemCircuitMNA.PRESET_CIRCUITS.voltage_divider);
    }

    const state = {
      tool: 'select',
      selectedCompId: spec.components[0]?.id || null,
      running: options.autoRun !== false,
      electronFlow: false,
      showNodeVoltages: true,
      sim: null,
      hoverGrid: null,
      wireAnchor: null,
      dragCompId: null,
      phase: 0,
      uidCounter: spec.components.length + 1
    };

    const solveNow = () => {
      state.sim = host.StemCircuitMNA.solve(spec);
      return state.sim;
    };
    solveNow();

    const wrap = document.createElement('div');
    wrap.className = 'circuit-sim-shell';

    // Top action HUD + Tool palette
    const paletteBar = document.createElement('div');
    paletteBar.className = 'circuit-palette';
    for (const [id, label] of PALETTE_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.circuitTool = id;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(state.tool === id));
      btn.addEventListener('click', () => {
        state.tool = id;
        state.wireAnchor = null;
        paletteBar.querySelectorAll('[data-circuit-tool]').forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
        draw();
      });
      paletteBar.append(btn);
    }

    const wb = document.createElement('div');
    wb.className = 'lab-workbench';

    const stage = document.createElement('div');
    stage.className = 'lab-stage circuit-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'lab-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', spec.title || 'Interactive DC Circuit Simulator');

    const hudTop = document.createElement('div');
    hudTop.className = 'lab-hud-top';

    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'primary';

    const flowBtn = document.createElement('button');
    flowBtn.type = 'button';
    flowBtn.className = 'btn-quiet';
    const syncFlowBtn = () => {
      flowBtn.textContent = state.electronFlow ? 'ทิศอิเล็กตรอน e⁻' : 'กระแสสมมติ I⁺';
      flowBtn.setAttribute('aria-pressed', String(state.electronFlow));
    };
    syncFlowBtn();
    flowBtn.addEventListener('click', () => { state.electronFlow = !state.electronFlow; syncFlowBtn(); draw(); });

    const probeBtn = document.createElement('button');
    probeBtn.type = 'button';
    probeBtn.className = 'btn-quiet';
    probeBtn.textContent = 'ศักย์จุด (V)';
    probeBtn.setAttribute('aria-pressed', String(state.showNodeVoltages));
    probeBtn.addEventListener('click', () => {
      state.showNodeVoltages = !state.showNodeVoltages;
      probeBtn.setAttribute('aria-pressed', String(state.showNodeVoltages));
      draw();
    });

    const presetSel = document.createElement('select');
    presetSel.className = 'compact-select';
    presetSel.setAttribute('aria-label', 'ตัวอย่างวงจรสำเร็จรูป');
    presetSel.append(
      new Option('เลือกวงจรตัวอย่าง…', ''),
      new Option('วงจรแบ่งแรงดัน 12V', 'voltage_divider'),
      new Option('วงจรขนานหลอดไฟ 2 ดวง', 'parallel_bulbs'),
      new Option('สะพานวีตสโตน (Bridge)', 'wheatstone_bridge'),
      new Option('ล้างแผงวงจร', 'empty')
    );
    presetSel.addEventListener('change', () => {
      const p = host.StemCircuitMNA.PRESET_CIRCUITS[presetSel.value];
      if (!p) return;
      spec = cloneSpec({ ...p, instructions: spec.instructions });
      state.selectedCompId = spec.components[0]?.id || null;
      state.wireAnchor = null;
      presetSel.value = '';
      solveNow();
      renderInspector();
      draw();
      options.onChange?.();
    });

    const rotBtn = document.createElement('button');
    rotBtn.type = 'button';
    rotBtn.className = 'btn-quiet';
    rotBtn.innerHTML = `${icon('rotateCcw', 13)}<span>หมุน 90°</span>`;
    rotBtn.addEventListener('click', () => rotateSelected());

    const hudLeft = document.createElement('div');
    hudLeft.className = 'lab-hud-actions';
    hudLeft.append(runBtn, flowBtn, probeBtn, rotBtn, presetSel);
    hudTop.append(hudLeft);

    stage.append(canvas, hudTop);

    // Inspector
    const inspector = document.createElement('aside');
    inspector.className = 'lab-inspector';
    const propBox = document.createElement('div');
    const readoutBox = document.createElement('div');
    readoutBox.className = 'circuit-readout';
    inspector.append(propBox, readoutBox);
    if (spec.instructions) {
      const inst = document.createElement('p');
      inst.className = 'hint';
      inst.textContent = spec.instructions;
      inspector.append(inst);
    }

    wb.append(stage, inspector);
    wrap.append(paletteBar, wb);
    container.replaceChildren(wrap);

    function syncRunButton() {
      runBtn.setAttribute('aria-pressed', String(state.running));
      runBtn.innerHTML = `${icon(state.running ? 'pause' : 'play', 14)}<span>${state.running ? 'กำลังจำลอง (Pause)' : 'จำลองวงจร (Run)'}</span>`;
    }
    syncRunButton();
    runBtn.addEventListener('click', () => {
      state.running = !state.running;
      syncRunButton();
      if (state.running) solveNow();
      renderInspector();
      draw();
    });

    function rotateSelected() {
      const comp = spec.components.find(c => c.id === state.selectedCompId);
      if (!comp) return;
      comp.rotation = ((comp.rotation || 0) + 90) % 360;
      solveNow();
      renderInspector();
      draw();
      options.onChange?.();
    }

    function renderInspector() {
      propBox.replaceChildren();
      const sel = spec.components.find(c => c.id === state.selectedCompId);
      if (sel) {
        const meta = COMPONENT_META[sel.type] || { label: sel.type, units: [] };
        const title = document.createElement('h3');
        title.textContent = meta.label + ' · ' + sel.id;
        propBox.append(title);

        const row = document.createElement('div');
        row.className = 'upload-controls';

        const lblWrap = document.createElement('label');
        lblWrap.textContent = 'ป้ายชื่อ';
        const lblInput = document.createElement('input');
        lblInput.value = sel.label || '';
        lblInput.placeholder = meta.short;
        lblInput.addEventListener('input', () => {
          sel.label = lblInput.value.trim();
          draw();
          options.onChange?.();
        });
        lblWrap.append(lblInput);
        row.append(lblWrap);

        if (meta.defaultValue !== null) {
          const valWrap = document.createElement('label');
          valWrap.textContent = 'ค่า (' + (sel.unit || meta.unit) + ')';
          const valInput = document.createElement('input');
          valInput.type = 'number';
          valInput.step = 'any';
          valInput.className = 'tabular-num';
          valInput.value = String(sel.value ?? meta.defaultValue);
          valInput.addEventListener('input', () => {
            const num = Number(valInput.value);
            if (Number.isFinite(num)) {
              sel.value = num;
              solveNow();
              renderReadout();
              draw();
              options.onChange?.();
            }
          });
          valWrap.append(valInput);
          row.append(valWrap);
        }
        propBox.append(row);

        const actions = document.createElement('div');
        actions.className = 'tools';
        if (sel.type === 'switch') {
          const swBtn = document.createElement('button');
          swBtn.type = 'button';
          swBtn.className = 'chip-btn';
          swBtn.textContent = sel.closed !== false ? 'สถานะ: ปิดวงจร (ON)' : 'สถานะ: เปิดวงจร (OFF)';
          swBtn.addEventListener('click', () => {
            sel.closed = sel.closed === false;
            solveNow();
            renderInspector();
            draw();
            options.onChange?.();
          });
          actions.append(swBtn);
        }
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-quiet is-danger';
        delBtn.innerHTML = `${icon('trash', 13)}<span>ลบชิ้นส่วน</span>`;
        delBtn.addEventListener('click', () => {
          spec.components = spec.components.filter(c => c.id !== sel.id);
          state.selectedCompId = spec.components[0]?.id || null;
          solveNow();
          renderInspector();
          draw();
          options.onChange?.();
        });
        actions.append(delBtn);
        propBox.append(actions);
      } else {
        const hint = document.createElement('p');
        hint.className = 'hint';
        hint.textContent = 'คลิกเลือกอุปกรณ์บนแผงเพื่อแก้ค่า หรือเลือก "เดินสายไฟ" เพื่อลากเชื่อมต่อระหว่างจุดกริด';
        propBox.append(hint);
      }
      renderReadout();
    }

    function renderReadout() {
      readoutBox.replaceChildren();
      const sim = state.sim || solveNow();
      if (!sim.ok) {
        const alert = document.createElement('div');
        alert.className = 'callout is-warning';
        alert.innerHTML = `<strong>เกิดไฟฟ้าลัดวงจร (Short Circuit)</strong><p>${StemMath.escape(sim.warnings?.[0] || sim.error)}</p>`;
        readoutBox.append(alert);
        return;
      }

      const h3 = document.createElement('h3');
      h3.textContent = 'ผลการวัดและจำลอง MNA';
      readoutBox.append(h3);

      const grid = document.createElement('dl');
      grid.className = 'telemetry-grid';
      for (const c of spec.components) {
        const res = sim.components[c.id];
        if (!res || c.type === 'ground') continue;
        const box = document.createElement('div');
        box.className = 'telemetry-cell';
        const dt = document.createElement('dt');
        dt.textContent = `${c.label || c.id} (${c.type})`;
        const dd = document.createElement('dd');
        dd.className = 'tabular-num';
        if (c.type === 'voltmeter') dd.textContent = `${res.voltage_drop.toFixed(2)} V`;
        else if (c.type === 'ammeter') dd.textContent = `${res.current.toFixed(3)} A`;
        else if (c.type === 'capacitor') dd.textContent = `${Math.abs(res.voltage_drop).toFixed(2)} V · Q=${res.charge_c ?? 0} C`;
        else dd.textContent = `${Math.abs(res.current).toFixed(3)} A · ${Math.abs(res.voltage_drop).toFixed(2)} V · ${res.power.toFixed(2)} W`;
        box.append(dt, dd);
        grid.append(box);
      }
      if (grid.children.length) readoutBox.append(grid);

      if (sim.warnings?.length) {
        const w = document.createElement('p');
        w.className = 'field-error';
        w.textContent = sim.warnings[0];
        readoutBox.append(w);
      }
    }

    // Geometry Mapping
    function layoutMetrics(w, h) {
      const cols = spec.grid.cols || 14;
      const rows = spec.grid.rows || 9;
      const pad = 34;
      const step = Math.max(22, Math.min((w - pad * 2) / cols, (h - pad * 2) / rows));
      const ox = (w - cols * step) / 2;
      const oy = (h - rows * step) / 2;
      return {
        cols, rows, step, ox, oy,
        toPx: ([gx, gy]) => [ox + gx * step, oy + gy * step],
        toGrid: (px, py) => [
          Math.max(0, Math.min(cols, Math.round((px - ox) / step))),
          Math.max(0, Math.min(rows, Math.round((py - oy) / step)))
        ]
      };
    }

    function drawComponentSymbol(ctx, comp, m, pal, simRes, isSelected) {
      const [cx, cy] = m.toPx([comp.x, comp.y]);
      const { t1, t2 } = host.StemCircuitMNA.componentTerminals(comp);
      const [p1x, p1y] = m.toPx(t1);
      const [p2x, p2y] = m.toPx(t2);
      const s = m.step;

      ctx.save();
      // Selection ring
      if (isSelected) {
        ctx.strokeStyle = pal.select;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(cx - s * 0.72, cy - s * 0.56, s * 1.44, s * 1.12);
        ctx.setLineDash([]);
      }

      // Leads to terminals
      if (comp.type !== 'ground') {
        ctx.strokeStyle = pal.wire;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(cx, cy);
        ctx.lineTo(p2x, p2y);
        ctx.stroke();

        // Terminal dots
        for (const [tx, ty] of [[p1x, p1y], [p2x, p2y]]) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath(); ctx.arc(tx, ty, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Bulb radial glow
      if (comp.type === 'bulb' && state.running && simRes?.brightness > 0.01) {
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, s * 0.95);
        grad.addColorStop(0, pal.bulbGlow + (0.65 * simRes.brightness).toFixed(2) + ')');
        grad.addColorStop(1, pal.bulbGlow + '0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.95, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(cx, cy);
      ctx.rotate(((Number(comp.rotation) || 0) * Math.PI) / 180);

      // Clear middle gap behind symbol
      ctx.fillStyle = pal.bg;
      if (comp.type !== 'ground') ctx.fillRect(-s * 0.5, -s * 0.36, s, s * 0.72);

      ctx.strokeStyle = pal.ink;
      ctx.fillStyle = pal.ink;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (comp.type === 'battery') {
        ctx.beginPath();
        ctx.moveTo(-4, -s * 0.2); ctx.lineTo(-4, s * 0.2); // t1 (-)
        ctx.moveTo(4, -s * 0.36); ctx.lineTo(4, s * 0.36); // t2 (+)
        ctx.stroke();
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillText('+', 7, -s * 0.22);
      } else if (comp.type === 'resistor') {
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, 0);
        const zig = [-0.36, -0.22, -0.07, 0.07, 0.22, 0.36];
        zig.forEach((zx, i) => ctx.lineTo(s * zx, (i % 2 === 0 ? -1 : 1) * s * 0.22));
        ctx.lineTo(s * 0.5, 0);
        ctx.stroke();
      } else if (comp.type === 'bulb') {
        ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
        if (state.running && simRes?.brightness > 0.05) {
          ctx.fillStyle = pal.bulbGlow + (0.28 + 0.45 * simRes.brightness).toFixed(2) + ')';
          ctx.fill();
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-s * 0.22, -s * 0.22); ctx.lineTo(s * 0.22, s * 0.22);
        ctx.moveTo(-s * 0.22, s * 0.22); ctx.lineTo(s * 0.22, -s * 0.22);
        ctx.stroke();
      } else if (comp.type === 'switch') {
        ctx.beginPath(); ctx.arc(-s * 0.35, 0, 3.5, 0, Math.PI * 2); ctx.arc(s * 0.35, 0, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = comp.closed !== false ? pal.accent : pal.neg;
        ctx.beginPath();
        ctx.moveTo(-s * 0.35, 0);
        if (comp.closed !== false) ctx.lineTo(s * 0.35, 0);
        else ctx.lineTo(s * 0.28, -s * 0.32);
        ctx.stroke();
      } else if (comp.type === 'ammeter' || comp.type === 'voltmeter') {
        ctx.strokeStyle = comp.type === 'ammeter' ? pal.accent : pal.cyan;
        ctx.beginPath(); ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2); ctx.fillStyle = pal.bg; ctx.fill(); ctx.stroke();
        ctx.fillStyle = pal.ink;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(comp.type === 'ammeter' ? 'A' : 'V', 0, 0);
      } else if (comp.type === 'capacitor') {
        ctx.beginPath();
        ctx.moveTo(-5, -s * 0.32); ctx.lineTo(-5, s * 0.32);
        ctx.moveTo(5, -s * 0.32); ctx.lineTo(5, s * 0.32);
        ctx.stroke();
      } else if (comp.type === 'ground') {
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, s * 0.22);
        ctx.moveTo(-s * 0.28, s * 0.22); ctx.lineTo(s * 0.28, s * 0.22);
        ctx.moveTo(-s * 0.18, s * 0.34); ctx.lineTo(s * 0.18, s * 0.34);
        ctx.moveTo(-s * 0.08, s * 0.46); ctx.lineTo(s * 0.08, s * 0.46);
        ctx.stroke();
      } else if (comp.type === 'current_source') {
        ctx.beginPath(); ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2); ctx.fillStyle = pal.bg; ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-s * 0.2, 0); ctx.lineTo(s * 0.2, 0);
        ctx.lineTo(s * 0.06, -s * 0.12); ctx.moveTo(s * 0.2, 0); ctx.lineTo(s * 0.06, s * 0.12);
        ctx.stroke();
      }
      ctx.restore();

      // Label & Live telemetry tag
      let text = comp.label || '';
      if (!text && comp.value != null) text = `${comp.value}${comp.unit || ''}`;
      if (state.running && simRes) {
        if (comp.type === 'ammeter') text = `${simRes.current.toFixed(2)} A`;
        else if (comp.type === 'voltmeter') text = `${simRes.voltage_drop.toFixed(2)} V`;
      }
      if (text) {
        ctx.fillStyle = comp.type === 'ammeter' || comp.type === 'voltmeter' ? pal.cyan : pal.muted;
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(text, cx, cy - s * 0.48);
      }
    }

    function renderToContext(ctx, w, h, forceLight = false) {
      const pal = themePalette(forceLight);
      const m = layoutMetrics(w, h);
      const sim = state.sim || solveNow();

      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);

      // Grid dots
      ctx.fillStyle = pal.gridDot;
      for (let gx = 0; gx <= m.cols; gx++) {
        for (let gy = 0; gy <= m.rows; gy++) {
          const [px, py] = m.toPx([gx, gy]);
          ctx.fillRect(px - 1, py - 1, 2, 2);
        }
      }

      // Wires + current particle animation
      const anim = state.running && sim.ok && !forceLight && !isReducedMotion();
      spec.wires.forEach((wire, idx) => {
        const [x1, y1] = m.toPx(wire.from);
        const [x2, y2] = m.toPx(wire.to);
        const cur = sim.wires[idx]?.current_est || 0;
        const active = state.running && sim.ok && Math.abs(cur) > 1e-5;

        ctx.strokeStyle = active ? pal.wireActive : pal.wire;
        ctx.lineWidth = active ? 2.8 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

        if (active && !forceLight) {
          const signedCur = state.electronFlow ? -cur : cur;
          const dir = signedCur >= 0 ? 1 : -1;
          const speed = Math.min(2.6, 0.35 + Math.log10(1 + Math.abs(cur) * 20) * 1.2);
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const count = Math.max(1, Math.floor(len / 34));
          ctx.fillStyle = state.electronFlow ? pal.electron : pal.particle;
          for (let i = 0; i < count; i++) {
            const rawT = anim ? ((i / count) + state.phase * speed * dir) : ((i + 0.5) / count);
            const t = ((rawT % 1) + 1) % 1;
            const px = x1 + (x2 - x1) * t;
            const py = y1 + (y2 - y1) * t;
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // Live wire preview
      if (state.tool === 'wire' && state.wireAnchor && state.hoverGrid && !forceLight) {
        const [ax, ay] = state.wireAnchor;
        const [hx, hy] = state.hoverGrid;
        const [x1, y1] = m.toPx([ax, ay]);
        const [mx, my] = m.toPx([hx, ay]);
        const [x2, y2] = m.toPx([hx, hy]);
        ctx.strokeStyle = pal.cyan;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.setLineDash([]);
      }

      // Hover grid indicator
      if (state.hoverGrid && !forceLight) {
        const [hx, hy] = m.toPx(state.hoverGrid);
        ctx.strokeStyle = pal.cyan;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.stroke();
      }

      // Components
      for (const comp of spec.components) {
        drawComponentSymbol(ctx, comp, m, pal, sim.components?.[comp.id], !forceLight && comp.id === state.selectedCompId);
      }

      // Node voltage badges (on component terminals)
      if (state.showNodeVoltages && state.running && sim.ok && !forceLight) {
        const shown = new Set();
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        for (const [k, info] of Object.entries(sim.pointNodes || {})) {
          if (shown.has(info.nodeId)) continue;
          shown.add(info.nodeId);
          const [gx, gy] = k.split(',').map(Number);
          const [px, py] = m.toPx([gx, gy]);
          ctx.fillStyle = pal.accent;
          ctx.fillText(`${info.voltage.toFixed(1)}V`, px + 5, py + 11);
        }
      }
    }

    function draw() {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || 620));
      const h = Math.max(340, Math.round(rect.height || 390));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderToContext(ctx, w, h, false);
    }

    // Pointer Interaction
    function pointerGrid(e) {
      const rect = canvas.getBoundingClientRect();
      const m = layoutMetrics(rect.width, rect.height);
      return { pt: m.toGrid(e.clientX - rect.left, e.clientY - rect.top), px: e.clientX - rect.left, py: e.clientY - rect.top, m };
    }

    function findCompNear(gx, gy) {
      return spec.components.find(c => Math.hypot(c.x - gx, c.y - gy) <= 0.65);
    }

    function pointOnSegDist(px, py, [x1, y1], [x2, y2]) {
      const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      if (l2 === 0) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
      return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
    }

    canvas.addEventListener('pointermove', e => {
      const { pt } = pointerGrid(e);
      state.hoverGrid = pt;
      if (state.dragCompId) {
        const comp = spec.components.find(c => c.id === state.dragCompId);
        if (comp && (comp.x !== pt[0] || comp.y !== pt[1])) {
          comp.x = pt[0]; comp.y = pt[1];
          solveNow();
          renderReadout();
          options.onChange?.();
        }
      }
      draw();
    });

    canvas.addEventListener('pointerdown', e => {
      canvas.focus();
      const { pt } = pointerGrid(e);
      const [gx, gy] = pt;

      if (state.tool === 'delete') {
        const hitC = findCompNear(gx, gy);
        if (hitC) {
          spec.components = spec.components.filter(c => c.id !== hitC.id);
          if (state.selectedCompId === hitC.id) state.selectedCompId = null;
        } else {
          const wIdx = spec.wires.findIndex(w => pointOnSegDist(gx, gy, w.from, w.to) < 0.45);
          if (wIdx >= 0) spec.wires.splice(wIdx, 1);
        }
        solveNow(); renderInspector(); draw(); options.onChange?.();
        return;
      }

      if (state.tool === 'wire') {
        if (!state.wireAnchor) {
          state.wireAnchor = [gx, gy];
        } else {
          const [ax, ay] = state.wireAnchor;
          if (ax !== gx || ay !== gy) {
            if (ax === gx || ay === gy) {
              spec.wires.push({ from: [ax, ay], to: [gx, gy] });
            } else {
              spec.wires.push({ from: [ax, ay], to: [gx, ay] }, { from: [gx, ay], to: [gx, gy] });
            }
          }
          state.wireAnchor = null;
          solveNow(); renderReadout(); draw(); options.onChange?.();
        }
        return;
      }

      if (COMPONENT_META[state.tool]) {
        const meta = COMPONENT_META[state.tool];
        const id = meta.short.toLowerCase() + state.uidCounter++;
        const item = {
          id, type: state.tool, x: gx, y: gy, rotation: 0,
          ...(meta.defaultValue !== null ? { value: meta.defaultValue, unit: meta.unit } : {}),
          ...(state.tool === 'switch' ? { closed: true } : {}),
          label: meta.short
        };
        spec.components.push(item);
        state.selectedCompId = id;
        state.tool = 'select';
        paletteBar.querySelectorAll('[data-circuit-tool]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.circuitTool === 'select')));
        solveNow(); renderInspector(); draw(); options.onChange?.();
        return;
      }

      // Select / Toggle Switch / Start Drag
      const hit = findCompNear(gx, gy);
      if (hit) {
        if (hit.id === state.selectedCompId && hit.type === 'switch') {
          hit.closed = hit.closed === false;
          solveNow(); renderInspector(); draw(); options.onChange?.();
          return;
        }
        state.selectedCompId = hit.id;
        state.dragCompId = hit.id;
        renderInspector();
        draw();
      } else {
        state.selectedCompId = null;
        renderInspector();
        draw();
      }
    });

    canvas.addEventListener('pointerup', () => { state.dragCompId = null; });
    canvas.addEventListener('pointercancel', () => { state.dragCompId = null; });
    canvas.addEventListener('keydown', e => {
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); rotateSelected(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedCompId) {
        e.preventDefault();
        spec.components = spec.components.filter(c => c.id !== state.selectedCompId);
        state.selectedCompId = null;
        solveNow(); renderInspector(); draw(); options.onChange?.();
      }
    });

    let rafId = 0, lastTs = 0;
    const loop = ts => {
      if (!wrap.isConnected) return;
      if (lastTs && state.running && state.sim?.ok && !isReducedMotion()) {
        state.phase = (state.phase + Math.min(0.05, (ts - lastTs) / 1000) * 0.45) % 1;
        draw();
      }
      lastTs = ts;
      rafId = requestAnimationFrame(loop);
    };
    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', draw, { signal: ac.signal });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    ro?.observe(stage);

    renderInspector();
    draw();
    rafId = requestAnimationFrame(loop);

    function exportPngDataUrl() {
      const off = document.createElement('canvas');
      off.width = 960; off.height = 580;
      const ctx = off.getContext('2d');
      renderToContext(ctx, 960, 580, true);
      return off.toDataURL('image/png');
    }

    function exportSubmission() {
      const simulation = solveNow();
      return {
        png_data_url: exportPngDataUrl(),
        structured_json: {
          kind: 'circuit_sim',
          grid: spec.grid,
          components: spec.components,
          wires: spec.wires,
          simulation: {
            ok: simulation.ok,
            error: simulation.error,
            nodeVoltages: simulation.nodeVoltages,
            components: simulation.components
          }
        }
      };
    }

    return {
      getSpec: () => cloneSpec(spec),
      solveNow,
      exportPngDataUrl,
      exportSubmission,
      hasWork: () => spec.components.length > 0 || spec.wires.length > 0,
      destroy() {
        cancelAnimationFrame(rafId);
        ac.abort();
        ro?.disconnect();
      }
    };
  }

  host.StemCircuitSim = { mount, COMPONENT_META };
})(window);
