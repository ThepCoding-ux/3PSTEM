(function (host) {
  const COLORS = {
    math: '#38bdf8',
    physics: '#2dd4bf',
    chemistry: '#e5a84b',
    biology: '#4cc38a'
  };

  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? ''));
  const isOneClick = () => document.documentElement.dataset.theme === 'oneclick';
  const isCream = () => document.documentElement.dataset.theme === 'cream' || isOneClick();
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mount(container, {
    api, requestOptions, message, taxonomy, dashboard, activeTarget,
    onSelectChapter, onOpenTab, onOpenCopilot, onOpenCandidates,
    onTaxonomyUpdate, onStartPractice
  }) {
    let viewMode = 'planetary'; // 'planetary' | 'neural' | 'obsidian'
    let showSubtopics = false;
    let showContests = true;
    let searchQuery = '';
    let selectedNodeId = activeTarget?.subtopic_id || activeTarget?.chapter_id || activeTarget?.subject_id || null;
    let hoveredNode = null;
    let cam = { x: 0, y: 0, scale: 1, targetX: 0, targetY: 0, targetScale: 1 };
    let tickTime = 0;

    let graphData = buildGraphFromFallback(taxonomy, dashboard);
    let model = computeLayout(graphData);

    function buildGraphFromFallback(tax, dash) {
      const dashSub = new Map((dash?.subjects || []).map(s => [s.id, s]));
      const dashCh = new Map();
      for (const s of (dash?.subjects || [])) {
        for (const c of (s.chapters || [])) dashCh.set(c.id, c);
      }
      const subjects = (tax?.subjects || []).map(s => {
        const ds = dashSub.get(s.id) || {};
        return {
          id: s.id,
          name_th: s.name_th,
          name_en: s.name_en,
          color: s.color || COLORS[s.id] || '#2dd4bf',
          questions: ds.questions || 0,
          solved: 0,
          freehand: 0,
          diagrams: 0,
          errors: ds.errors || 0,
          notes: ds.notes ?? null,
          uncategorized: ds.uncategorized || 0,
          chapters: (s.chapters || []).map(c => {
            const dc = dashCh.get(c.id) || {};
            return {
              id: c.id,
              subject_id: s.id,
              name_th: c.name_th,
              name_en: c.name_en,
              questions: dc.questions || 0,
              solved: 0,
              freehand: 0,
              diagrams: 0,
              errors: dc.errors || 0,
              notes: dc.notes ?? null,
              subtopics: (c.subtopics || []).map(t => ({
                id: t.id,
                chapter_id: c.id,
                subject_id: s.id,
                name_th: t.name_th,
                questions: 0
              }))
            };
          })
        };
      });
      return { subjects, contests: [], synapses: [] };
    }

    function computeLayout(data) {
      const subjects = data.subjects || [];
      const contests = data.contests || [];
      const nodes = [];
      const edges = [];
      const nodeMap = new Map();

      const addNode = n => {
        nodeMap.set(n.id, n);
        nodes.push(n);
        return n;
      };

      const flatChapters = [];
      const flatTopics = [];

      // Planetary positions (preserving dist = 230 spacing invariant)
      subjects.forEach((subj, sIdx) => {
        const angle = (sIdx / Math.max(1, subjects.length)) * Math.PI * 2 - Math.PI / 4;
        const dist = 230;
        const sx = Math.cos(angle) * dist;
        const sy = Math.sin(angle) * dist;
        const sColor = subj.color || COLORS[subj.id] || '#2dd4bf';
        const sNode = addNode({
          kind: 'subject',
          id: subj.id,
          label: subj.name_th,
          color: sColor,
          questions: Number(subj.questions || 0),
          solved: Number(subj.solved || 0),
          freehand: Number(subj.freehand || 0),
          diagrams: Number(subj.diagrams || 0),
          errors: Number(subj.errors || 0),
          notes: subj.notes ?? null,
          uncategorized: Number(subj.uncategorized || 0),
          chapterCount: (subj.chapters || []).length,
          px: sx, py: sy, nx: 0, ny: 0, ox: sx, oy: sy,
          r: 23,
          chapters: subj.chapters || []
        });
        edges.push({ from: 'core', to: subj.id, color: sColor, kind: 'orbital' });

        const chList = subj.chapters || [];
        chList.forEach((ch, cIdx) => {
          const spread = Math.max(0.28, Math.min(0.42, 1.8 / Math.max(1, chList.length)));
          const cAngle = angle + ((cIdx - (chList.length - 1) / 2) * spread);
          const cDist = 112 + (cIdx % 2) * 44;
          const cx = sx + Math.cos(cAngle) * cDist;
          const cy = sy + Math.sin(cAngle) * cDist;
          const cNode = addNode({
            kind: 'chapter',
            id: ch.id,
            subjectId: subj.id,
            sublabel: subj.name_th,
            label: ch.name_th,
            color: sColor,
            questions: Number(ch.questions || 0),
            solved: Number(ch.solved || 0),
            freehand: Number(ch.freehand || 0),
            diagrams: Number(ch.diagrams || 0),
            lab_queued: Number(ch.lab_queued || 0),
            errors: Number(ch.errors || 0),
            notes: ch.notes ?? null,
            px: cx, py: cy, nx: 0, ny: 0, ox: cx * 1.05, oy: cy * 1.05,
            vx: 0, vy: 0,
            r: 12 + Math.min(8, Math.floor(Math.log10(Math.max(1, Number(ch.questions || 0) + 1)) * 2.5)),
            subtopics: ch.subtopics || []
          });
          flatChapters.push(cNode);
          edges.push({ from: subj.id, to: ch.id, color: sColor, kind: 'branch' });

          if (showSubtopics) {
            const subs = ch.subtopics || [];
            subs.forEach((tp, tIdx) => {
              const tAngle = cAngle + ((tIdx - (subs.length - 1) / 2) * 0.42);
              const tDist = 52 + (tIdx % 2) * 18;
              const tx = cx + Math.cos(tAngle) * tDist;
              const ty = cy + Math.sin(tAngle) * tDist;
              const tNode = addNode({
                kind: 'subtopic',
                id: tp.id,
                subjectId: subj.id,
                chapterId: ch.id,
                sublabel: `${subj.name_th} · ${ch.name_th}`,
                label: tp.name_th,
                color: sColor,
                questions: Number(tp.questions || 0),
                px: tx, py: ty, nx: 0, ny: 0, ox: tx, oy: ty,
                r: 7 + Math.min(4, Math.floor((tp.questions || 0) / 50))
              });
              flatTopics.push(tNode);
              edges.push({ from: ch.id, to: tp.id, color: sColor, kind: 'subtopic' });
            });
          }
        });
      });

      const contestNodes = [];
      if (showContests && contests.length) {
        const ringR = showSubtopics ? 440 : 410;
        contests.forEach((ct, k) => {
          const cAngle = (k / contests.length) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(cAngle) * ringR;
          const y = Math.sin(cAngle) * ringR;
          const parentCh = ct.chapter_id ? nodeMap.get(ct.chapter_id) : null;
          const color = parentCh ? parentCh.color : (COLORS[ct.subject_id] || '#a78bfa');
          const ctNode = addNode({
            kind: 'contest',
            id: ct.id,
            contest_name: ct.contest_name,
            subjectId: ct.subject_id,
            chapterId: ct.chapter_id,
            label: ct.contest_name,
            sublabel: parentCh ? `สนามสอบ · เชื่อม ${parentCh.label}` : 'แหล่งข้อสอบ',
            color,
            questions: Number(ct.total || 0),
            avg_diff: ct.avg_diff,
            px: x, py: y, nx: 0, ny: 0, ox: x, oy: y,
            r: 10 + Math.min(7, Math.floor(Math.log10(Math.max(1, ct.total + 1)) * 2.2))
          });
          contestNodes.push(ctNode);
          if (parentCh) edges.push({ from: parentCh.id, to: ctNode.id, color, kind: 'contest' });
        });
      }

      // Cross-chapter synapses (both auto & user Obsidian links)
      const synapses = [];
      for (const syn of (data.synapses || [])) {
        if (nodeMap.has(syn.source_node) && nodeMap.has(syn.target_node)) {
          synapses.push(syn);
          edges.push({ from: syn.source_node, to: syn.target_node, color: syn.custom ? '#e5a84b' : '#2dd4bf', kind: 'synapse', label: syn.label, custom: syn.custom });
        }
      }

      // Compute clean 4-column Neural Network coordinates (Unknown-10 / Unknown-4 aesthetic)
      const colSubjects = subjects.map(s => nodeMap.get(s.id)).filter(Boolean);
      const cols = [
        { x: -390, list: colSubjects },
        { x: -120, list: flatChapters },
        { x: 165, list: showSubtopics ? flatTopics.slice(0, 28) : contestNodes.slice(0, 14) },
        ...(showSubtopics && contestNodes.length ? [{ x: 420, list: contestNodes.slice(0, 14) }] : [])
      ];
      cols.forEach(col => {
        const len = col.list.length;
        const stepY = len > 18 ? 34 : (len > 10 ? 48 : 74);
        const startY = -((len - 1) * stepY) / 2;
        col.list.forEach((n, idx) => {
          n.nx = col.x;
          n.ny = startY + idx * stepY;
        });
      });

      // Resolve Planetary/Obsidian node positions with gentle repulsion so sibling labels don't overlap
      const movable = nodes.filter(n => n.kind === 'chapter');
      for (let step = 0; step < 36; step++) {
        for (let i = 0; i < movable.length; i++) {
          for (let j = i + 1; j < movable.length; j++) {
            const a = movable[i], b = movable[j];
            const dx = b.px - a.px, dy = b.py - a.py;
            const d = Math.hypot(dx, dy) || 1;
            const minD = 72;
            if (d < minD) {
              const push = ((minD - d) / d) * 0.35;
              a.px -= dx * push; a.py -= dy * push;
              b.px += dx * push; b.py += dy * push;
              a.ox = a.px; a.oy = a.py;
              b.ox = b.px; b.oy = b.py;
            }
          }
        }
      }

      return { nodes, nodeMap, edges, synapses, subjectNodes: colSubjects, flatChapters, contestNodes };
    }

    const wrap = document.createElement('div');
    wrap.className = 'galaxy-shell';

    const stage = document.createElement('div');
    stage.className = 'galaxy-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'galaxy-canvas';
    canvas.setAttribute('aria-label', 'Knowledge Constellation and Neural Map');

    // Single clean top HUD bar (no duplicate corner HUD)
    const hud = document.createElement('div');
    hud.className = 'lab-hud-top galaxy-hud-bar';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'galaxy-mode-group';
    const modeButtons = [];
    for (const [mId, mLbl] of [['planetary', 'Planetary'], ['neural', 'Neural Net'], ['obsidian', 'Obsidian Mesh']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn';
      b.textContent = mLbl;
      b.setAttribute('aria-pressed', String(viewMode === mId));
      b.addEventListener('click', () => {
        viewMode = mId;
        modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
        resetFit();
      });
      modeButtons.push(b);
      modeGroup.append(b);
    }

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'galaxy-search';
    searchInput.placeholder = 'ค้นหาโหนด...';
    searchInput.setAttribute('aria-label', 'ค้นหาวิชา บท หรือสนามสอบในแผนที่');
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      if (searchQuery) {
        const hit = model.nodes.find(n => (n.label || '').toLowerCase().includes(searchQuery));
        if (hit) focusNode(hit, false);
      }
    });

    const hudActions = document.createElement('div');
    hudActions.className = 'lab-hud-actions';
    const mkHudBtn = (ico, txt, pressed, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-quiet';
      if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
      b.innerHTML = `${ico ? icon(ico, 14) : ''}<span>${esc(txt)}</span>`;
      b.addEventListener('click', onClick);
      return b;
    };

    const subToggleBtn = mkHudBtn('', 'หัวข้อย่อย', showSubtopics, () => {
      showSubtopics = !showSubtopics;
      subToggleBtn.setAttribute('aria-pressed', String(showSubtopics));
      model = computeLayout(graphData);
      resetFit();
    });
    const contestToggleBtn = mkHudBtn('', 'สนามสอบ', showContests, () => {
      showContests = !showContests;
      contestToggleBtn.setAttribute('aria-pressed', String(showContests));
      model = computeLayout(graphData);
      resetFit();
    });
    const zoomInBtn = mkHudBtn('plus', 'ขยาย', null, () => { cam.targetScale = Math.min(2.6, cam.targetScale * 1.25); });
    const fitAllBtn = mkHudBtn('rotateCcw', 'Fit All', null, () => resetFit());

    hudActions.append(subToggleBtn, contestToggleBtn, zoomInBtn, fitAllBtn);
    hud.append(modeGroup, searchInput, hudActions);

    const tooltip = document.createElement('div');
    tooltip.className = 'galaxy-tooltip';
    tooltip.hidden = true;
    stage.append(canvas, hud, tooltip);

    const inspector = document.createElement('aside');
    inspector.className = 'galaxy-inspector';

    const navStrip = document.createElement('div');
    navStrip.className = 'galaxy-quick-strip';
    function paintQuickStrip() {
      navStrip.replaceChildren(...model.subjectNodes.map(s => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.innerHTML = `<span class="dot-inline" style="background:${esc(s.color)}"></span><span>${esc(s.label)}</span>`;
        btn.addEventListener('click', () => focusNode(s));
        return btn;
      }));
    }
    paintQuickStrip();

    wrap.append(stage, inspector);
    const outer = document.createElement('div');
    outer.className = 'galaxy-container';
    outer.append(wrap, navStrip);
    container.replaceChildren(outer);

    function nodeXY(n) {
      if (viewMode === 'neural') return [n.nx || 0, n.ny || 0];
      if (viewMode === 'obsidian') return [n.ox ?? n.px ?? 0, n.oy ?? n.py ?? 0];
      return [n.px || 0, n.py || 0];
    }

    function computeBounds() {
      let maxR = 255;
      for (const n of model.nodes) {
        const [x, y] = nodeXY(n);
        maxR = Math.max(maxR, Math.abs(x) + 60, Math.abs(y) + 52);
      }
      return maxR;
    }

    const autoFitScale = (w, h) => {
      const extent = computeBounds();
      return Math.min(1.15, Math.max(0.28, (Math.min(w, h) * 0.44) / extent));
    };

    let fitDone = false;
    function resetFit() {
      const rect = stage.getBoundingClientRect();
      const s = autoFitScale(Math.max(300, rect.width || 640), Math.max(340, rect.height || 460));
      selectedNodeId = null;
      cam.targetX = 0;
      cam.targetY = 0;
      cam.targetScale = s;
      renderInspector();
    }

    function focusNode(n, select = true) {
      if (!n) return;
      if (select) selectedNodeId = n.id;
      const [wx, wy] = nodeXY(n);
      cam.targetX = wx;
      cam.targetY = wy;
      cam.targetScale = n.kind === 'subject' ? 1.35 : 1.7;
      renderInspector();
    }

    function openAddTaxonomyModal(title, fields, onSubmit) {
      const dlg = document.createElement('dialog');
      dlg.className = 'hub-dialog';
      dlg.setAttribute('aria-label', title);
      const dHead = document.createElement('div');
      dHead.className = 'dialog-title';
      const h2 = document.createElement('h2'); h2.textContent = title;
      const closeB = document.createElement('button'); closeB.type = 'button'; closeB.textContent = 'ปิด';
      closeB.addEventListener('click', () => dlg.close());
      dHead.append(h2, closeB);

      const form = document.createElement('form');
      const inputs = {};
      for (const f of fields) {
        const lbl = document.createElement('label');
        lbl.textContent = f.label;
        let ctrl;
        if (f.type === 'select') {
          ctrl = document.createElement('select');
          for (const [val, txt] of (f.options || [])) ctrl.append(new Option(txt, val));
          if (f.value) ctrl.value = f.value;
        } else {
          ctrl = document.createElement('input');
          ctrl.type = f.type || 'text';
          ctrl.value = f.value || '';
          ctrl.required = Boolean(f.required);
          ctrl.placeholder = f.placeholder || '';
        }
        lbl.append(ctrl);
        form.append(lbl);
        inputs[f.name] = ctrl;
      }
      const errP = document.createElement('p'); errP.className = 'field-error'; errP.hidden = true;
      const subB = document.createElement('button'); subB.type = 'submit'; subB.className = 'primary'; subB.textContent = 'บันทึก';
      form.append(errP, subB);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        subB.disabled = true;
        errP.hidden = true;
        try {
          const vals = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
          await onSubmit(vals);
          dlg.close();
          await refreshLiveGraph();
        } catch (err) {
          errP.textContent = message ? message(err) : err.message;
          errP.hidden = false;
        } finally {
          subB.disabled = false;
        }
      });
      dlg.append(dHead, form);
      document.body.append(dlg);
      dlg.addEventListener('close', () => dlg.remove(), { once: true });
      dlg.showModal();
    }

    function openLinkModal(prefillSource = '') {
      const chOptions = model.flatChapters.map(c => [c.id, `${c.sublabel} · ${c.label}`]);
      if (chOptions.length < 2) return;
      openAddTaxonomyModal('เชื่อมโยงโหนดความรู้ (Obsidian Link)', [
        { name: 'source_node', label: 'บทต้นทาง', type: 'select', options: chOptions, value: prefillSource || chOptions[0][0] },
        { name: 'target_node', label: 'บทปลายทาง', type: 'select', options: chOptions, value: chOptions.find(o => o[0] !== prefillSource)?.[0] || chOptions[1][0] },
        { name: 'label', label: 'ความสัมพันธ์ (เช่น ใช้สูตรร่วมกัน)', placeholder: 'เช่น อินทิกรัลพื้นที่ใต้กราฟ', required: false }
      ], async vals => {
        await api('/hub/graph/links', requestOptions('POST', vals));
      });
    }

    function renderInspector() {
      inspector.replaceChildren();
      const sel = selectedNodeId ? model.nodeMap.get(selectedNodeId) : null;

      if (sel && sel.kind === 'chapter') {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>${esc(sel.sublabel)}</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;

        const stats = document.createElement('dl');
        stats.className = 'telemetry-grid';
        for (const [k, v] of [
          ['โจทย์', sel.questions.toLocaleString('th-TH')],
          ['ผ่านแล้ว', sel.solved.toLocaleString('th-TH')],
          ['วิธีทำ/พิสูจน์', sel.freehand.toLocaleString('th-TH')],
          ['Lab เฉพาะข้อ', sel.diagrams.toLocaleString('th-TH')],
          ['Error ค้าง', sel.errors.toLocaleString('th-TH')],
          ['ตำรา', sel.notes == null ? '—' : sel.notes.toLocaleString('th-TH')]
        ]) {
          const box = document.createElement('div'); box.className = 'telemetry-cell';
          const dt = document.createElement('dt'); dt.textContent = k;
          const dd = document.createElement('dd'); dd.className = 'tabular-num'; dd.textContent = v;
          box.append(dt, dd); stats.append(box);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        if (onStartPractice && sel.questions > 0) {
          const focusBtn = document.createElement('button');
          focusBtn.type = 'button'; focusBtn.className = 'primary';
          focusBtn.innerHTML = `${icon('play', 15)}<span>ฝึกทำทีละข้อ (10 ข้อ)</span>`;
          focusBtn.addEventListener('click', () => onStartPractice({ chapter_id: sel.id, title: `ฝึกทำ · ${sel.label}` }));
          ctas.append(focusBtn);
        }
        const notesBtn = document.createElement('button');
        notesBtn.type = 'button';
        notesBtn.innerHTML = `${icon('book', 15)}<span>เปิดตำรา & เนื้อหา</span>`;
        notesBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'notes'));

        const labBtn = document.createElement('button');
        labBtn.type = 'button';
        labBtn.innerHTML = `${icon('flask', 15)}<span>คิวทำ Lab & ห้องทดลอง</span>`;
        labBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'lab'));

        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.innerHTML = `${icon('layers', 15)}<span>จัดการคลัง & สนามสอบ</span>`;
        qBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'questions'));

        const copBtn = document.createElement('button');
        copBtn.type = 'button';
        copBtn.innerHTML = `${icon('bot', 15)}<span>ถาม Copilot บทนี้</span>`;
        copBtn.addEventListener('click', () => onOpenCopilot?.({ subject_id: sel.subjectId, chapter_id: sel.id }, sel.label));

        ctas.append(notesBtn, labBtn, qBtn, copBtn);

        if (api) {
          const addSubBtn = document.createElement('button');
          addSubBtn.type = 'button'; addSubBtn.className = 'btn-quiet';
          addSubBtn.textContent = '+ เพิ่มหัวข้อย่อยในบทนี้';
          addSubBtn.addEventListener('click', () => openAddTaxonomyModal(`เพิ่มหัวข้อย่อยใน ${sel.label}`, [
            { name: 'name_th', label: 'ชื่อหัวข้อย่อย', required: true }
          ], async vals => {
            const out = await api('/taxonomy/subtopics', requestOptions('POST', { chapter_id: sel.id, ...vals }));
            onTaxonomyUpdate?.(out.taxonomy);
          }));

          const linkBtn = document.createElement('button');
          linkBtn.type = 'button'; linkBtn.className = 'btn-quiet';
          linkBtn.textContent = '+ เชื่อมกับบทอื่น (Obsidian Link)';
          linkBtn.addEventListener('click', () => openLinkModal(sel.id));
          ctas.append(addSubBtn, linkBtn);
        }

        const relLinks = model.synapses.filter(s => s.source_node === sel.id || s.target_node === sel.id);
        inspector.append(badge, h3, stats, ctas);
        if (relLinks.length) {
          const synHead = document.createElement('p');
          synHead.className = 'hint';
          synHead.textContent = `ความเชื่อมโยงข้ามบท (${relLinks.length})`;
          const synList = document.createElement('div');
          synList.className = 'inspector-chapter-list';
          for (const syn of relLinks.slice(0, 6)) {
            const otherId = syn.source_node === sel.id ? syn.target_node : syn.source_node;
            const other = model.nodeMap.get(otherId);
            const row = document.createElement('div');
            row.className = 'galaxy-link-row';
            const jumpB = document.createElement('button');
            jumpB.type = 'button'; jumpB.className = 'inspector-chapter-row';
            jumpB.innerHTML = `<span>${esc(other?.label || otherId)}</span><span class="hint">${esc(syn.label || 'เชื่อมโยง')}</span>`;
            jumpB.addEventListener('click', () => focusNode(other));
            row.append(jumpB);
            if (syn.custom && api) {
              const delB = document.createElement('button');
              delB.type = 'button'; delB.className = 'btn-quiet'; delB.textContent = 'ลบ';
              delB.addEventListener('click', async () => {
                await api('/hub/graph/links/' + syn.id, { method: 'DELETE' });
                await refreshLiveGraph();
              });
              row.append(delB);
            }
            synList.append(row);
          }
          inspector.append(synHead, synList);
        }
        return;
      }

      if (sel && sel.kind === 'subject') {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>กลุ่มดาวรายวิชา</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;
        const meta = document.createElement('p');
        meta.className = 'hint tabular-num';
        meta.textContent = `${sel.chapterCount} บท · ${sel.questions.toLocaleString('th-TH')} โจทย์ · วิธีทำ ${sel.freehand} · Lab ${sel.diagrams}`;

        const list = document.createElement('div');
        list.className = 'inspector-chapter-list';
        for (const c of (sel.chapters || [])) {
          const item = document.createElement('button');
          item.type = 'button'; item.className = 'inspector-chapter-row';
          item.innerHTML = `<span>${esc(c.name_th)}</span><span class="tabular-num">${Number(c.questions || 0).toLocaleString('th-TH')} ข้อ</span>`;
          item.addEventListener('click', () => focusNode(model.nodeMap.get(c.id)));
          list.append(item);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        if (onStartPractice && sel.questions > 0) {
          const pBtn = document.createElement('button'); pBtn.type = 'button'; pBtn.className = 'primary';
          pBtn.innerHTML = `${icon('play', 15)}<span>ฝึกทำวิชานี้ (10 ข้อ)</span>`;
          pBtn.addEventListener('click', () => onStartPractice({ subject_id: sel.id, title: `ฝึกทำ · ${sel.label}` }));
          ctas.append(pBtn);
        }
        if (api) {
          const addCh = document.createElement('button'); addCh.type = 'button';
          addCh.textContent = '+ เพิ่มบทใหม่ในวิชานี้';
          addCh.addEventListener('click', () => openAddTaxonomyModal(`เพิ่มบทใหม่ใน ${sel.label}`, [
            { name: 'name_th', label: 'ชื่อบท (ไทย)', required: true },
            { name: 'name_en', label: 'ชื่อบท (อังกฤษ)', required: false }
          ], async vals => {
            const out = await api('/taxonomy/chapters', requestOptions('POST', { subject_id: sel.id, ...vals }));
            onTaxonomyUpdate?.(out.taxonomy);
          }));
          ctas.append(addCh);
        }
        if (sel.uncategorized > 0) {
          const uBtn = document.createElement('button'); uBtn.type = 'button';
          uBtn.textContent = `จัดโจทย์รอเข้าบท (${sel.uncategorized} ข้อ)`;
          uBtn.addEventListener('click', () => onOpenCandidates?.(sel.id));
          ctas.append(uBtn);
        }
        inspector.append(badge, h3, meta, list, ctas);
        return;
      }

      if (sel && (sel.kind === 'contest' || sel.kind === 'subtopic')) {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>${sel.kind === 'contest' ? 'สนามสอบ / แหล่งโจทย์' : 'หัวข้อย่อย'}</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;
        const meta = document.createElement('p');
        meta.className = 'hint tabular-num';
        meta.textContent = `${sel.questions.toLocaleString('th-TH')} ข้อ${sel.avg_diff ? ` · Avg Diff ${sel.avg_diff}` : ''}`;

        const ctas = document.createElement('div'); ctas.className = 'inspector-ctas';
        if (onStartPractice) {
          const pBtn = document.createElement('button'); pBtn.type = 'button'; pBtn.className = 'primary';
          pBtn.innerHTML = `${icon('play', 15)}<span>ฝึกทำทันที (10 ข้อ)</span>`;
          pBtn.addEventListener('click', () => {
            if (sel.kind === 'contest') onStartPractice({ contest_name: sel.contest_name, title: `ฝึก ${sel.label}` });
            else onStartPractice({ subtopic_id: sel.id, chapter_id: sel.chapterId, title: `ฝึก ${sel.label}` });
          });
          ctas.append(pBtn);
        }
        const backBtn = document.createElement('button'); backBtn.type = 'button';
        backBtn.textContent = 'กลับภาพรวม';
        backBtn.addEventListener('click', () => resetFit());
        ctas.append(backBtn);
        inspector.append(badge, h3, meta, ctas);
        return;
      }

      // Root Dynamic MindCorpus Inspector
      const totalQ = model.subjectNodes.reduce((n, s) => n + s.questions, 0);
      const totalFreehand = model.subjectNodes.reduce((n, s) => n + s.freehand, 0);
      const totalDiag = model.subjectNodes.reduce((n, s) => n + s.diagrams, 0);
      const h3 = document.createElement('h3');
      h3.textContent = 'MindCorpus · จักรวาลความรู้ STEM';
      const p = document.createElement('p');
      p.className = 'hint tabular-num';
      p.textContent = `${model.subjectNodes.length} วิชา · ${model.flatChapters.length} บท · ${totalQ.toLocaleString('th-TH')} โจทย์ · วิธีทำ ${totalFreehand.toLocaleString('th-TH')} · Lab ${totalDiag}`;

      const subList = document.createElement('div');
      subList.className = 'inspector-chapter-list';
      for (const s of model.subjectNodes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inspector-chapter-row';
        btn.innerHTML = `<span><span class="dot-inline" style="background:${esc(s.color)}"></span>${esc(s.label)}</span><span class="tabular-num">${s.chapterCount} บท · ${s.questions.toLocaleString('th-TH')} ข้อ</span>`;
        btn.addEventListener('click', () => focusNode(s));
        subList.append(btn);
      }

      const rootCtas = document.createElement('div');
      rootCtas.className = 'inspector-ctas';
      const labJump = document.createElement('button');
      labJump.type = 'button'; labJump.className = 'primary';
      labJump.innerHTML = `${icon('flask', 15)}<span>เปิดคิวคัดโจทย์ & Lab ทั้งหมด</span>`;
      labJump.addEventListener('click', () => onOpenTab?.('lab'));
      rootCtas.append(labJump);

      if (api) {
        const row2 = document.createElement('div');
        row2.className = 'tools';
        const addSub = document.createElement('button'); addSub.type = 'button'; addSub.textContent = '+ เพิ่มวิชาใหม่';
        addSub.addEventListener('click', () => openAddTaxonomyModal('เพิ่มรายวิชา STEM ใหม่', [
          { name: 'name_th', label: 'ชื่อวิชา (ไทย)', required: true, placeholder: 'เช่น ดาราศาสตร์' },
          { name: 'name_en', label: 'ชื่อวิชา (อังกฤษ)', placeholder: 'Astronomy' },
          { name: 'color', label: 'สีกลุ่มดาว', type: 'color', value: '#a78bfa' }
        ], async vals => {
          const out = await api('/taxonomy/subjects', requestOptions('POST', vals));
          onTaxonomyUpdate?.(out.taxonomy);
        }));

        const addLink = document.createElement('button'); addLink.type = 'button'; addLink.textContent = '+ เชื่อมโหนดข้ามบท';
        addLink.addEventListener('click', () => openLinkModal(''));
        row2.append(addSub, addLink);
        rootCtas.append(row2);
      }

      inspector.append(h3, p, subList, rootCtas);
    }

    async function refreshLiveGraph() {
      if (!api) return;
      try {
        const res = await api('/hub/graph');
        if (!wrap.isConnected || !res?.subjects) return;
        graphData = res;
        model = computeLayout(graphData);
        paintQuickStrip();
        renderInspector();
      } catch {}
    }

    function worldToScreen(wx, wy, w, h) {
      return [w / 2 + (wx - cam.x) * cam.scale, h / 2 + (wy - cam.y) * cam.scale];
    }

    function screenToWorld(sx, sy, w, h) {
      return [(sx - w / 2) / cam.scale + cam.x, (sy - h / 2) / cam.scale + cam.y];
    }

    const stars = Array.from({ length: 58 }, (_, i) => ({
      rx: ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1,
      ry: ((Math.sin(i * 269.5) * 43758.5453) % 1 + 1) % 1,
      r: (i % 4 === 0 ? 1.5 : 0.8),
      a: 0.14 + (i % 4) * 0.06
    }));

    function drawPolyhedralCore(ctx, cx, cy, r, t, cream, oneClick) {
      const col = oneClick ? '#2563eb' : (cream ? '#0f766e' : '#2dd4bf');
      if (!cream) {
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.5);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0.25)');
        grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.09)');
        grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.save();
      ctx.strokeStyle = col;
      ctx.fillStyle = cream ? 'rgba(253,251,247,0.92)' : 'rgba(11,14,22,0.88)';
      ctx.lineWidth = 1.4;
      const sides = 6;
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2 + t * 0.22;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.fill();
      ctx.stroke();

      // Inner crystal facets
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + t * 0.22;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
      ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3PSTEM', cx, cy);
    }

    function renderFrame() {
      if (!wrap.isConnected) return;
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || 640));
      const h = Math.max(340, Math.round(rect.height || 460));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      if (!fitDone) {
        const s = autoFitScale(w, h);
        cam.x = 0; cam.y = 0; cam.scale = s;
        cam.targetX = 0; cam.targetY = 0; cam.targetScale = s;
        fitDone = true;
      }

      if (isReducedMotion()) {
        cam.x = cam.targetX; cam.y = cam.targetY; cam.scale = cam.targetScale;
      } else {
        cam.x += (cam.targetX - cam.x) * 0.16;
        cam.y += (cam.targetY - cam.y) * 0.16;
        cam.scale += (cam.targetScale - cam.scale) * 0.16;
        tickTime += 0.016;
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const oneClick = isOneClick();
      const cream = isCream();
      ctx.fillStyle = oneClick ? '#ffffff' : (cream ? '#f7f4ee' : '#040507');
      ctx.fillRect(0, 0, w, h);

      // Background subtle starfield
      for (const st of stars) {
        ctx.fillStyle = oneClick ? `rgba(37,99,235,${st.a * 0.45})` : (cream ? `rgba(15,118,110,${st.a * 0.45})` : `rgba(226,232,240,${st.a})`);
        ctx.beginPath(); ctx.arc(st.rx * w, st.ry * h, st.r, 0, Math.PI * 2); ctx.fill();
      }

      const [cx0, cy0] = worldToScreen(0, 0, w, h);

      // Orbital planetary rings only in Planetary view
      if (viewMode === 'planetary') {
        ctx.strokeStyle = cream ? 'rgba(31,27,22,0.08)' : 'rgba(238,240,245,0.06)';
        ctx.lineWidth = 1;
        for (const radius of [125, 230, 345, showContests ? 425 : 0].filter(Boolean)) {
          ctx.beginPath();
          ctx.ellipse(cx0, cy0, radius * cam.scale, radius * 0.86 * cam.scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (viewMode === 'neural') {
        // Subtle column guides in Neural Network mode
        const colMeta = [[-390, 'รายวิชา'], [-120, 'บทเรียน'], [165, showSubtopics ? 'หัวข้อย่อย' : 'สนามสอบ'], ...(showSubtopics ? [[420, 'สนามสอบ']] : [])];
        ctx.font = '500 10.5px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        for (const [wx, lbl] of colMeta) {
          const [sx] = worldToScreen(wx, 0, w, h);
          ctx.strokeStyle = cream ? 'rgba(31,27,22,0.05)' : 'rgba(238,240,245,0.04)';
          ctx.beginPath(); ctx.moveTo(sx, 48); ctx.lineTo(sx, h - 20); ctx.stroke();
          ctx.fillStyle = cream ? 'rgba(31,27,22,0.5)' : 'rgba(163,169,184,0.65)';
          ctx.fillText(lbl, sx, 54);
        }
      }

      const focusSet = new Set();
      if (selectedNodeId || hoveredNode) {
        const pivot = hoveredNode?.id || selectedNodeId;
        focusSet.add(pivot);
        for (const e of model.edges) {
          if (e.from === pivot) focusSet.add(e.to);
          if (e.to === pivot) focusSet.add(e.from);
        }
      }

      // Draw edges & synapses
      model.edges.forEach((edge, ei) => {
        if (viewMode === 'neural' && edge.kind === 'orbital') return;
        const p1 = edge.from === 'core' ? [0, 0] : (() => { const n = model.nodeMap.get(edge.from); return n ? nodeXY(n) : null; })();
        const n2 = model.nodeMap.get(edge.to);
        if (!p1 || !n2) return;
        const p2 = nodeXY(n2);
        const [x1, y1] = worldToScreen(p1[0], p1[1], w, h);
        const [x2, y2] = worldToScreen(p2[0], p2[1], w, h);
        const isLit = focusSet.size ? (focusSet.has(edge.from) && focusSet.has(edge.to)) : false;

        ctx.save();
        if (edge.kind === 'synapse') ctx.setLineDash([4, 4]);
        ctx.strokeStyle = edge.color || '#2dd4bf';
        ctx.globalAlpha = focusSet.size ? (isLit ? 0.8 : 0.09) : (edge.kind === 'synapse' ? 0.34 : 0.25);
        ctx.lineWidth = isLit ? 1.8 : (edge.kind === 'synapse' ? 1.1 : 1.0);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        if (viewMode === 'neural') {
          const midX = (x1 + x2) / 2;
          ctx.bezierCurveTo(midX, y1, midX, y2, x2, y2);
        } else {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const dx = x2 - x1, dy = y2 - y1;
          const sign = ei % 2 === 0 ? 1 : -1;
          ctx.quadraticCurveTo(mx - dy * 0.14 * sign, my + dx * 0.14 * sign, x2, y2);
        }
        ctx.stroke();

        // Neural / synapse pulse particles when not reduced motion
        if (!isReducedMotion() && (edge.kind === 'synapse' || viewMode === 'neural') && (!focusSet.size || isLit)) {
          const tPulse = ((tickTime * 0.28 + ei * 0.17) % 1);
          const u = 1 - tPulse;
          let px, py;
          if (viewMode === 'neural') {
            const midX = (x1 + x2) / 2;
            px = u*u*u*x1 + 3*u*u*tPulse*midX + 3*u*tPulse*tPulse*midX + tPulse*tPulse*tPulse*x2;
            py = u*u*u*y1 + 3*u*u*tPulse*y1 + 3*u*tPulse*tPulse*y2 + tPulse*tPulse*tPulse*y2;
          } else {
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            const dx = x2 - x1, dy = y2 - y1;
            const sign = ei % 2 === 0 ? 1 : -1;
            const cpx = mx - dy * 0.14 * sign, cpy = my + dx * 0.14 * sign;
            px = u*u*x1 + 2*u*tPulse*cpx + tPulse*tPulse*x2;
            py = u*u*y1 + 2*u*tPulse*cpy + tPulse*tPulse*y2;
          }
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = edge.color || '#2dd4bf';
          ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });

      if (viewMode !== 'neural') {
        drawPolyhedralCore(ctx, cx0, cy0, 26 * Math.min(1.25, Math.max(0.75, cam.scale)), tickTime, cream, oneClick);
      }

      // Track label bounding boxes to prevent colliding pill cards
      const placedLabels = [];
      const tryPlaceLabel = (cx, topY, text, color, subtle) => {
        ctx.font = '400 10.5px "IBM Plex Sans Thai", sans-serif';
        const tw = ctx.measureText(text).width;
        const padX = 6, boxW = tw + padX * 2, boxH = 16;
        let x = cx - boxW / 2, y = topY;
        const collides = placedLabels.some(b => x < b.x + b.w + 4 && x + boxW + 4 > b.x && y < b.y + b.h + 2 && y + boxH + 2 > b.y);
        if (collides) return;
        placedLabels.push({ x, y, w: boxW, h: boxH });
        ctx.fillStyle = oneClick ? 'rgba(255,255,255,0.9)' : (cream ? 'rgba(247,244,238,0.92)' : 'rgba(6,8,13,0.82)');
        ctx.strokeStyle = subtle ? 'transparent' : (oneClick ? 'rgba(15,23,42,0.14)' : 'rgba(238,240,245,0.12)');
        ctx.lineWidth = 0.8;
        ctx.fillRect(x, y, boxW, boxH);
        if (!subtle) ctx.strokeRect(x, y, boxW, boxH);
        ctx.fillStyle = subtle ? (cream ? '#5e554a' : '#9aa3b2') : (cream ? '#1f1b16' : '#e4e8f0');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, y + boxH / 2);
      };

      // Draw nodes in layer order: contests/subtopics -> chapters -> subjects
      const ordered = [
        ...model.nodes.filter(n => n.kind === 'contest' || n.kind === 'subtopic'),
        ...model.nodes.filter(n => n.kind === 'chapter'),
        ...model.nodes.filter(n => n.kind === 'subject')
      ];

      for (const n of ordered) {
        const [wx, wy] = nodeXY(n);
        const [sx, sy] = worldToScreen(wx, wy, w, h);
        const rr = n.r * Math.min(1.22, Math.max(0.7, cam.scale * 0.92));
        const matchSearch = searchQuery && (n.label || '').toLowerCase().includes(searchQuery);
        const isActive = n.id === selectedNodeId || n === hoveredNode || matchSearch;
        const dimmed = (searchQuery && !matchSearch) || (focusSet.size > 0 && !focusSet.has(n.id));

        ctx.save();
        if (dimmed && !isActive) ctx.globalAlpha = 0.25;

        ctx.fillStyle = n.kind === 'subject'
          ? (cream ? '#fdfbf7' : '#121724')
          : (cream ? '#fdfbf7' : '#0c1018');
        ctx.strokeStyle = n.errors > 0 ? '#e5a84b' : n.color;
        ctx.lineWidth = isActive ? 2.5 : (n.kind === 'subject' ? 1.9 : 1.3);
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        if (isActive) {
          ctx.strokeStyle = n.color;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(sx, sy, rr + 4.5, 0, Math.PI * 2); ctx.stroke();
        }

        if (n.kind === 'subject') {
          ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
          ctx.font = '600 11.5px "IBM Plex Sans Thai", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.label, sx, sy);
        } else {
          ctx.fillStyle = n.color;
          ctx.beginPath(); ctx.arc(sx, sy, n.kind === 'chapter' ? 3.4 : 2.3, 0, Math.PI * 2); ctx.fill();
          const showLbl = n.kind === 'chapter' || isActive || cam.scale >= 0.85 || viewMode === 'neural';
          if (showLbl) {
            const txt = n.questions > 0 && (isActive || viewMode === 'neural')
              ? `${n.label} (${n.questions > 999 ? (n.questions / 1000).toFixed(1) + 'k' : n.questions})`
              : n.label;
            tryPlaceLabel(sx, sy + rr + 4, txt.slice(0, 26), n.color, n.kind === 'subtopic');
          }
        }
        ctx.restore();
      }
    }

    function hitNode(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const [wx, wy] = screenToWorld(sx, sy, rect.width, rect.height);
      for (let i = model.nodes.length - 1; i >= 0; i--) {
        const n = model.nodes[i];
        const [nx, ny] = nodeXY(n);
        if (Math.hypot(wx - nx, wy - ny) <= n.r + 9) return { node: n, sx, sy };
      }
      return null;
    }

    let panning = false, draggingNode = null, movedDuringDrag = false, dragLast = null;
    canvas.addEventListener('pointerdown', e => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit && viewMode === 'obsidian') {
        draggingNode = hit.node;
        movedDuringDrag = false;
        dragLast = [e.clientX, e.clientY];
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }
      if (hit) return;
      panning = true;
      movedDuringDrag = false;
      dragLast = [e.clientX, e.clientY];
      canvas.setPointerCapture?.(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
      if (draggingNode && dragLast) {
        const dx = (e.clientX - dragLast[0]) / cam.scale;
        const dy = (e.clientY - dragLast[1]) / cam.scale;
        if (Math.abs(dx) + Math.abs(dy) > 2) movedDuringDrag = true;
        draggingNode.ox = (draggingNode.ox ?? draggingNode.px) + dx;
        draggingNode.oy = (draggingNode.oy ?? draggingNode.py) + dy;
        dragLast = [e.clientX, e.clientY];
        return;
      }
      if (panning && dragLast) {
        const dx = e.clientX - dragLast[0];
        const dy = e.clientY - dragLast[1];
        if (Math.abs(dx) + Math.abs(dy) > 3) movedDuringDrag = true;
        cam.targetX -= dx / cam.scale;
        cam.targetY -= dy / cam.scale;
        cam.x = cam.targetX;
        cam.y = cam.targetY;
        dragLast = [e.clientX, e.clientY];
        return;
      }
      const hit = hitNode(e.clientX, e.clientY);
      hoveredNode = hit ? hit.node : null;
      canvas.style.cursor = hit ? (viewMode === 'obsidian' ? 'grab' : 'pointer') : 'grab';
      if (hit) {
        tooltip.hidden = false;
        tooltip.style.left = Math.min(canvas.clientWidth - 200, hit.sx + 12) + 'px';
        tooltip.style.top = Math.max(48, hit.sy - 10) + 'px';
        tooltip.textContent = `${hit.node.label} · ${hit.node.questions.toLocaleString('th-TH')} โจทย์`;
      } else {
        tooltip.hidden = true;
      }
    });

    const releaseDrag = () => { panning = false; draggingNode = null; };
    canvas.addEventListener('pointerup', releaseDrag);
    canvas.addEventListener('pointercancel', releaseDrag);

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.targetScale = Math.max(0.28, Math.min(2.8, cam.targetScale * factor));
    }, { passive: false });

    canvas.addEventListener('click', e => {
      if (movedDuringDrag) return;
      const hit = hitNode(e.clientX, e.clientY);
      if (!hit) return;
      focusNode(hit.node);
    });

    canvas.addEventListener('dblclick', e => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit?.node.kind === 'chapter') {
        onSelectChapter?.({ subject_id: hit.node.subjectId, chapter_id: hit.node.id }, 'notes');
      }
    });

    let rafId = 0;
    const loop = () => {
      if (!wrap.isConnected) return;
      renderFrame();
      rafId = requestAnimationFrame(loop);
    };
    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', renderFrame, { signal: ac.signal });

    renderInspector();
    rafId = requestAnimationFrame(loop);
    refreshLiveGraph();

    return {
      refresh: refreshLiveGraph,
      destroy() {
        cancelAnimationFrame(rafId);
        ac.abort();
      }
    };
  }

  host.StemGalaxy = { mount };
})(window);
