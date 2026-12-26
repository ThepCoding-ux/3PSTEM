(function (host) {
  'use strict';
  // Zero-XSS Pathway Engine App: strictly textContent + createElement / createElementNS (NO innerHTML)

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function isReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function mount(container, initialSpec) {
    const logic = host.StemPathwayEngineLogic;
    if (!container || !logic) return null;

    let ctrl = null;
    let playTimer = null;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let disposed = false;

    const root = el('section', '', 'pw-shell');
    const style = document.createElement('style');
    style.textContent = `
      .pw-shell { display: flex; flex-direction: column; gap: 10px; color: var(--text); font: 400 13px/1.45 system-ui, -apple-system, "IBM Plex Sans Thai", sans-serif; }
      .pw-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
      .pw-head h2 { margin: 0; font-size: 16px; }
      .pw-sub { margin: 2px 0 0; font-size: 12px; color: var(--secondary); }
      .pw-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 6px 10px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); }
      .pw-btn { cursor: pointer; font-size: 12px; padding: 4px 8px; }
      .pw-btn[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
      .pw-btn.is-warn[aria-pressed="true"] { border-color: var(--negative); color: var(--negative); }
      .pw-counters { display: flex; flex-wrap: wrap; gap: 8px; }
      .pw-counter { padding: 4px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--bg); font-size: 12px; }
      .pw-counter strong { color: var(--accent); font-family: ui-monospace, monospace; margin-left: 6px; }
      .pw-grid { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(240px, 1fr); gap: 10px; }
      .pw-canvas-wrap { border: 1px solid var(--border); border-radius: 10px; background: var(--bg); overflow: hidden; display: flex; flex-direction: column; }
      .pw-canvas-tools { display: flex; gap: 4px; padding: 6px; border-bottom: 1px solid var(--border); background: var(--surface); justify-content: flex-end; }
      .pw-svg { width: 100%; height: 370px; display: block; touch-action: none; }
      .pw-inspector { border: 1px solid var(--border); border-radius: 10px; background: var(--surface); padding: 12px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
      .pw-card { padding: 8px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); }
      .pw-card h3 { margin: 0 0 4px; font-size: 14px; }
      .pw-card p { margin: 0; font-size: 12px; color: var(--secondary); }
      .pw-card.is-disrupt { border-color: var(--negative); }
      .pw-badge { font-size: 10px; padding: 2px 7px; border-radius: 999px; border: 1px solid var(--border); color: var(--accent); display: inline-block; margin-bottom: 4px; }
      .pw-edge-active { stroke-dasharray: 8 6; animation: pw-flow 1.2s linear infinite; }
      @keyframes pw-flow { from { stroke-dashoffset: 28; } to { stroke-dashoffset: 0; } }
      @media (max-width: 680px) { .pw-grid { grid-template-columns: 1fr; } .pw-svg { height: 290px; } }
      @media (prefers-reduced-motion: reduce) { .pw-edge-active { animation: none; stroke-dasharray: none; } }
    `;
    root.appendChild(style);

    const head = el('div', '', 'pw-head');
    const titleWrap = el('div');
    const titleEl = el('h2', 'กำลังรอข้อมูล Pathway...');
    const subEl = el('p', '', 'pw-sub');
    titleWrap.append(titleEl, subEl);
    const depthWrap = el('div', '', 'pw-bar');
    head.append(titleWrap, depthWrap);

    const stepBar = el('div', '', 'pw-bar');
    const countersWrap = el('div', '', 'pw-counters');
    const disruptBar = el('div', '', 'pw-bar');

    const grid = el('div', '', 'pw-grid');
    const canvasWrap = el('div', '', 'pw-canvas-wrap');
    const canvasTools = el('div', '', 'pw-canvas-tools');
    const svg = svgEl('svg', { class: 'pw-svg', role: 'img', 'aria-label': 'Interactive Pathway Diagram' });
    canvasWrap.append(canvasTools, svg);

    const inspector = el('aside', '', 'pw-inspector');
    grid.append(canvasWrap, inspector);

    root.append(head, stepBar, countersWrap, disruptBar, grid);
    container.replaceChildren(root);

    const zoomOut = el('button', '-', 'pw-btn'); zoomOut.type = 'button';
    const zoomIn = el('button', '+', 'pw-btn'); zoomIn.type = 'button';
    const fitBtn = el('button', 'Fit', 'pw-btn'); fitBtn.type = 'button';
    canvasTools.append(zoomOut, zoomIn, fitBtn);

    let vbBase = { x: 0, y: 0, w: 800, h: 380 };
    function applyViewBox() {
      const cw = vbBase.w / zoom;
      const ch = vbBase.h / zoom;
      const vx = vbBase.x + (vbBase.w - cw) / 2 + panX;
      const vy = vbBase.y + (vbBase.h - ch) / 2 + panY;
      svg.setAttribute('viewBox', `${vx} ${vy} ${cw} ${ch}`);
    }

    zoomIn.addEventListener('click', () => { zoom = Math.min(2.6, zoom * 1.2); applyViewBox(); });
    zoomOut.addEventListener('click', () => { zoom = Math.max(0.5, zoom / 1.2); applyViewBox(); });
    fitBtn.addEventListener('click', () => { zoom = 1; panX = 0; panY = 0; applyViewBox(); });

    let dragging = false;
    let lastPt = null;
    svg.addEventListener('pointerdown', ev => {
      if (ev.target.closest?.('g')) return;
      dragging = true;
      lastPt = [ev.clientX, ev.clientY];
    });
    svg.addEventListener('pointermove', ev => {
      if (!dragging || !lastPt) return;
      panX -= (ev.clientX - lastPt[0]) / zoom;
      panY -= (ev.clientY - lastPt[1]) / zoom;
      lastPt = [ev.clientX, ev.clientY];
      applyViewBox();
    });
    svg.addEventListener('pointerup', () => { dragging = false; });

    function stopAutoPlay() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
    }

    function render(st) {
      if (disposed || !st) return;
      const spec = st.spec;
      titleEl.textContent = spec.title;
      subEl.textContent = [spec.subject_label, spec.subtitle].filter(Boolean).join(' · ');

      // Depth L1-L4
      depthWrap.replaceChildren();
      for (const lvl of logic.DEPTH_LEVELS) {
        const b = el('button', logic.DEPTH_LABELS[lvl], 'pw-btn');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(st.depthLevel === lvl));
        b.addEventListener('click', () => ctrl.setDepth(lvl));
        depthWrap.appendChild(b);
      }

      // Step Animator Bar
      stepBar.replaceChildren();
      const prevBtn = el('button', 'ก่อนหน้า', 'pw-btn'); prevBtn.type = 'button';
      const playBtn = el('button', playTimer ? 'หยุด' : 'เล่น', 'pw-btn'); playBtn.type = 'button';
      const nextBtn = el('button', 'ถัดไป', 'pw-btn'); nextBtn.type = 'button';
      const resetBtn = el('button', 'รีเซ็ต', 'pw-btn'); resetBtn.type = 'button';
      prevBtn.addEventListener('click', () => { stopAutoPlay(); ctrl.prev(); });
      nextBtn.addEventListener('click', () => { stopAutoPlay(); ctrl.next(); });
      resetBtn.addEventListener('click', () => { stopAutoPlay(); ctrl.reset(); });
      playBtn.addEventListener('click', () => {
        if (playTimer) {
          stopAutoPlay();
          render(ctrl.getState());
          return;
        }
        const delay = isReducedMotion() ? 2800 : 1800;
        playTimer = setInterval(() => {
          if (document.hidden || disposed) return;
          ctrl.next();
        }, delay);
        render(ctrl.getState());
      });
      const stepLabel = st.totalSteps > 0
        ? `ขั้นตอน ${st.stepIndex + 1}/${st.totalSteps}: ${st.currentStep?.title || ''}`
        : 'ไม่มีขั้นตอนแอนิเมชัน';
      stepBar.append(prevBtn, playBtn, nextBtn, resetBtn, el('span', stepLabel, 'pw-sub'));

      // Counters
      countersWrap.replaceChildren();
      for (const c of spec.counters) {
        const box = el('div', c.label + ':', 'pw-counter');
        box.appendChild(el('strong', `${st.counters[c.id] ?? 0} ${c.unit || ''}`.trim()));
        countersWrap.appendChild(box);
      }

      // What-If Disruption Bar
      disruptBar.replaceChildren();
      if (spec.disruptions.length) {
        disruptBar.hidden = false;
        const normalBtn = el('button', 'สถานะปกติ', 'pw-btn');
        normalBtn.type = 'button';
        normalBtn.setAttribute('aria-pressed', String(!st.activeDisruptionId));
        normalBtn.addEventListener('click', () => ctrl.setDisruption(null));
        disruptBar.appendChild(normalBtn);
        for (const d of spec.disruptions) {
          const b = el('button', d.label, 'pw-btn is-warn');
          b.type = 'button';
          b.setAttribute('aria-pressed', String(st.activeDisruptionId === d.id));
          b.addEventListener('click', () => {
            stopAutoPlay();
            ctrl.setDisruption(st.activeDisruptionId === d.id ? null : d.id);
          });
          disruptBar.appendChild(b);
        }
      } else {
        disruptBar.hidden = true;
      }

      // Compute SVG bounds
      const xs = spec.nodes.map(n => n.x);
      const ys = spec.nodes.map(n => n.y);
      const minX = Math.min(...xs) - 105;
      const maxX = Math.max(...xs) + 105;
      const minY = Math.min(...ys) - 65;
      const maxY = Math.max(...ys) + 65;
      vbBase = { x: minX, y: minY, w: Math.max(360, maxX - minX), h: Math.max(240, maxY - minY) };
      applyViewBox();

      const isCream = document.documentElement.dataset.theme === 'cream';
      const pal = isCream
        ? { text: '#1f1b16', muted: '#5e554a', bg: '#fdfbf7', accent: '#0f766e', cyan: '#0284c7', warn: '#d97706', neg: '#dc2626', edge: '#6b6358' }
        : { text: '#eef0f5', muted: '#a3a9b8', bg: '#11141c', accent: '#2dd4bf', cyan: '#38bdf8', warn: '#e5a84b', neg: '#e5484d', edge: '#64748b' };

      svg.replaceChildren();
      const defs = svgEl('defs');
      for (const [id, color, d] of [
        ['pwe-arr', pal.edge, 'M0,0 L8,4 L0,8 Z'],
        ['pwe-act', pal.accent, 'M0,0 L8,4 L0,8 Z'],
        ['pwe-inh', pal.neg, 'M6,0 L8,0 L8,8 L6,8 Z']
      ]) {
        const m = svgEl('marker', { id, markerWidth: 8, markerHeight: 8, refX: 7, refY: 4, orient: 'auto' });
        m.appendChild(svgEl('path', { d, fill: color }));
        defs.appendChild(m);
      }
      svg.appendChild(defs);

      const nodeMap = new Map(spec.nodes.map(n => [n.id, n]));
      for (const e of spec.edges) {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) continue;
        const eStat = st.edgeStatus[e.id] || 'normal';
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const cx1 = from.x + dx * 0.35;
        const cy1 = from.y + (Math.abs(dy) < 30 ? -32 : 0);
        const cx2 = to.x - dx * 0.35;
        const cy2 = to.y + (Math.abs(dy) < 30 ? 32 : 0);
        const stroke = eStat === 'blocked' ? pal.neg : eStat === 'active' ? pal.accent : (e.kind === 'inhibit' ? pal.neg : pal.edge);
        const marker = (eStat === 'blocked' || e.kind === 'inhibit') ? 'url(#pwe-inh)' : (eStat === 'active' ? 'url(#pwe-act)' : 'url(#pwe-arr)');
        const pathAttrs = {
          d: `M${from.x},${from.y} C${cx1},${cy1} ${cx2},${cy2} ${to.x},${to.y}`,
          fill: 'none',
          stroke,
          'stroke-width': eStat === 'active' ? 2.8 : 1.8,
          'marker-end': marker,
          opacity: eStat === 'blocked' ? 0.5 : 0.92
        };
        if (eStat === 'active' && !isReducedMotion()) pathAttrs.class = 'pw-edge-active';
        if (eStat === 'blocked') pathAttrs['stroke-dasharray'] = '4 4';
        svg.appendChild(svgEl('path', pathAttrs));

        if (e.label) {
          const lx = (from.x + to.x) / 2;
          const ly = (from.y + to.y) / 2 - 12;
          const lbl = svgEl('text', { x: lx, y: ly, 'text-anchor': 'middle', fill: pal.muted, 'font-size': 10 });
          lbl.textContent = e.label;
          svg.appendChild(lbl);
        }
      }

      for (const n of spec.nodes) {
        const nStat = st.nodeStatus[n.id] || 'normal';
        const isSel = n.id === st.selectedNodeId;
        const stroke = nStat === 'blocked' ? pal.neg : nStat === 'affected' ? pal.warn : (nStat === 'active' || isSel) ? pal.accent : pal.edge;
        const g = svgEl('g', { transform: `translate(${n.x},${n.y})`, style: 'cursor:pointer' });
        g.appendChild(svgEl('rect', {
          x: -74, y: -26, width: 148, height: 52, rx: 10,
          fill: pal.bg,
          stroke,
          'stroke-width': (isSel || nStat !== 'normal') ? 2.4 : 1.3
        }));
        if (n.group) {
          const grp = svgEl('text', { x: 0, y: -10, 'text-anchor': 'middle', fill: stroke, 'font-size': 9 });
          grp.textContent = n.group;
          g.appendChild(grp);
        }
        const lbl = svgEl('text', { x: 0, y: 7, 'text-anchor': 'middle', fill: pal.text, 'font-size': 11, 'font-weight': 600 });
        lbl.textContent = n.label.length > 22 ? n.label.slice(0, 20) + '...' : n.label;
        g.appendChild(lbl);
        g.addEventListener('click', () => ctrl.selectNode(n.id));
        svg.appendChild(g);
      }

      // Inspector (STRICTLY textContent)
      inspector.replaceChildren();
      if (st.disruption) {
        const dCard = el('div', '', 'pw-card is-disrupt');
        dCard.append(el('span', 'What-If Disruption Active', 'pw-badge'), el('h3', st.disruption.label), el('p', st.disruptionText));
        inspector.appendChild(dCard);
      }
      if (st.currentStep) {
        const sCard = el('div', '', 'pw-card');
        sCard.append(el('span', `Step ${st.stepIndex + 1}/${st.totalSteps} · ${logic.DEPTH_LABELS[st.depthLevel]}`, 'pw-badge'), el('h3', st.currentStep.title), el('p', st.stepText));
        inspector.appendChild(sCard);
      }
      if (st.selectedNode) {
        const nCard = el('div', '', 'pw-card');
        nCard.append(
          el('span', st.selectedNode.group || 'Node', 'pw-badge'),
          el('h3', st.selectedNode.label),
          el('p', ctrl.getNodeText(st.selectedNode.id))
        );
        inspector.appendChild(nCard);
      }
    }

    function loadSpec(nextSpec) {
      stopAutoPlay();
      const check = logic.validatePathwaySpec(nextSpec);
      if (!check.ok) {
        titleEl.textContent = 'รูปแบบ Pathway JSON ไม่ถูกต้อง';
        subEl.textContent = check.errors.join(' · ');
        return;
      }
      ctrl = logic.createPathwayController(check.spec);
      ctrl.onChange(render);
      render(ctrl.getState());
    }

    let lastAssetRef = null;
    const onAsset = ev => {
      const detail = ev.detail;
      if (!detail || !detail.text || detail === lastAssetRef) return;
      lastAssetRef = detail;
      try {
        loadSpec(JSON.parse(detail.text));
      } catch {
        titleEl.textContent = 'ไม่สามารถอ่าน JSON ของ Pathway ได้';
      }
    };
    window.addEventListener('3pstem:asset', onAsset);

    const mo = typeof MutationObserver === 'function'
      ? new MutationObserver(() => { if (ctrl) render(ctrl.getState()); })
      : null;
    try { mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch {}

    function dispose() {
      disposed = true;
      stopAutoPlay();
      window.removeEventListener('3pstem:asset', onAsset);
      mo?.disconnect();
    }
    window.addEventListener('3pstem:dispose', dispose, { once: true });

    const stashedAsset = window.__stemPendingAsset || window.__stemLastAsset;
    if (initialSpec) {
      loadSpec(initialSpec);
    } else if (stashedAsset?.text) {
      onAsset({ detail: stashedAsset });
    }
    return { loadSpec, dispose };
  }

  host.StemPathwayApp = { mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
