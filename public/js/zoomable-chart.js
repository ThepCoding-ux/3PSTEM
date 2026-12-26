(function (host) {
  'use strict';
  // High-Res Zoomable Chart Viewer (0 CDN, Zero-Emoji, Zero innerHTML)

  const MIN_SCALE = 0.5;
  const MAX_SCALE = 8;

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function clampScale(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 1;
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, n));
  }

  function computeFitScale(imgW, imgH, viewW, viewH) {
    if (!imgW || !imgH || !viewW || !viewH) return 1;
    return clampScale(Math.min(viewW / imgW, viewH / imgH));
  }

  function zoomAroundPoint(state, point, nextScaleRaw) {
    const prevScale = clampScale(state?.scale || 1);
    const nextScale = clampScale(nextScaleRaw);
    const ratio = nextScale / prevScale;
    const px = Number(point?.x) || 0;
    const py = Number(point?.y) || 0;
    const tx = px - (px - (Number(state?.tx) || 0)) * ratio;
    const ty = py - (py - (Number(state?.ty) || 0)) * ratio;
    return { scale: nextScale, tx, ty };
  }

  function mount(container, item = {}, options = {}) {
    if (!container) return null;
    const imgUrl = item.asset_path ? '/bff/assets/' + item.asset_path : (item.url || '');

    let state = { scale: 1, tx: 0, ty: 0 };
    const wrap = el('section', '', 'zc-shell');
    const bar = el('div', '', 'zc-toolbar');
    const zoomOutBtn = el('button', 'ซูมออก (-)', 'btn-quiet'); zoomOutBtn.type = 'button';
    const zoomInBtn = el('button', 'ซูมเข้า (+)', 'btn-quiet'); zoomInBtn.type = 'button';
    const fitBtn = el('button', 'พอดีจอ', 'btn-quiet'); fitBtn.type = 'button';
    const resetBtn = el('button', '100%', 'btn-quiet'); resetBtn.type = 'button';
    const scaleTag = el('span', '100%', 'pill-tag is-subtle');
    bar.append(zoomOutBtn, zoomInBtn, fitBtn, resetBtn, scaleTag);
    if (!options.inline) {
      const fsBtn = el('button', 'เต็มจอ', 'btn-quiet'); fsBtn.type = 'button';
      fsBtn.addEventListener('click', () => openFullscreen(item));
      bar.appendChild(fsBtn);
    }

    const viewport = el('div', '', 'zc-viewport');
    viewport.setAttribute('aria-label', item.title || 'Zoomable Chart');
    const img = document.createElement('img');
    img.className = 'zc-img';
    img.alt = item.title || 'High-res chart';
    img.draggable = false;
    img.src = imgUrl;
    viewport.appendChild(img);

    const status = el('p', 'ใช้ล้อเมาส์หรือจีบ 2 นิ้วเพื่อซูม · ลากเพื่อเลื่อนแผนผัง', 'hint zc-hint');
    wrap.append(bar, viewport, status);
    container.replaceChildren(wrap);

    function apply() {
      img.style.transform = `translate(${state.tx}px, ${state.ty}px) scale(${state.scale})`;
      scaleTag.textContent = `${Math.round(state.scale * 100)}%`;
    }

    function fitToView() {
      const vr = viewport.getBoundingClientRect();
      const s = computeFitScale(img.naturalWidth || vr.width, img.naturalHeight || vr.height, vr.width || 640, vr.height || 420);
      state = { scale: s, tx: 0, ty: 0 };
      apply();
    }

    img.addEventListener('load', () => {
      if (img.naturalWidth > (viewport.clientWidth || 640)) fitToView();
      else apply();
    });

    zoomInBtn.addEventListener('click', () => {
      const r = viewport.getBoundingClientRect();
      state = zoomAroundPoint(state, { x: r.width / 2, y: r.height / 2 }, state.scale * 1.25);
      apply();
    });
    zoomOutBtn.addEventListener('click', () => {
      const r = viewport.getBoundingClientRect();
      state = zoomAroundPoint(state, { x: r.width / 2, y: r.height / 2 }, state.scale / 1.25);
      apply();
    });
    fitBtn.addEventListener('click', fitToView);
    resetBtn.addEventListener('click', () => { state = { scale: 1, tx: 0, ty: 0 }; apply(); });

    viewport.addEventListener('wheel', ev => {
      ev.preventDefault();
      const r = viewport.getBoundingClientRect();
      const pt = { x: ev.clientX - r.left, y: ev.clientY - r.top };
      const factor = ev.deltaY < 0 ? 1.18 : 1 / 1.18;
      state = zoomAroundPoint(state, pt, state.scale * factor);
      apply();
    }, { passive: false });

    const pointers = new Map();
    let lastPinchDist = 0;
    viewport.addEventListener('pointerdown', ev => {
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try { if (Number.isFinite(ev.pointerId)) viewport.setPointerCapture?.(ev.pointerId); } catch {}
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      }
    });
    viewport.addEventListener('pointermove', ev => {
      if (!pointers.has(ev.pointerId)) return;
      const prev = pointers.get(ev.pointerId);
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (pointers.size === 1) {
        state = { ...state, tx: state.tx + (ev.clientX - prev.x), ty: state.ty + (ev.clientY - prev.y) };
        apply();
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (lastPinchDist > 10 && dist > 10) {
          const r = viewport.getBoundingClientRect();
          const mid = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
          state = zoomAroundPoint(state, mid, state.scale * (dist / lastPinchDist));
          apply();
        }
        lastPinchDist = dist;
      }
    });
    const endPtr = ev => {
      pointers.delete(ev.pointerId);
      if (pointers.size < 2) lastPinchDist = 0;
      try { if (Number.isFinite(ev.pointerId)) viewport.releasePointerCapture?.(ev.pointerId); } catch {}
    };
    viewport.addEventListener('pointerup', endPtr);
    viewport.addEventListener('pointercancel', endPtr);

    apply();
    return {
      dispose() { pointers.clear(); },
      getState: () => ({ ...state })
    };
  }

  function openFullscreen(item) {
    const dialog = document.createElement('dialog');
    dialog.className = 'hub-dialog is-fullscreen';
    const head = el('div', '', 'dialog-title');
    head.append(el('h2', item?.title || 'แผนผังภาพขยายได้'));
    const closeBtn = el('button', 'ปิด', 'btn-quiet');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => dialog.close());
    head.append(closeBtn);
    const body = el('div', '', 'zc-fullscreen-body');
    const inst = mount(body, item, { inline: true });
    dialog.append(head, body);
    document.body.append(dialog);
    dialog.addEventListener('close', () => { inst?.dispose(); dialog.remove(); }, { once: true });
    dialog.showModal();
  }

  const api = { clampScale, computeFitScale, zoomAroundPoint, mount, openFullscreen };
  host.StemZoomableChart = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
