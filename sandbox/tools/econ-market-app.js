(function (host) {
  'use strict';
  // Zero-XSS Econ Demand-Supply Lab (textContent + SVG createElementNS only, NO innerHTML)

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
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
    const logic = host.StemEconLogic;
    if (!container || !logic) return null;

    const state = {
      aD: 100, bD: 2, aS: 10, bS: 1,
      shiftD: 0, shiftS: 0,
      tax: 0,
      priceControl: 'none',
      controlPrice: 40,
      depth: 'L2_HS'
    };

    const root = el('section', '', 'ec-shell');
    const style = document.createElement('style');
    style.textContent = `
      .ec-shell { display: flex; flex-direction: column; gap: 10px; color: var(--text); font: 400 13px/1.45 system-ui, -apple-system, "IBM Plex Sans Thai", sans-serif; }
      .ec-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
      .ec-btn { cursor: pointer; font-size: 12px; padding: 4px 8px; }
      .ec-btn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
      .ec-grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(240px, 1fr); gap: 10px; }
      .ec-plot-wrap, .ec-panel { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 10px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
      .ec-svg { width: 100%; height: 360px; display: block; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; touch-action: none; }
      .ec-panel label { display: grid; gap: 2px; font-size: 12px; color: var(--secondary); }
      .ec-val { color: var(--accent); font-family: ui-monospace, monospace; }
      .ec-kv { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin: 0; }
      .ec-kv div { padding: 5px 8px; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); }
      .ec-kv dt { font-size: 10px; color: var(--muted); }
      .ec-kv dd { margin: 1px 0 0; font-size: 12px; font-family: ui-monospace, monospace; }
      .ec-note { margin: 0; font-size: 12px; color: var(--secondary); }
      .ec-legend { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; color: var(--secondary); }
      .ec-curve-drag { cursor: ew-resize; }
      @media (max-width: 680px) { .ec-grid { grid-template-columns: 1fr; } .ec-svg { height: 280px; } }
      @media (prefers-reduced-motion: reduce) { .ec-shell * { transition: none !important; animation: none !important; } }
    `;
    root.appendChild(style);

    const presetBar = el('div', '', 'ec-bar');
    const depthBar = el('div', '', 'ec-bar');
    const grid = el('div', '', 'ec-grid');
    const plotWrap = el('div', '', 'ec-plot-wrap');
    const svg = svgEl('svg', { viewBox: '0 0 560 360', class: 'ec-svg', role: 'img', 'aria-label': 'กราฟอุปสงค์และอุปทานแบบโต้ตอบ' });
    const legend = el('div', '', 'ec-legend');
    legend.append(
      el('span', 'ลากเส้น D หรือ S ซ้าย-ขวาได้โดยตรง'),
      el('span', 'CS = สีเขียวอมฟ้า'),
      el('span', 'PS = สีฟ้า'),
      el('span', 'Tax = สีเหลือง'),
      el('span', 'DWL = สีแดง')
    );
    plotWrap.append(svg, legend);

    const panel = el('aside', '', 'ec-panel');
    const controls = {};

    function addSlider(key, label, min, max, step, unit = '') {
      const lbl = el('label');
      const head = el('span', `${label} `);
      const valEl = el('span', String(state[key]) + unit, 'ec-val');
      head.appendChild(valEl);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inp.value = String(state[key]);
      inp.addEventListener('input', () => {
        state[key] = Number(inp.value);
        render();
      });
      lbl.append(head, inp);
      panel.appendChild(lbl);
      controls[key] = { inp, valEl, unit };
    }

    addSlider('shiftD', 'Shift อุปสงค์ (Delta D)', -40, 50, 1);
    addSlider('shiftS', 'Shift อุปทาน (Delta S)', -40, 40, 1);
    addSlider('tax', 'ภาษี (+) / อุดหนุน (-)', -20, 35, 1);

    const pcLbl = el('label', 'การแทรกแซงราคา');
    const pcSel = document.createElement('select');
    pcSel.append(
      new Option('ไม่มี (ตลาดเสรี)', 'none'),
      new Option('เพดานราคา (Price Ceiling)', 'ceiling'),
      new Option('ราคาขั้นต่ำ (Price Floor)', 'floor')
    );
    pcSel.addEventListener('change', () => { state.priceControl = pcSel.value; render(); });
    pcLbl.appendChild(pcSel);
    panel.appendChild(pcLbl);

    addSlider('controlPrice', 'ราคาควบคุม (P_c)', 5, 95, 1);

    const readout = el('dl', '', 'ec-kv');
    const depthNote = el('p', '', 'ec-note');
    panel.append(readout, depthNote);

    grid.append(plotWrap, panel);
    root.append(presetBar, depthBar, grid);
    container.replaceChildren(root);

    // Coordinate mapping
    const padL = 52, padR = 24, padT = 22, padB = 42;
    const W = 560, H = 360;
    const qMax = 75, pMax = 140;
    const toX = q => padL + (q / qMax) * (W - padL - padR);
    const toY = p => padT + (1 - p / pMax) * (H - padT - padB);
    const dxToDelta = (dx, slope) => (dx / (W - padL - padR)) * qMax * slope;

    let draggingCurve = null;
    let dragStartX = 0;
    let dragStartShift = 0;

    svg.addEventListener('pointermove', ev => {
      if (!draggingCurve) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = W / Math.max(200, rect.width || W);
      const dx = (ev.clientX - dragStartX) * scaleX;
      if (draggingCurve === 'D') {
        state.shiftD = Math.max(-40, Math.min(50, Math.round(dragStartShift + dxToDelta(dx, state.bD))));
      } else if (draggingCurve === 'S') {
        state.shiftS = Math.max(-40, Math.min(40, Math.round(dragStartShift + dxToDelta(dx, state.bS))));
      }
      render();
    });
    const endDrag = ev => {
      draggingCurve = null;
      try {
        if (Number.isFinite(ev?.pointerId)) svg.releasePointerCapture?.(ev.pointerId);
      } catch {}
    };
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);

    function startCurveDrag(kind, ev) {
      draggingCurve = kind;
      dragStartX = ev.clientX;
      dragStartShift = kind === 'D' ? state.shiftD : state.shiftS;
      try {
        if (Number.isFinite(ev?.pointerId)) svg.setPointerCapture?.(ev.pointerId);
      } catch {}
      ev.preventDefault?.();
    }

    function poly(pts, fill, opacity = 0.28) {
      const str = pts.map(([q, p]) => `${toX(Math.max(0, Math.min(qMax, q)))},${toY(Math.max(0, Math.min(pMax, p)))}`).join(' ');
      return svgEl('polygon', { points: str, fill, 'fill-opacity': opacity, stroke: 'none' });
    }

    function render() {
      if (!svg.isConnected) return;
      const m = logic.solveMarket(state);
      const isCream = document.documentElement.dataset.theme === 'cream';
      const pal = isCream
        ? { axis: '#5e554a', grid: 'rgba(31,27,22,0.08)', text: '#1f1b16', demand: '#0284c7', supply: '#0f766e', cs: '#0ea5e9', ps: '#14b8a6', tax: '#d97706', dwl: '#dc2626' }
        : { axis: '#94a3b8', grid: 'rgba(238,240,245,0.08)', text: '#eef0f5', demand: '#38bdf8', supply: '#2dd4bf', cs: '#38bdf8', ps: '#2dd4bf', tax: '#f59e0b', dwl: '#e5484d' };

      for (const [k, c] of Object.entries(controls)) {
        c.inp.value = String(state[k]);
        c.valEl.textContent = String(state[k]) + c.unit;
      }
      pcSel.value = state.priceControl;
      controls.controlPrice.inp.disabled = state.priceControl === 'none';

      // Presets & Depth tabs
      presetBar.replaceChildren();
      for (const p of logic.ECON_PRESETS) {
        const b = el('button', p.label, 'ec-btn');
        b.type = 'button';
        b.addEventListener('click', () => {
          Object.assign(state, p.params);
          render();
        });
        presetBar.appendChild(b);
      }

      depthBar.replaceChildren();
      for (const [lvl, lbl] of [['L1_BASIC', 'L1 พื้นฐาน'], ['L2_HS', 'L2 ม.ปลาย'], ['L3_OLYMPIAD', 'L3 โอลิมปิก'], ['L4_UNI', 'L4 มหาวิทยาลัย']]) {
        const b = el('button', lbl, 'ec-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(state.depth === lvl));
        b.addEventListener('click', () => { state.depth = lvl; render(); });
        depthBar.appendChild(b);
      }
      depthNote.textContent = logic.ECON_DEPTH_NOTES[state.depth] || '';

      // SVG Draw
      svg.replaceChildren();
      for (let q = 0; q <= qMax; q += 15) {
        svg.appendChild(svgEl('line', { x1: toX(q), y1: padT, x2: toX(q), y2: H - padB, stroke: pal.grid }));
        const t = svgEl('text', { x: toX(q), y: H - padB + 16, 'text-anchor': 'middle', fill: pal.axis, 'font-size': 10 });
        t.textContent = String(q);
        svg.appendChild(t);
      }
      for (let p = 0; p <= pMax; p += 20) {
        svg.appendChild(svgEl('line', { x1: padL, y1: toY(p), x2: W - padR, y2: toY(p), stroke: pal.grid }));
        const t = svgEl('text', { x: padL - 8, y: toY(p) + 4, 'text-anchor': 'end', fill: pal.axis, 'font-size': 10 });
        t.textContent = String(p);
        svg.appendChild(t);
      }
      svg.appendChild(svgEl('line', { x1: padL, y1: padT, x2: padL, y2: H - padB, stroke: pal.axis, 'stroke-width': 1.5 }));
      svg.appendChild(svgEl('line', { x1: padL, y1: H - padB, x2: W - padR, y2: H - padB, stroke: pal.axis, 'stroke-width': 1.5 }));
      const pAxisLbl = svgEl('text', { x: padL - 36, y: padT + 6, fill: pal.text, 'font-size': 11, 'font-weight': 600 });
      pAxisLbl.textContent = 'P';
      const qAxisLbl = svgEl('text', { x: W - padR - 4, y: H - 10, 'text-anchor': 'end', fill: pal.text, 'font-size': 11, 'font-weight': 600 });
      qAxisLbl.textContent = 'Q (ปริมาณ)';
      svg.append(pAxisLbl, qAxisLbl);

      // Shaded Welfare Regions
      if (m.tradedQ > 0) {
        svg.appendChild(poly([[0, m.effAD], [0, m.buyerP], [m.tradedQ, m.buyerP]], pal.cs, 0.22));
        svg.appendChild(poly([[0, Math.max(0, m.effAS)], [0, m.sellerP], [m.tradedQ, m.sellerP]], pal.ps, 0.22));
        if (m.controlBinding) {
          const topP = m.pdAt(m.tradedQ);
          const botP = m.psAt(m.tradedQ);
          svg.appendChild(poly([[0, m.buyerP], [m.tradedQ, m.buyerP], [m.tradedQ, topP]], pal.cs, 0.14));
          svg.appendChild(poly([[0, m.sellerP], [m.tradedQ, m.sellerP], [m.tradedQ, botP]], pal.ps, 0.14));
          svg.appendChild(poly([[m.tradedQ, topP], [m.tradedQ, botP], [m.eqQ, m.eqP]], pal.dwl, 0.35));
        } else if (Math.abs(m.tax) > 1e-9) {
          svg.appendChild(poly([[0, m.buyerP], [m.tradedQ, m.buyerP], [m.tradedQ, m.sellerP], [0, m.sellerP]], pal.tax, 0.28));
          svg.appendChild(poly([[m.tradedQ, m.buyerP], [m.tradedQ, m.sellerP], [m.eqQ, m.eqP]], pal.dwl, 0.38));
        }
      }

      // Demand Line (draggable)
      const qD0 = Math.max(0, Math.min(qMax, (m.effAD - pMax) / m.bD));
      const qD1 = Math.max(0, Math.min(qMax, m.effAD / m.bD));
      const dLine = svgEl('line', {
        x1: toX(qD0), y1: toY(m.pdAt(qD0)), x2: toX(qD1), y2: toY(m.pdAt(qD1)),
        stroke: pal.demand, 'stroke-width': 2.6, class: 'ec-curve-drag'
      });
      const dHit = svgEl('line', {
        x1: toX(qD0), y1: toY(m.pdAt(qD0)), x2: toX(qD1), y2: toY(m.pdAt(qD1)),
        stroke: 'transparent', 'stroke-width': 18, class: 'ec-curve-drag'
      });
      dLine.addEventListener('pointerdown', ev => startCurveDrag('D', ev));
      dHit.addEventListener('pointerdown', ev => startCurveDrag('D', ev));
      svg.append(dLine, dHit);

      // Supply Line (draggable)
      const qS0 = Math.max(0, Math.min(qMax, (0 - m.effAS) / m.bS));
      const qS1 = Math.max(0, Math.min(qMax, (pMax - m.effAS) / m.bS));
      const sLine = svgEl('line', {
        x1: toX(qS0), y1: toY(m.psAt(qS0)), x2: toX(qS1), y2: toY(m.psAt(qS1)),
        stroke: pal.supply, 'stroke-width': 2.6, class: 'ec-curve-drag'
      });
      const sHit = svgEl('line', {
        x1: toX(qS0), y1: toY(m.psAt(qS0)), x2: toX(qS1), y2: toY(m.psAt(qS1)),
        stroke: 'transparent', 'stroke-width': 18, class: 'ec-curve-drag'
      });
      sLine.addEventListener('pointerdown', ev => startCurveDrag('S', ev));
      sHit.addEventListener('pointerdown', ev => startCurveDrag('S', ev));
      svg.append(sLine, sHit);

      // Price Control line & bracket
      if (state.priceControl !== 'none') {
        svg.appendChild(svgEl('line', {
          x1: padL, y1: toY(state.controlPrice), x2: W - padR, y2: toY(state.controlPrice),
          stroke: pal.dwl, 'stroke-width': 1.8, 'stroke-dasharray': '6 4'
        }));
      }

      // Equilibrium point
      svg.appendChild(svgEl('line', { x1: toX(m.eqQ), y1: toY(m.eqP), x2: toX(m.eqQ), y2: H - padB, stroke: pal.axis, 'stroke-dasharray': '4 4' }));
      svg.appendChild(svgEl('line', { x1: padL, y1: toY(m.eqP), x2: toX(m.eqQ), y2: toY(m.eqP), stroke: pal.axis, 'stroke-dasharray': '4 4' }));
      svg.appendChild(svgEl('circle', { cx: toX(m.eqQ), cy: toY(m.eqP), r: 5.5, fill: pal.text, stroke: pal.supply, 'stroke-width': 2 }));
      const eqLbl = svgEl('text', { x: toX(m.eqQ) + 9, y: toY(m.eqP) - 8, fill: pal.text, 'font-size': 11, 'font-weight': 600 });
      eqLbl.textContent = `E(${m.eqQ.toFixed(1)}, ${m.eqP.toFixed(1)})`;
      svg.appendChild(eqLbl);

      // Readout (ZERO innerHTML)
      readout.replaceChildren();
      const rows = [
        ['ดุลยภาพ (Q*, P*)', `${m.eqQ.toFixed(1)}, ${m.eqP.toFixed(1)}`],
        ['ปริมาณซื้อขายจริง', m.tradedQ.toFixed(1)],
        ['Consumer Surplus', m.cs.toFixed(1)],
        ['Producer Surplus', m.ps.toFixed(1)],
        ['รายได้รัฐ / อุดหนุน', m.govRevenue.toFixed(1)],
        ['Deadweight Loss', m.dwl.toFixed(1)],
        ['Ed / Es ที่จุด E', `${m.elasticityD.toFixed(2)} / ${m.elasticityS.toFixed(2)}`],
        [m.shortage > 0 ? 'Shortage' : (m.surplus > 0 ? 'Surplus' : 'Total Welfare'),
          m.shortage > 0 ? m.shortage.toFixed(1) : (m.surplus > 0 ? m.surplus.toFixed(1) : m.totalWelfare.toFixed(1))]
      ];
      for (const [k, v] of rows) {
        const box = el('div');
        box.append(el('dt', k), el('dd', v));
        readout.appendChild(box);
      }

      if (isReducedMotion()) {
        root.dataset.reducedMotion = '1';
      }
    }

    const mo = typeof MutationObserver === 'function' ? new MutationObserver(render) : null;
    try { mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch {}

    function dispose() {
      mo?.disconnect();
    }
    window.addEventListener('3pstem:dispose', dispose, { once: true });

    render();
    return { dispose };
  }

  host.StemEconApp = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
