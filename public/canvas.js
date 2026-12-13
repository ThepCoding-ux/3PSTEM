(function (host) {
  const W = 1000;
  const H = 640;

  const CANVAS_PRESETS = Object.freeze([
    'blank',
    'lined',
    'dot',
    'grid',
    'coordinate_plane',
    'geometry_board',
    'circuit_sim',
    'fbd_physics',
    'chem_sketch',
    'pathway_canvas',
    'diagram_overlay'
  ]);

  function drawPresetPaper(board, paper) {
    board.save();
    board.fillStyle = '#ffffff';
    board.fillRect(0, 0, W, H);
    board.lineWidth = 1;

    if (paper === 'lined') {
      board.strokeStyle = '#dbe4ea';
      board.beginPath();
      for (let y = 56; y < H; y += 36) { board.moveTo(0, y); board.lineTo(W, y); }
      board.stroke();
      board.strokeStyle = '#ebbcbc';
      board.beginPath(); board.moveTo(86, 0); board.lineTo(86, H); board.stroke();
    } else if (paper === 'dot') {
      board.fillStyle = '#b9c3cb';
      for (let x = 25; x < W; x += 25) {
        for (let y = 25; y < H; y += 25) board.fillRect(x - 0.8, y - 0.8, 1.8, 1.8);
      }
    } else if (paper === 'grid' || paper === 'diagram_overlay') {
      board.strokeStyle = '#e8eef2';
      board.beginPath();
      for (let x = 0; x <= W; x += 25) { board.moveTo(x, 0); board.lineTo(x, H); }
      for (let y = 0; y <= H; y += 25) { board.moveTo(0, y); board.lineTo(W, y); }
      board.stroke();
      if (paper === 'grid') {
        board.strokeStyle = '#cfd9e2';
        board.beginPath();
        for (let x = 0; x <= W; x += 100) { board.moveTo(x, 0); board.lineTo(x, H); }
        for (let y = 0; y <= H; y += 100) { board.moveTo(0, y); board.lineTo(W, y); }
        board.stroke();
      }
    } else if (paper === 'coordinate_plane') {
      board.strokeStyle = '#edf2f7';
      board.beginPath();
      for (let x = 0; x <= W; x += 25) { board.moveTo(x, 0); board.lineTo(x, H); }
      for (let y = 0; y <= H; y += 25) { board.moveTo(0, y); board.lineTo(W, y); }
      board.stroke();

      const cx = 500, cy = 320;
      board.strokeStyle = '#475569';
      board.lineWidth = 1.6;
      board.beginPath();
      board.moveTo(20, cy); board.lineTo(W - 20, cy);
      board.moveTo(cx, 20); board.lineTo(cx, H - 20);
      // Arrowheads
      board.moveTo(W - 30, cy - 6); board.lineTo(W - 20, cy); board.lineTo(W - 30, cy + 6);
      board.moveTo(cx - 6, 30); board.lineTo(cx, 20); board.lineTo(cx + 6, 30);
      board.stroke();

      board.fillStyle = '#64748b';
      board.font = '12px monospace';
      board.fillText('x', W - 26, cy + 18);
      board.fillText('y', cx + 12, 28);
      for (let dx = -9; dx <= 9; dx++) {
        if (dx === 0) continue;
        const px = cx + dx * 50;
        board.beginPath(); board.moveTo(px, cy - 4); board.lineTo(px, cy + 4); board.stroke();
        board.fillText(String(dx), px - 6, cy + 16);
      }
      for (let dy = -5; dy <= 5; dy++) {
        if (dy === 0) continue;
        const py = cy - dy * 50;
        board.beginPath(); board.moveTo(cx - 4, py); board.lineTo(cx + 4, py); board.stroke();
        board.fillText(String(dy), cx + 8, py + 4);
      }
    } else if (paper === 'geometry_board') {
      board.strokeStyle = '#e5ecef';
      board.beginPath();
      for (let x = 0; x <= W; x += 40) { board.moveTo(x, 0); board.lineTo(x, H); }
      for (let y = 0; y <= H; y += 40) { board.moveTo(0, y); board.lineTo(W, y); }
      board.stroke();
      board.strokeStyle = '#cbd5e1';
      board.setLineDash([4, 4]);
      board.beginPath(); board.arc(500, 320, 180, 0, Math.PI * 2); board.stroke();
      board.beginPath(); board.moveTo(220, 320); board.lineTo(780, 320); board.moveTo(500, 80); board.lineTo(500, 560); board.stroke();
      board.setLineDash([]);
    } else if (paper === 'circuit_sim') {
      board.fillStyle = '#94a3b8';
      for (let x = 50; x <= W - 50; x += 50) {
        for (let y = 50; y <= H - 50; y += 50) {
          board.beginPath(); board.arc(x, y, 2, 0, Math.PI * 2); board.fill();
        }
      }
      board.strokeStyle = '#cbd5e1';
      board.setLineDash([6, 4]);
      board.beginPath(); board.moveTo(50, 75); board.lineTo(W - 50, 75); board.moveTo(50, H - 75); board.lineTo(W - 50, H - 75); board.stroke();
      board.setLineDash([]);
      board.fillStyle = '#64748b';
      board.font = '12px monospace';
      board.fillText('+V rail', 56, 66);
      board.fillText('GND rail', 56, H - 82);
    } else if (paper === 'fbd_physics') {
      const cx = 500, cy = 320;
      board.strokeStyle = '#e2e8f0';
      board.beginPath();
      for (let a = 0; a < 360; a += 30) {
        const rad = (a * Math.PI) / 180;
        board.moveTo(cx, cy);
        board.lineTo(cx + Math.cos(rad) * 260, cy + Math.sin(rad) * 260);
      }
      board.stroke();
      board.strokeStyle = '#94a3b8';
      board.setLineDash([5, 5]);
      board.beginPath(); board.arc(cx, cy, 180, 0, Math.PI * 2); board.stroke();
      board.strokeRect(cx - 28, cy - 28, 56, 56);
      board.setLineDash([]);
      board.fillStyle = '#475569';
      board.beginPath(); board.arc(cx, cy, 3.5, 0, Math.PI * 2); board.fill();
    } else if (paper === 'chem_sketch') {
      const r = 34;
      const dx = r * Math.sqrt(3);
      const dy = r * 1.5;
      board.strokeStyle = '#e6ece8';
      board.beginPath();
      for (let row = 0; row * dy < H + r; row++) {
        for (let col = 0; col * dx < W + r; col++) {
          const hx = col * dx + (row % 2 ? dx / 2 : 0);
          const hy = row * dy;
          for (let k = 0; k < 6; k++) {
            const ang = ((60 * k - 30) * Math.PI) / 180;
            const px = hx + r * Math.cos(ang), py = hy + r * Math.sin(ang);
            if (k === 0) board.moveTo(px, py); else board.lineTo(px, py);
          }
          board.closePath();
        }
      }
      board.stroke();
    } else if (paper === 'pathway_canvas') {
      board.strokeStyle = '#cbd5e1';
      board.setLineDash([6, 6]);
      board.beginPath();
      board.moveTo(333, 24); board.lineTo(333, H - 24);
      board.moveTo(666, 24); board.lineTo(666, H - 24);
      board.stroke();
      board.setLineDash([]);
      board.fillStyle = '#64748b';
      board.font = '13px sans-serif';
      board.fillText('1. Trigger / Input', 100, 38);
      board.fillText('2. Pathway / Relay', 435, 38);
      board.fillText('3. Response / Output', 765, 38);
    }
    board.restore();
  }

  function create(canvas, background, change) {
    const draft = document.createElement('canvas');
    draft.width = W; draft.height = H;
    const board = canvas.getContext('2d');
    const ink = draft.getContext('2d');
    const image = new Image();
    image.decoding = 'async';
    if (background) image.src = background;

    let commands = [], undone = [], active = null;
    const settings = {
      tool: 'pen',
      color: '#163a55',
      width: 4,
      paper: 'blank',
      snapGrid: false,
      penOnly: false
    };

    const fit = () => {
      if (!image.complete || !image.naturalWidth) return;
      const scale = Math.min(W / image.naturalWidth, H / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      board.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);
    };

    const snapCoord = ([x, y]) => {
      if (!settings.snapGrid) return [x, y];
      return [Math.round(x / 25) * 25, Math.round(y / 25) * 25];
    };

    function drawCommand(ctx, item) {
      const { points, tool, color, width, text } = item;
      ctx.save();
      if (tool === 'text') {
        ctx.fillStyle = color;
        ctx.font = `500 ${Math.max(16, width * 5)}px "IBM Plex Sans Thai", sans-serif`;
        ctx.fillText(String(text || ''), points[0][0], points[0][1]);
        ctx.restore();
        return;
      }

      const first = points[0], last = points.at(-1);
      ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      if (tool === 'highlighter') ctx.globalAlpha = 0.28;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = tool === 'eraser' ? width * 4 : (tool === 'highlighter' ? width * 4.5 : (item.pressure ? Math.max(1.5, width * (0.4 + item.pressure * 0.9)) : width));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (tool === 'rect') {
        ctx.strokeRect(first[0], first[1], last[0] - first[0], last[1] - first[1]);
        ctx.restore();
        return;
      }
      if (tool === 'circle') {
        const rx = (last[0] - first[0]) / 2;
        const ry = (last[1] - first[1]) / 2;
        ctx.beginPath();
        ctx.ellipse(first[0] + rx, first[1] + ry, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return;
      }

      ctx.beginPath();
      ctx.moveTo(first[0], first[1]);
      if (tool === 'line' || tool === 'arrow') ctx.lineTo(last[0], last[1]);
      else if (points.length === 1) ctx.lineTo(first[0] + 0.1, first[1]);
      else for (const p of points.slice(1)) ctx.lineTo(p[0], p[1]);
      ctx.stroke();

      if (tool === 'arrow') {
        const angle = Math.atan2(last[1] - first[1], last[0] - first[0]), floor = Math.max(12, width * 4);
        ctx.beginPath();
        ctx.moveTo(last[0] - floor * Math.cos(angle - 0.52), last[1] - floor * Math.sin(angle - 0.52));
        ctx.lineTo(last[0], last[1]);
        ctx.lineTo(last[0] - floor * Math.cos(angle + 0.52), last[1] - floor * Math.sin(angle + 0.52));
        ctx.stroke();
      }
      ctx.restore();
    }

    function refresh() {
      board.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      drawPresetPaper(board, settings.paper);
      if (background) fit();
      ink.clearRect(0, 0, W, H);
      for (const item of commands) {
        if (item.tool === 'clear') ink.clearRect(0, 0, W, H);
        else drawCommand(ink, item);
      }
      if (active) drawCommand(ink, active);
      board.drawImage(draft, 0, 0);
    }

    function resize() {
      const ratio = Math.min(3, Math.max(1, host.devicePixelRatio || 1));
      canvas.width = Math.round(W * ratio);
      canvas.height = Math.round(H * ratio);
      refresh();
    }

    const coordinates = e => {
      const rect = canvas.getBoundingClientRect();
      return [(e.clientX - rect.left) * W / rect.width, (e.clientY - rect.top) * H / rect.height];
    };
    const nudge = () => change?.({ undo: !!commands.length, redo: !!undone.length });

    let penLast = 0;
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'pen') penLast = Date.now();
      if (active || !e.isPrimary || e.button !== 0) return;
      if (settings.penOnly && e.pointerType === 'touch') return;
      if (e.pointerType === 'touch' && Date.now() - penLast < 900) return;
      e.preventDefault();
      const pt = coordinates(e);

      if (settings.tool === 'text') {
        const label = window.prompt('พิมพ์ข้อความ / สูตร / ป้ายกำกับ');
        if (label && label.trim()) {
          commands.push({ tool: 'text', color: settings.color, width: settings.width, text: label.trim().slice(0, 80), points: [pt] });
          undone = [];
          refresh();
          nudge();
        }
        return;
      }

      const startPt = ['line', 'arrow', 'rect', 'circle'].includes(settings.tool) ? snapCoord(pt) : pt;
      canvas.setPointerCapture(e.pointerId);
      active = {
        ...settings,
        id: e.pointerId,
        pressure: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0,
        points: [startPt]
      };
      refresh();
    });

    canvas.addEventListener('pointermove', e => {
      if (!active || active.id !== e.pointerId) return;
      if (['line', 'arrow', 'rect', 'circle'].includes(active.tool)) {
        active.points = [active.points[0], snapCoord(coordinates(e))];
      } else {
        for (const sample of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) {
          if (active.points.length < 5000) active.points.push(coordinates(sample));
        }
      }
      refresh();
    });

    const end = (e, canceled) => {
      if (!active || active.id !== e.pointerId) return;
      if (!canceled) {
        if (['line', 'arrow', 'rect', 'circle'].includes(active.tool)) {
          active.points = [active.points[0], snapCoord(coordinates(e))];
        } else if (active.points.length < 5000) {
          active.points.push(coordinates(e));
        }
        commands.push(active);
        undone = [];
      }
      active = null;
      refresh();
      nudge();
    };

    canvas.addEventListener('pointerup', e => end(e, false));
    canvas.addEventListener('pointercancel', e => end(e, true));
    canvas.addEventListener('lostpointercapture', e => { if (active?.id === e.pointerId) { active = null; refresh(); } });
    image.onload = refresh;
    resize();
    nudge();

    const hasInk = () => commands.slice(commands.findLastIndex(item => item.tool === 'clear') + 1).some(item => item.tool !== 'eraser');

    async function toDataURL() {
      if (background) {
        try { await image.decode(); } catch { throw new Error('QUESTION_FIGURE_UNAVAILABLE'); }
      }
      refresh();
      return canvas.toDataURL('image/png');
    }

    function exportTelemetry() {
      const visibleCmds = commands.slice(commands.findLastIndex(item => item.tool === 'clear') + 1);
      const texts = visibleCmds.filter(c => c.tool === 'text').map(c => c.text);
      const shapes = visibleCmds.filter(c => c.tool !== 'eraser').map(c => c.tool);
      return {
        kind: 'smart_canvas',
        paper: settings.paper,
        stroke_count: shapes.length,
        tools_used: [...new Set(shapes)],
        labels: texts
      };
    }

    return {
      settings,
      refresh,
      undo() { if (commands.length) undone.push(commands.pop()); refresh(); nudge(); },
      redo() { if (undone.length) commands.push(undone.pop()); refresh(); nudge(); },
      clear() { if (commands.length) commands.push({ tool: 'clear' }); undone = []; refresh(); nudge(); },
      hasInk,
      toDataURL,
      exportTelemetry,
      async png() {
        if (background) {
          try { await image.decode(); } catch { throw new Error('QUESTION_FIGURE_UNAVAILABLE'); }
        }
        refresh();
        return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('CANVAS_EXPORT_FAILED')), 'image/png'));
      }
    };
  }

  host.StemCanvas = { create, CANVAS_PRESETS };
})(window);
