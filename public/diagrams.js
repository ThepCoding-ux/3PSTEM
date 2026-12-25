(function (host) {
  const ns = 'http://www.w3.org/2000/svg';
  const sources = { phet: 'phet.colorado.edu', geogebra: 'www.geogebra.org', desmos: 'www.desmos.com' };
  const loaders = new Map();
  const icon = (name, size = 14) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');

  const RENDERER_LABELS = {
    threejs: 'Lab สามมิติ',
    '3d': 'Lab สามมิติ',
    surface_3d: '3D Surface',
    graph_2d: '2D Graph',
    optics_wave: 'Physics Sim',
    chem_lab: 'Chemistry Lab',
    pathway_canvas: 'Pathway Map',
    circuit_sim: 'Circuit Board',
    interactive_html: 'AI Sandbox Widget',
    jsxgraph: 'Geometry JSX',
    jsxgraph_v2: 'Geometry Lab',
    cytoscape_pathway: 'Pathway Lab',
    mol3d_asset: 'Molecule Lab',
    anatomy_glb: 'Anatomy Lab',
    function_plot: 'Plot',
    mermaid: 'Flowchart',
    svg: 'Vector SVG',
    phet: 'PhET Simulation',
    geogebra: 'GeoGebra',
    desmos: 'Desmos'
  };

  const VISIBILITY_META = {
    always: { label: 'แสดงระหว่างทำ', icon: 'eye', cls: 'is-always' },
    solution_only: { label: 'ปลดล็อกเฉลยแล้ว', icon: 'unlock', cls: 'is-solution' },
    hint: { label: 'คำใบ้ (คลิกเปิด)', icon: 'eyeOff', cls: 'is-hint' }
  };

  function load(src) {
    if (!loaders.has(src)) {
      loaders.set(src, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      }));
    }
    return loaders.get(src);
  }

  function svg(tag, attrs = {}) {
    const result = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) result.setAttribute(key, String(value));
    return result;
  }

  function paintVector(container, spec, plot = false) {
    const points = plot ? spec.points : spec.points.map(p => p.xy);
    if (!points?.length) return;
    const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
    const minY = Math.min(...points.map(p => p[1])), maxY = Math.max(...points.map(p => p[1]));
    const coord = ([x, y]) => [32 + 496 * (x - minX) / (maxX - minX || 1), 218 - 188 * (y - minY) / (maxY - minY || 1)];
    const resolvePt = ref => Number.isInteger(ref) ? points[ref] : ref;
    const chart = svg('svg', { viewBox: '0 0 560 255', role: 'img', 'aria-label': spec.title });
    if (plot) {
      chart.append(svg('polyline', { points: points.map(p => coord(p).join(',')).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }));
    } else {
      for (const poly of (spec.polygons || [])) {
        const verts = Array.isArray(poly) ? poly : poly?.vertices;
        if (!Array.isArray(verts) || verts.length < 3) continue;
        const ptsStr = verts.map(i => points[i]).filter(Boolean).map(p => coord(p).join(',')).join(' ');
        if (ptsStr) chart.append(svg('polygon', { points: ptsStr, fill: poly.fill || '#14b8a6', 'fill-opacity': poly.opacity ?? 0.16, stroke: poly.stroke || 'currentColor', 'stroke-width': 1.5 }));
      }
      for (const c of (spec.circles || [])) {
        const ctr = resolvePt(c.center);
        if (!ctr) continue;
        const [cx, cy] = coord(ctr);
        let rWorld = c.radius;
        if (!rWorld && c.through !== undefined) {
          const thr = resolvePt(c.through);
          if (thr) rWorld = Math.hypot(thr[0] - ctr[0], thr[1] - ctr[1]);
        }
        if (rWorld) {
          const rx = Math.abs(496 * rWorld / (maxX - minX || 1));
          const ry = Math.abs(188 * rWorld / (maxY - minY || 1));
          chart.append(svg('ellipse', { cx, cy, rx, ry, fill: 'none', stroke: c.color || '#0f766e', 'stroke-width': 1.8, ...(c.dashed ? { 'stroke-dasharray': '5,4' } : {}) }));
        }
      }
      for (const edge of spec.edges) {
        const [x1, y1] = coord(points[edge[0]]), [x2, y2] = coord(points[edge[1]]);
        chart.append(svg('line', { x1, y1, x2, y2, stroke: 'currentColor', 'stroke-width': 2 }));
      }
      for (const edge of (spec.dashed_edges || [])) {
        const i = Array.isArray(edge) ? edge[0] : edge?.from;
        const j = Array.isArray(edge) ? edge[1] : edge?.to;
        if (!points[i] || !points[j]) continue;
        const [x1, y1] = coord(points[i]), [x2, y2] = coord(points[j]);
        chart.append(svg('line', { x1, y1, x2, y2, stroke: edge?.color || 'currentColor', 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }));
      }
      spec.points.forEach((point, i) => {
        const [x, y] = coord(points[i]);
        chart.append(svg('circle', { cx: x, cy: y, r: 4, fill: 'currentColor' }));
        const label = svg('text', { x: x + 7, y: y - 7, fill: 'currentColor', 'font-size': 13 });
        label.textContent = point.label;
        chart.append(label);
      });
    }
    container.replaceChildren(chart);
  }

  function verifiedEmbed(kind, value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.host === sources[kind] && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }

  function restrictSvg(markup) {
    const allowed = new Set(['svg', 'g', 'path', 'line', 'polyline', 'text', 'circle', 'rect', 'polygon', 'defs', 'marker', 'tspan', 'title', 'desc']);
    const attributes = new Set(['viewBox', 'id', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'd', 'width', 'height', 'points', 'transform', 'stroke', 'stroke-width', 'fill', 'refX', 'refY', 'markerWidth', 'markerHeight', 'orient', 'marker-end', 'marker-start', 'text-anchor', 'font-size', 'dominant-baseline']);
    const source = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
    function copy(element) {
      if (!allowed.has(element.localName)) return null;
      const dest = svg(element.localName);
      for (const attribute of element.attributes) {
        if (!attributes.has(attribute.name) || /(?:javascript:|https?:|[<>"'])/i.test(attribute.value)) continue;
        if (/url\(/i.test(attribute.value) && !/^url\(#[a-z0-9_-]+\)$/i.test(attribute.value)) continue;
        dest.setAttribute(attribute.name, attribute.value);
      }
      for (const child of element.childNodes) {
        if (child.nodeType === 3) dest.append(document.createTextNode(child.textContent));
        else if (child.nodeType === 1) {
          const next = copy(child);
          if (next) dest.append(next);
        }
      }
      return dest;
    }
    return copy(source);
  }

  async function renderLegacyClick(target, renderer, spec, triggerBtn) {
    if (sources[renderer]) {
      const url = verifiedEmbed(renderer, spec.url);
      if (!url) throw new Error('URL');
      const frame = document.createElement('iframe');
      frame.className = 'embed-frame';
      frame.src = url;
      frame.title = spec.title || renderer;
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.referrerPolicy = 'no-referrer';
      target.replaceChildren(frame);
      return;
    }
    if (renderer === 'jsxgraph') {
      await load('/assets/jsxgraph.js');
      if (!host.JXG?.JSXGraph) throw new Error('JSXGraph');
      if (!document.querySelector('link[href="/assets/jsxgraph.css"]')) {
        const styling = document.createElement('link');
        styling.rel = 'stylesheet';
        styling.href = '/assets/jsxgraph.css';
        document.head.append(styling);
      }
      target.id = 'geometry-' + crypto.randomUUID();
      target.className = 'jxgbox';
      target.style.width = '100%';
      target.style.minHeight = '320px';
      target.style.height = '340px';
      target.style.background = '#ffffff';
      target.replaceChildren();
      const rawPts = Array.isArray(spec.points) && spec.points.length ? spec.points : [{ label: 'A', xy: [-2, -1] }, { label: 'B', xy: [2, -1] }, { label: 'C', xy: [0, 2] }];
      const xs = rawPts.map(p => Number(p.xy?.[0] || 0));
      const ys = rawPts.map(p => Number(p.xy?.[1] || 0));
      const resolveXY = ref => Number.isInteger(ref) ? rawPts[ref]?.xy : ref;
      for (const c of (spec.circles || [])) {
        const ctr = resolveXY(c.center);
        if (!Array.isArray(ctr)) continue;
        let r = Number(c.radius);
        if (!Number.isFinite(r) && c.through !== undefined) {
          const thr = resolveXY(c.through);
          if (Array.isArray(thr)) r = Math.hypot(thr[0] - ctr[0], thr[1] - ctr[1]);
        }
        if (Number.isFinite(r) && r > 0) {
          xs.push(ctr[0] - r, ctr[0] + r);
          ys.push(ctr[1] - r, ctr[1] + r);
        }
      }
      const margin = 1 + Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 2) * 0.2;
      const board = host.JXG.JSXGraph.initBoard(target.id, {
        boundingbox: [Math.min(...xs) - margin, Math.max(...ys) + margin, Math.max(...xs) + margin, Math.min(...ys) - margin],
        axis: Boolean(spec.axis),
        showCopyright: false,
        showNavigation: true,
        pan: { enabled: true, needShift: false },
        zoom: { enabled: true, wheel: true }
      });
      const points = rawPts.map(p => board.create('point', p.xy || [0, 0], {
        name: p.label || '',
        fixed: p.fixed === true,
        size: 4,
        color: '#0f766e',
        fillColor: '#14b8a6',
        strokeColor: '#0f172a'
      }));
      for (const poly of (spec.polygons || [])) {
        const verts = Array.isArray(poly) ? poly : poly?.vertices;
        const vertexPts = (verts || []).map(i => points[i]).filter(Boolean);
        if (vertexPts.length >= 3) {
          board.create('polygon', vertexPts, {
            fillColor: poly?.fill || '#14b8a6',
            fillOpacity: poly?.opacity ?? 0.16,
            borders: { strokeColor: poly?.stroke || '#0f766e', strokeWidth: 1.5 },
            ...(poly?.label ? { name: poly.label, withLabel: true } : {})
          });
        }
      }
      for (const c of (spec.circles || [])) {
        const ctrObj = Number.isInteger(c.center) ? points[c.center] : (Array.isArray(c.center) ? c.center : null);
        if (!ctrObj) continue;
        const second = c.through !== undefined
          ? (Number.isInteger(c.through) ? points[c.through] : c.through)
          : c.radius;
        if (second === undefined || second === null) continue;
        board.create('circle', [ctrObj, second], {
          strokeColor: c.color || '#0f766e',
          strokeWidth: 2,
          dash: c.dashed ? 2 : 0,
          name: c.label || '',
          withLabel: Boolean(c.label)
        });
      }
      (spec.edges || []).forEach(e => {
        if (points[e[0]] && points[e[1]]) {
          board.create('segment', [points[e[0]], points[e[1]]], { strokeColor: '#1e293b', strokeWidth: 2 });
        }
      });
      for (const e of (spec.dashed_edges || [])) {
        const i = Array.isArray(e) ? e[0] : e?.from;
        const j = Array.isArray(e) ? e[1] : e?.to;
        if (points[i] && points[j]) {
          board.create('segment', [points[i], points[j]], {
            strokeColor: e?.color || '#475569',
            strokeWidth: 1.8,
            dash: 2,
            ...(e?.label ? { name: e.label, withLabel: true } : {})
          });
        }
      }
      for (const a of (spec.angles || [])) {
        const ids = Array.isArray(a) ? a : a?.points;
        if (Array.isArray(ids) && ids.length === 3 && points[ids[0]] && points[ids[1]] && points[ids[2]]) {
          board.create('angle', [points[ids[0]], points[ids[1]], points[ids[2]]], {
            name: a?.label || '',
            radius: a?.radius || 0.7,
            type: a?.right ? 'square' : 'sector',
            fillColor: a?.color || '#14b8a6',
            strokeColor: a?.color || '#0f766e'
          });
        }
      }
      requestAnimationFrame(() => {
        try { board.resizeContainer(target.clientWidth || 520, target.clientHeight || 340); } catch {}
      });
      return;
    }
    if (renderer === 'function_plot') {
      await load('/assets/function-plot.js');
      if (typeof host.functionPlot !== 'function') throw new Error('plot');
      target.id = 'plot-' + crypto.randomUUID();
      target.replaceChildren();
      host.functionPlot({
        target: '#' + target.id,
        width: Math.min(620, target.clientWidth || 520),
        height: 300,
        data: [{ points: spec.points, fnType: 'points', graphType: 'polyline' }],
        grid: true
      });
      return;
    }
    if (renderer === 'mermaid') {
      const engine = (await import('/assets/mermaid/mermaid.esm.min.mjs')).default;
      engine.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false, flowchart: { htmlLabels: false } });
      const text = ['flowchart TD', ...spec.nodes.map((label, index) => 'n' + index + '["' + label + '"]'), ...spec.edges.map(([a, b]) => 'n' + a + ' --> n' + b)].join('\n');
      const result = await engine.render('flow' + crypto.randomUUID().replaceAll('-', ''), text);
      const sanitized = restrictSvg(result.svg);
      if (!sanitized) throw new Error('SVG');
      target.replaceChildren(sanitized);
      return;
    }
    if (triggerBtn) triggerBtn.disabled = false;
  }

  function mountRenderer(target, renderer, spec, options = {}) {
    if (host.StemSandbox?.v2Renderers?.includes(renderer)) return host.StemSandbox.mountV2(target,renderer,spec,options);
    if (['threejs', '3d'].includes(renderer) && host.StemSpatialLab) return host.StemSpatialLab.mount(target, spec);
    if (renderer === 'surface_3d' && host.StemLab3D) return host.StemLab3D.mount(target, spec);
    if (renderer === 'graph_2d' && host.StemLab2D) return host.StemLab2D.mountGraph2D(target, spec);
    if (renderer === 'optics_wave' && host.StemLab2D) return host.StemLab2D.mountOpticsWave(target, spec);
    if (renderer === 'chem_lab' && host.StemChemLab) return host.StemChemLab.mount(target, spec);
    if (renderer === 'pathway_canvas' && host.StemLab2D) return host.StemLab2D.mountPathway(target, spec);
    if (renderer === 'circuit_sim') {
      if (host.StemCircuitSim) return host.StemCircuitSim.mount(target, spec, options);
      if (host.StemLab2D) return host.StemLab2D.mountCircuitPreview(target, spec);
    }
    if (renderer === 'interactive_html' && host.StemSandbox) return host.StemSandbox.mount(target, spec, options);
    if (renderer === 'svg') { paintVector(target, spec); return null; }

    if (options.eager !== false && !sources[renderer]) {
      renderLegacyClick(target, renderer, spec).catch(() => {
        if (renderer === 'jsxgraph' || renderer === 'function_plot') paintVector(target, spec, renderer === 'function_plot');
      });
      return null;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'primary';
    button.innerHTML = `${icon('play', 14)}<span>${sources[renderer] ? 'เปิดซิมูเลชันภายนอก (' + RENDERER_LABELS[renderer] + ')' : 'เปิดแผนภาพ'}</span>`;
    target.replaceChildren(button);
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await renderLegacyClick(target, renderer, spec, button);
      } catch {
        if (renderer === 'jsxgraph' || renderer === 'function_plot') paintVector(target, spec, renderer === 'function_plot');
        else {
          button.disabled = false;
          button.innerHTML = `${icon('rotateCcw', 14)}<span>เปิดอีกครั้ง</span>`;
        }
      }
    });
    return null;
  }

  function openFullscreenLab(renderer, spec, context) {
    const dialog = document.createElement('dialog');
    dialog.className = 'hub-dialog is-fullscreen';
    const head = document.createElement('div');
    head.className = 'dialog-title';
    const h2 = document.createElement('h2');
    h2.textContent = spec.title || RENDERER_LABELS[renderer] || 'Interactive Lab';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-quiet';
    closeBtn.innerHTML = `${icon('x', 15)}<span>ปิด</span>`;
    closeBtn.addEventListener('click', () => dialog.close());
    if (context) {
      head.classList.add('lab-context-bar');
      const identity = document.createElement('div');
      identity.className='lab-context-identity';
      const back = document.createElement('button');
      back.type='button';back.textContent='← กลับหน้าบท';
      back.addEventListener('click',()=>{dialog.close();context.back();});
      h2.textContent=[context.subject,context.chapter,h2.textContent].join(' · ');
      identity.append(back,h2);
      const actions=document.createElement('div');
      actions.className='lab-context-actions';
      const practice=document.createElement('button');
      practice.type='button';practice.className='primary';practice.textContent='ฝึกโจทย์คู่กับ Lab นี้';
      const pdf=document.createElement('button');
      pdf.type='button';pdf.textContent='เปิดชีท / PDF คู่ขนาน';
      const status=document.createElement('p');
      status.className='lab-context-status';status.setAttribute('role','status');status.hidden=true;
      practice.addEventListener('click',async()=>{
        practice.disabled=true;status.hidden=false;status.textContent='กำลังหาโจทย์ของบทนี้…';
        try {
          const launch=await context.practice();
          if(dialog.open){dialog.close();await launch();}
        } catch(error) { if(dialog.open)status.textContent=error.message; }
        finally { practice.disabled=false; }
      });
      pdf.addEventListener('click',()=>{dialog.close();context.pdf();});
      actions.append(practice,pdf,closeBtn);
      head.append(identity,actions,status);
    } else head.append(h2, closeBtn);
    const body = document.createElement('div');
    body.className = 'fullscreen-lab-body';
    dialog.append(head, body);
    document.body.append(dialog);
    const inst = mountRenderer(body, renderer, spec, { inline: true, eager: true });
    dialog.addEventListener('close', () => {
      if (inst?.dispose) inst.dispose();
      else inst?.destroy?.();
      dialog.remove();
    }, { once: true });
    dialog.showModal();
    host.dispatchEvent(new Event('stem:focus-layout'));
  }

  function append(parent, item, options = {}) {
    const renderer = item.renderer;
    const spec = item.spec || {};
    const visibility = item.visibility || 'always';
    const visMeta = VISIBILITY_META[visibility] || VISIBILITY_META.always;

    const frame = document.createElement('section');
    frame.className = 'diagram-frame';
    let instance;
    let observer;
    let disposed = false;
    const mount = (target, nextOptions) => {
      if (disposed) return;
      instance = mountRenderer(target, renderer, spec, renderer === 'interactive_html' ? {...nextOptions, inline: true} : nextOptions);
    };
    frame.labStep = (id,action) => instance?.step?.(id,action);
    frame.labReset = () => instance?.reset?.();
    frame.dispose = () => {
      if (disposed) return;
      disposed = true;
      observer?.disconnect();
      if (instance?.dispose) instance.dispose();
      else instance?.destroy?.();
    };
    if (options.highlightSolution) frame.classList.add('is-solution-unlocked');

    const head = document.createElement('header');
    head.className = 'diagram-frame-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'diagram-frame-title';
    const modeTag = document.createElement('span');
    modeTag.className = 'pill-tag';
    modeTag.textContent = RENDERER_LABELS[renderer] || renderer;

    const visTag = document.createElement('span');
    visTag.className = 'pill-tag is-subtle ' + visMeta.cls;
    visTag.innerHTML = `${icon(visMeta.icon, 13)}<span>${visMeta.label}</span>`;

    const h3 = document.createElement('h3');
    h3.textContent = spec.title || 'Interactive Visual';
    titleWrap.append(modeTag, visTag);
    const labRef = host.StemLabManager?.reference(item.lab_code);
    const questionRef = host.StemLabManager?.questionRef(options.questionId || item.question_id);
    if (labRef) titleWrap.append(labRef);
    if (questionRef) titleWrap.append(questionRef);
    titleWrap.append(h3);

    const actions = document.createElement('div');
    actions.className = 'diagram-frame-actions';

    if (options.canManage && item.id && !item.starter) {
      const visSelect = document.createElement('select');
      visSelect.className = 'compact-select';
      visSelect.setAttribute('aria-label', 'สิทธิ์การแสดงโมเดล');
      visSelect.append(
        new Option('แสดงตลอด (Always)', 'always'),
        new Option('แสดงหลังตรวจ (Solution only)', 'solution_only'),
        new Option('คำใบ้กดดู (Hint)', 'hint')
      );
      visSelect.value = visibility;
      visSelect.addEventListener('change', async () => {
        visSelect.disabled = true;
        try {
          if (typeof options.onVisibilityChange === 'function') {
            await options.onVisibilityChange(item, visSelect.value);
          } else {
            await fetch('/bff/diagrams/' + encodeURIComponent(item.id), {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ visibility: visSelect.value })
            });
          }
        } finally {
          visSelect.disabled = false;
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-quiet is-danger';
      delBtn.setAttribute('aria-label', 'ลบโมเดลนี้');
      delBtn.innerHTML = icon('trash', 14);
      delBtn.addEventListener('click', async () => {
        if (!window.confirm('ลบแผนภาพ/โมเดลนี้ออกจากระบบหรือไม่?')) return;
        delBtn.disabled = true;
        try {
          if (typeof options.onDelete === 'function') {
            await options.onDelete(item);
          } else {
            await fetch('/bff/diagrams/' + encodeURIComponent(item.id), { method: 'DELETE' });
          }
          frame.dispose();
          frame.remove();
        } finally {
          delBtn.disabled = false;
        }
      });
      actions.append(visSelect, delBtn);
      if (options.onManageScope) {
        for (const [mode, label] of [['chapter', 'โปรโมตเป็น Lab ประจำบท'], ['template', 'ผูกเพิ่มกับข้อคล้ายกัน']]) {
          const manage = document.createElement('button');
          manage.type = 'button';
          manage.textContent = label;
          manage.addEventListener('click', () => options.onManageScope(item, mode));
          actions.append(manage);
        }
      }
    }

    if (['threejs', '3d', 'surface_3d', 'graph_2d', 'optics_wave', 'chem_lab', 'pathway_canvas', 'circuit_sim', 'jsxgraph', 'function_plot', 'interactive_html', 'phet', 'geogebra'].includes(renderer)) {
      const fsBtn = document.createElement('button');
      fsBtn.type = 'button';
      fsBtn.className = 'btn-quiet';
      fsBtn.innerHTML = `${icon('maximize', 14)}<span>เต็มจอ</span>`;
      fsBtn.addEventListener('click', () => {
        options.onOpen?.();
        openFullscreenLab(renderer, spec, options.fullscreenContext);
      });
      actions.append(fsBtn);
    }

    head.append(titleWrap, actions);

    const target = document.createElement('div');
    target.className = 'diagram-stage-body';
    if (options.onOpen) {
      const recordActivity = () => {
        target.removeEventListener('pointerdown', recordActivity);
        target.removeEventListener('focusin', recordActivity);
        options.onOpen();
      };
      target.addEventListener('pointerdown', recordActivity);
      target.addEventListener('focusin', recordActivity);
    }
    frame.append(head, target);
    parent.append(frame);

    if (visibility === 'hint' && !options.revealed) {
      const gate = document.createElement('div');
      gate.className = 'diagram-hint-gate';
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = 'แผนภาพนี้ตั้งค่าเป็นคำใบ้ ลองคิดก่อนแล้วกดเปิดเมื่อต้องการดู';
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.innerHTML = `${icon('eye', 14)}<span>เปิดคำใบ้ / แผนภาพ</span>`;
      revealBtn.addEventListener('click', () => {
        options.onOpen?.();
        mount(target, { ...options, eager: true });
      });
      gate.append(p, revealBtn);
      target.append(gate);
      return frame;
    }

    const HEAVY_RENDERERS = new Set([
      'threejs', '3d', 'surface_3d', 'graph_2d', 'optics_wave', 'chem_lab', 'pathway_canvas',
      'circuit_sim', 'interactive_html', 'jsxgraph', 'function_plot', 'mermaid'
    ]);
    if (options.viewport !== false && host.StemLoader?.observeViewport && HEAVY_RENDERERS.has(renderer)) {
      target.replaceChildren(host.StemLoader.skeletonLab(spec.title || RENDERER_LABELS[renderer] || renderer));
      observer = host.StemLoader.observeViewport(frame, {
        rootMargin: '240px 0px',
        once: false,
        onEnter: () => {
          mount(target, options);
        },
        onVisibilityChange: visible => {
          instance?.setPaused?.(!visible);
        }
      });
      return frame;
    }

    mount(target, options);
    return frame;
  }

  function disposeWithin(parent) {
    parent?.querySelectorAll('.diagram-frame').forEach(frame => frame.dispose?.());
  }

  host.StemDiagrams = { append, mountRenderer, openFullscreenLab, disposeWithin, verifiedEmbed, RENDERER_LABELS };
})(window);
