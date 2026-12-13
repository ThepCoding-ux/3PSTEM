(function (host) {
  const COLORS = {
    math: '#38bdf8',
    physics: '#2dd4bf',
    chemistry: '#e5a84b',
    biology: '#4cc38a'
  };

  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const isOneClick = () => document.documentElement.dataset.theme === 'oneclick';
  const isCream = () => document.documentElement.dataset.theme === 'cream' || isOneClick();
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mount(container, { taxonomy, dashboard, activeTarget, onSelectChapter, onOpenTab, onOpenCopilot, onOpenCandidates, onSwitchView }) {
    const subjects = taxonomy?.subjects || [];
    const dashSubjects = new Map((dashboard?.subjects || []).map(s => [s.id, s]));
    const dashChapters = new Map();
    for (const s of (dashboard?.subjects || [])) {
      for (const c of (s.chapters || [])) dashChapters.set(c.id, c);
    }

    let selectedSubjectId = activeTarget?.subject_id || null;
    let selectedChapterId = activeTarget?.chapter_id || null;
    let hoveredNode = null;
    let cam = { x: 0, y: 0, scale: 1, targetX: 0, targetY: 0, targetScale: 1 };
    let drift = 0;

    // Build layout nodes
    const subjectNodes = subjects.map((subj, sIdx) => {
      const angle = (sIdx / Math.max(1, subjects.length)) * Math.PI * 2 - Math.PI / 4;
      const dist = 165;
      const sx = Math.cos(angle) * dist;
      const sy = Math.sin(angle) * dist;
      const ds = dashSubjects.get(subj.id) || {};
      const chList = subj.chapters || [];
      const chapters = chList.map((ch, cIdx) => {
        const cAngle = angle + ((cIdx - (chList.length - 1) / 2) * (Math.PI * 0.42));
        const cDist = 66 + (cIdx % 2) * 24;
        const dc = dashChapters.get(ch.id) || {};
        return {
          kind: 'chapter',
          id: ch.id,
          subjectId: subj.id,
          label: ch.name_th,
          sublabel: subj.name_th,
          color: COLORS[subj.id] || '#2dd4bf',
          x: sx + Math.cos(cAngle) * cDist,
          y: sy + Math.sin(cAngle) * cDist,
          r: 13 + Math.min(7, Math.floor((dc.questions || 0) / 10)),
          notes: dc.notes ?? null,
          questions: dc.questions ?? 0,
          errors: dc.errors ?? 0
        };
      });
      return {
        kind: 'subject',
        id: subj.id,
        label: subj.name_th,
        color: COLORS[subj.id] || '#2dd4bf',
        x: sx,
        y: sy,
        r: 22,
        notes: ds.notes ?? null,
        questions: ds.questions ?? 0,
        errors: ds.errors ?? 0,
        uncategorized: ds.uncategorized ?? 0,
        chapters
      };
    });

    const allNodes = [...subjectNodes, ...subjectNodes.flatMap(s => s.chapters)];

    const wrap = document.createElement('div');
    wrap.className = 'galaxy-shell';

    const stage = document.createElement('div');
    stage.className = 'galaxy-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'galaxy-canvas';
    canvas.setAttribute('aria-label', 'Orbital Knowledge Galaxy');

    const hud = document.createElement('div');
    hud.className = 'lab-hud-top';
    const hudTitle = document.createElement('span');
    hudTitle.className = 'pill-tag';
    hudTitle.innerHTML = `${icon('orbit', 14)}<span>Orbital Knowledge Galaxy</span>`;

    const hudActions = document.createElement('div');
    hudActions.className = 'lab-hud-actions';
    const mkHudBtn = (ico, txt, onClick) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn-quiet';
      b.innerHTML = `${icon(ico, 14)}<span>${StemMath.escape(txt)}</span>`;
      b.addEventListener('click', onClick);
      return b;
    };
    const zoomInBtn = mkHudBtn('plus', 'ขยาย', () => { cam.targetScale = Math.min(2.4, cam.targetScale * 1.25); });
    const resetCamBtn = mkHudBtn('rotateCcw', 'ดูทั้งระบบ', () => {
      selectedSubjectId = null;
      selectedChapterId = null;
      cam.targetX = 0; cam.targetY = 0; cam.targetScale = 1;
      renderInspector();
    });
    const gridSwitchBtn = mkHudBtn('grid', 'มุมมองตารางบท', () => onSwitchView?.('grid'));
    hudActions.append(zoomInBtn, resetCamBtn, gridSwitchBtn);
    hud.append(hudTitle, hudActions);

    const tooltip = document.createElement('div');
    tooltip.className = 'galaxy-tooltip';
    tooltip.hidden = true;

    stage.append(canvas, hud, tooltip);

    const inspector = document.createElement('aside');
    inspector.className = 'galaxy-inspector';

    // Accessible quick selector strip
    const navStrip = document.createElement('div');
    navStrip.className = 'galaxy-quick-strip';
    for (const s of subjectNodes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.innerHTML = `<span class="dot-inline" style="background:${s.color}"></span><span>${StemMath.escape(s.label)}</span>`;
      btn.addEventListener('click', () => focusSubject(s.id));
      navStrip.append(btn);
    }

    wrap.append(stage, inspector);

    const outer = document.createElement('div');
    outer.className = 'galaxy-container';
    outer.append(wrap, navStrip);
    container.replaceChildren(outer);

    function focusSubject(subjId) {
      const s = subjectNodes.find(n => n.id === subjId);
      if (!s) return;
      selectedSubjectId = s.id;
      selectedChapterId = null;
      cam.targetX = s.x;
      cam.targetY = s.y;
      cam.targetScale = 1.65;
      renderInspector();
    }

    function focusChapter(ch) {
      selectedSubjectId = ch.subjectId;
      selectedChapterId = ch.id;
      cam.targetX = ch.x;
      cam.targetY = ch.y;
      cam.targetScale = 1.9;
      renderInspector();
    }

    function renderInspector() {
      inspector.replaceChildren();
      const ch = selectedChapterId ? allNodes.find(n => n.kind === 'chapter' && n.id === selectedChapterId) : null;
      const subj = selectedSubjectId ? subjectNodes.find(n => n.id === selectedSubjectId) : null;

      if (ch) {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${ch.color}"></span><span>${StemMath.escape(ch.sublabel)}</span>`;
        const h3 = document.createElement('h3');
        h3.textContent = ch.label;

        const stats = document.createElement('dl');
        stats.className = 'telemetry-grid';
        for (const [k, v] of [
          ['ตำรา', ch.notes == null ? '—' : ch.notes.toLocaleString('th-TH')],
          ['โจทย์', ch.questions.toLocaleString('th-TH')],
          ['ข้อผิดพลาดค้าง', ch.errors.toLocaleString('th-TH')]
        ]) {
          const box = document.createElement('div'); box.className = 'telemetry-cell';
          const dt = document.createElement('dt'); dt.textContent = k;
          const dd = document.createElement('dd'); dd.className = 'tabular-num'; dd.textContent = v;
          box.append(dt, dd); stats.append(box);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        const enterBtn = document.createElement('button');
        enterBtn.type = 'button'; enterBtn.className = 'primary';
        enterBtn.innerHTML = `${icon('book', 15)}<span>เข้าสู่บทเรียน & ตำรา</span>`;
        enterBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subjectId, chapter_id: ch.id }, 'notes'));

        const labBtn = document.createElement('button');
        labBtn.type = 'button';
        labBtn.innerHTML = `${icon('flask', 15)}<span>เปิด 3D/Interactive Lab</span>`;
        labBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subjectId, chapter_id: ch.id }, 'lab'));

        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.innerHTML = `${icon('layers', 15)}<span>ฝึกทำโจทย์บทนี้</span>`;
        qBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subjectId, chapter_id: ch.id }, 'questions'));

        const copilotBtn = document.createElement('button');
        copilotBtn.type = 'button';
        copilotBtn.innerHTML = `${icon('bot', 15)}<span>ถาม Copilot บทนี้</span>`;
        copilotBtn.addEventListener('click', () => onOpenCopilot?.({ subject_id: ch.subjectId, chapter_id: ch.id }, ch.label));

        ctas.append(enterBtn, labBtn, qBtn, copilotBtn);
        inspector.append(badge, h3, stats, ctas);
        return;
      }

      if (subj) {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${subj.color}"></span><span>กลุ่มดาวรายวิชา</span>`;
        const h3 = document.createElement('h3');
        h3.textContent = subj.label;

        const meta = document.createElement('p');
        meta.className = 'hint tabular-num';
        meta.textContent = `${subj.chapters.length} บท · ${subj.questions} โจทย์ · ข้อผิดพลาดค้าง ${subj.errors}`;

        const list = document.createElement('div');
        list.className = 'inspector-chapter-list';
        for (const c of subj.chapters) {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'inspector-chapter-row';
          item.innerHTML = `<span>${StemMath.escape(c.label)}</span><span class="tabular-num">${c.questions} ข้อ</span>`;
          item.addEventListener('click', () => onSelectChapter?.({ subject_id: subj.id, chapter_id: c.id }, 'notes'));
          list.append(item);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        if (subj.uncategorized > 0) {
          const uBtn = document.createElement('button');
          uBtn.type = 'button';
          uBtn.textContent = `จัดโจทย์รอเข้าบท (${subj.uncategorized} ข้อ)`;
          uBtn.addEventListener('click', () => onOpenCandidates?.(subj.id));
          ctas.append(uBtn);
        }
        inspector.append(badge, h3, meta, list, ctas);
        return;
      }

      // Root overview state
      const h3 = document.createElement('h3');
      h3.textContent = 'คลิกกลุ่มดาวเพื่อซูมเข้าดูบท';
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = 'สำรวจความสัมพันธ์ของ Math, Physics, Chemistry และ Biology หรือดับเบิลคลิกที่บทเพื่อเปิด Studio ทันที';

      const subList = document.createElement('div');
      subList.className = 'inspector-chapter-list';
      for (const s of subjectNodes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inspector-chapter-row';
        btn.innerHTML = `<span><span class="dot-inline" style="background:${s.color}"></span>${StemMath.escape(s.label)}</span><span class="tabular-num">${s.chapters.length} บท · ${s.questions} ข้อ</span>`;
        btn.addEventListener('click', () => focusSubject(s.id));
        subList.append(btn);
      }

      const labJump = document.createElement('button');
      labJump.type = 'button';
      labJump.className = 'primary';
      labJump.innerHTML = `${icon('flask', 15)}<span>เปิด Lab ทดลองทั้งหมด</span>`;
      labJump.addEventListener('click', () => onOpenTab?.('lab'));

      inspector.append(h3, p, subList, labJump);
    }

    const fitHud = document.createElement('div');
    fitHud.className = 'galaxy-hud-corner';
    const fitAllBtn = document.createElement('button');
    fitAllBtn.type = 'button';
    fitAllBtn.className = 'btn-quiet';
    fitAllBtn.textContent = 'Fit All';
    const switchGridBtn = document.createElement('button');
    switchGridBtn.type = 'button';
    switchGridBtn.className = 'btn-quiet';
    switchGridBtn.textContent = 'มุมมองการ์ด';
    fitHud.append(fitAllBtn, switchGridBtn);
    stage.append(fitHud);

    let maxExtent = 255;
    for (const n of allNodes) {
      maxExtent = Math.max(maxExtent, Math.hypot(n.x, n.y) + (n.r || 24) + 42);
    }
    const autoFitScale = (w, h) => Math.min(1.15, Math.max(0.38, (Math.min(w, h) * 0.45) / maxExtent));
    let fitDone = false;

    const resetFit = () => {
      const rect = stage.getBoundingClientRect();
      const s = autoFitScale(Math.max(300, rect.width || 640), Math.max(340, rect.height || 460));
      selectedSubjectId = null;
      selectedChapterId = null;
      cam.targetX = 0;
      cam.targetY = 0;
      cam.targetScale = s;
      renderInspector();
    };
    fitAllBtn.addEventListener('click', resetFit);
    switchGridBtn.addEventListener('click', () => onSwitchView?.('grid'));

    function worldToScreen(wx, wy, w, h) {
      return [
        w / 2 + (wx - cam.x) * cam.scale,
        h / 2 + (wy - cam.y) * cam.scale
      ];
    }

    function screenToWorld(sx, sy, w, h) {
      return [
        (sx - w / 2) / cam.scale + cam.x,
        (sy - h / 2) / cam.scale + cam.y
      ];
    }

    const stars = Array.from({ length: 42 }, (_, i) => ({
      rx: ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1,
      ry: ((Math.sin(i * 269.5) * 43758.5453) % 1 + 1) % 1,
      r: (i % 3 === 0 ? 1.4 : 0.85),
      a: 0.14 + (i % 4) * 0.06
    }));

    function drawFilament(ctx, x1, y1, x2, y2, curveSign, color, alpha, width = 1.3) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const nx = -dy * 0.16 * curveSign;
      const ny = dx * 0.16 * curveSign;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx + nx, my + ny, x2, y2);
      ctx.stroke();
      ctx.restore();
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
        cam.x = cam.targetX;
        cam.y = cam.targetY;
        cam.scale = cam.targetScale;
      } else {
        cam.x += (cam.targetX - cam.x) * 0.14;
        cam.y += (cam.targetY - cam.y) * 0.14;
        cam.scale += (cam.targetScale - cam.scale) * 0.14;
        drift += 0.002;
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const oneClick = isOneClick();
      const cream = isCream();
      ctx.fillStyle = oneClick ? '#ffffff' : (cream ? '#f7f4ee' : '#040507');
      ctx.fillRect(0, 0, w, h);

      // Subtle starfield
      for (const st of stars) {
        ctx.fillStyle = oneClick ? `rgba(37,99,235,${st.a * 0.45})` : (cream ? `rgba(15,118,110,${st.a * 0.5})` : `rgba(226,232,240,${st.a})`);
        ctx.beginPath();
        ctx.arc(st.rx * w, st.ry * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const [cx0, cy0] = worldToScreen(0, 0, w, h);
      // Concentric orbital hairlines
      ctx.strokeStyle = cream ? 'rgba(31, 27, 22, 0.08)' : 'rgba(238, 240, 245, 0.06)';
      ctx.lineWidth = 1;
      for (const radius of [95, 175, 255]) {
        ctx.beginPath();
        ctx.arc(cx0, cy0, radius * cam.scale, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Glowing Constellation Filaments
      subjectNodes.forEach((s, si) => {
        const [sx, sy] = worldToScreen(s.x, s.y, w, h);
        const focused = selectedSubjectId === s.id || hoveredNode === s;
        drawFilament(ctx, cx0, cy0, sx, sy, si % 2 === 0 ? 1 : -1, s.color || '#2dd4bf', focused ? 0.65 : 0.28, focused ? 1.8 : 1.1);

        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = cream ? 'rgba(31,27,22,0.08)' : 'rgba(238,240,245,0.06)';
        ctx.beginPath(); ctx.arc(sx, sy, 76 * cam.scale, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();

        s.chapters.forEach((ch, ci) => {
          const [px, py] = worldToScreen(ch.x, ch.y, w, h);
          const chFocused = focused || selectedChapterId === ch.id || hoveredNode === ch;
          drawFilament(ctx, sx, sy, px, py, ci % 2 === 0 ? 1 : -1, s.color || '#2dd4bf', chFocused ? 0.58 : 0.22, chFocused ? 1.5 : 0.9);
        });
      });

      // Central 3PSTEM core aura + node
      const coreR = 26 * Math.min(1.25, Math.max(0.75, cam.scale));
      if (!cream) {
        const grad = ctx.createRadialGradient(cx0, cy0, 2, cx0, cy0, coreR * 2.2);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
        grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(cx0, cy0, coreR * 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = cream ? '#fdfbf7' : '#0b0e16';
      ctx.strokeStyle = cream ? '#0f766e' : '#2dd4bf';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx0, cy0, coreR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3PSTEM', cx0, cy0);

      // Chapter star nodes
      for (const s of subjectNodes) {
        for (const ch of s.chapters) {
          const [px, py] = worldToScreen(ch.x, ch.y, w, h);
          const rr = ch.r * Math.min(1.25, Math.max(0.72, cam.scale * 0.92));
          const isActive = ch.id === selectedChapterId || ch === hoveredNode;

          ctx.fillStyle = cream ? '#fdfbf7' : '#0e121b';
          ctx.strokeStyle = ch.errors > 0 ? '#e5a84b' : ch.color;
          ctx.lineWidth = isActive ? 2.4 : 1.4;
          ctx.beginPath(); ctx.arc(px, py, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

          if (isActive) {
            ctx.strokeStyle = ch.color;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(px, py, rr + 4, 0, Math.PI * 2); ctx.stroke();
          }

          ctx.fillStyle = ch.color;
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = cream ? '#1f1b16' : '#d6dce8';
          ctx.font = '400 11px "IBM Plex Sans Thai", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(ch.label, px, py + rr + 5);
        }
      }

      // Subject stars on top
      for (const s of subjectNodes) {
        const [sx, sy] = worldToScreen(s.x, s.y, w, h);
        const rr = s.r * Math.min(1.2, Math.max(0.76, cam.scale * 0.92));
        const isActive = s.id === selectedSubjectId || s === hoveredNode;

        ctx.fillStyle = cream ? '#fdfbf7' : '#121724';
        ctx.strokeStyle = s.color;
        ctx.lineWidth = isActive ? 2.6 : 1.8;
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
        ctx.font = '500 12px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.label, sx, sy);
      }
    }

    function hitNode(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const [wx, wy] = screenToWorld(sx, sy, rect.width, rect.height);
      for (let i = allNodes.length - 1; i >= 0; i--) {
        const n = allNodes[i];
        if (Math.hypot(wx - n.x, wy - n.y) <= n.r + 8) return { node: n, sx, sy };
      }
      return null;
    }

    let panning = false, movedDuringDrag = false, dragLast = null;
    canvas.addEventListener('pointerdown', e => {
      if (hitNode(e.clientX, e.clientY)) return;
      panning = true;
      movedDuringDrag = false;
      dragLast = [e.clientX, e.clientY];
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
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
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) {
        tooltip.hidden = false;
        tooltip.style.left = Math.min(canvas.clientWidth - 180, hit.sx + 12) + 'px';
        tooltip.style.top = Math.max(44, hit.sy - 10) + 'px';
        tooltip.textContent = `${hit.node.label} · ${hit.node.questions} โจทย์`;
      } else {
        tooltip.hidden = true;
      }
    });
    canvas.addEventListener('pointerup', () => { panning = false; });
    canvas.addEventListener('pointercancel', () => { panning = false; });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.targetScale = Math.max(0.32, Math.min(2.8, cam.targetScale * factor));
    }, { passive: false });

    canvas.addEventListener('click', e => {
      if (movedDuringDrag) return;
      const hit = hitNode(e.clientX, e.clientY);
      if (!hit) return;
      if (hit.node.kind === 'subject') focusSubject(hit.node.id);
      else focusChapter(hit.node);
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

    return {
      destroy() {
        cancelAnimationFrame(rafId);
        ac.abort();
      }
    };
  }

  host.StemGalaxy = { mount };
})(window);
