/* 3PSTEM Loading Architecture: Top Progress Bar, Spin-Wheel, Skeletons, Chunked Lists & Distance-View Viewport Mounting */
(function (host) {
  let pendingTop = 0;

  function syncTopBar() {
    const bar = typeof document !== 'undefined' ? document.getElementById('top-loader-bar') : null;
    if (!bar) return;
    bar.classList.toggle('is-loading', pendingTop > 0);
  }

  function startTop() {
    pendingTop++;
    syncTopBar();
  }

  function stopTop() {
    pendingTop = Math.max(0, pendingTop - 1);
    syncTopBar();
  }

  function setTopLoading(active) {
    pendingTop = active ? Math.max(1, pendingTop) : 0;
    syncTopBar();
  }

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  function spinner(label = 'กำลังโหลด...', { compact = false } = {}) {
    const wrap = el('div', compact ? 'stem-loader-state is-compact' : 'stem-loader-state');
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');
    const wheel = el('span', 'stem-spinner');
    wheel.setAttribute('aria-hidden', 'true');
    const txt = el('span', 'stem-loader-label', label);
    wrap.append(wheel, txt);
    return wrap;
  }

  function skeletonSidebar(groups = 3) {
    const wrap = el('div', 'stem-skeleton stem-sk-sidebar');
    wrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < groups; i++) {
      const grp = el('div', 'stem-sk-group');
      grp.append(el('div', 'stem-sk-line is-w60'), el('div', 'stem-sk-line is-w85'), el('div', 'stem-sk-line is-w70'));
      wrap.append(grp);
    }
    return wrap;
  }

  function skeletonCards(count = 4, { hero = false, label = 'กำลังโหลดข้อมูล...' } = {}) {
    const wrap = el('div', 'stem-skeleton stem-sk-wrap');
    wrap.append(spinner(label, { compact: true }));
    if (hero) {
      const hCard = el('div', 'stem-sk-hero');
      hCard.append(el('div', 'stem-sk-line is-w40'), el('div', 'stem-sk-line is-w70'), el('div', 'stem-sk-line is-w85'));
      wrap.append(hCard);
    }
    const grid = el('div', 'stem-sk-grid');
    for (let i = 0; i < count; i++) {
      const card = el('div', 'stem-sk-card');
      card.append(
        el('div', 'stem-sk-line is-w40'),
        el('div', 'stem-sk-line is-w85'),
        el('div', 'stem-sk-line is-w70')
      );
      grid.append(card);
    }
    wrap.append(grid);
    return wrap;
  }

  function skeletonList(count = 4, label = 'กำลังโหลดรายการ...') {
    const wrap = el('div', 'stem-skeleton stem-sk-list');
    wrap.append(spinner(label, { compact: true }));
    for (let i = 0; i < count; i++) {
      const row = el('div', 'stem-sk-card is-row');
      row.append(el('div', 'stem-sk-line is-w60'), el('div', 'stem-sk-line is-w85'));
      wrap.append(row);
    }
    return wrap;
  }

  function skeletonLab(title = 'กำลังเตรียมห้องทดลอง...') {
    const wrap = el('div', 'stem-skeleton stem-sk-lab');
    wrap.append(spinner(`พร้อมโหลดเมื่อเลื่อนถึง: ${title}`, { compact: false }));
    return wrap;
  }

  function errorCard(errText, onRetry, retryLabel = 'ลองโหลดอีกครั้ง') {
    const box = el('section', 'callout is-warning stem-error-card');
    box.append(el('strong', '', 'ไม่สามารถโหลดข้อมูลได้ในขณะนี้'), el('p', 'hint', errText || 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อ'));
    if (typeof onRetry === 'function') {
      const tools = el('div', 'tools');
      const btn = el('button', 'primary', retryLabel);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        btn.disabled = true;
        onRetry();
      });
      tools.append(btn);
      box.append(tools);
    }
    return box;
  }

  function observeViewport(target, { rootMargin = '240px 0px', once = true, onEnter, onVisibilityChange } = {}) {
    if (!target || typeof host.IntersectionObserver !== 'function') {
      try { onEnter?.(); } catch {}
      try { onVisibilityChange?.(true); } catch {}
      return { disconnect() {} };
    }
    let entered = false;
    const io = new host.IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target !== target) continue;
        const visible = Boolean(entry.isIntersecting || entry.intersectionRatio > 0);
        if (visible && !entered) {
          entered = true;
          try { onEnter?.(); } catch {}
          if (once && !onVisibilityChange) {
            io.disconnect();
            return;
          }
        }
        try { onVisibilityChange?.(visible); } catch {}
      }
    }, { rootMargin });
    io.observe(target);
    return {
      disconnect() {
        io.disconnect();
      }
    };
  }

  function mountChunkedList(container, items, renderItem, {
    initial = 10,
    step = 10,
    emptyText = '',
    autoLoad = true,
    buttonLabel = remaining => `แสดงเพิ่ม (อีก ${remaining.toLocaleString('th-TH')} รายการ)`
  } = {}) {
    const list = Array.isArray(items) ? items : [];
    container.replaceChildren();
    if (!list.length) {
      if (emptyText) container.append(el('p', 'hint', emptyText));
      return { destroy() {} };
    }

    let rendered = 0;
    const footer = el('div', 'stem-chunk-footer');
    let observer = null;

    function appendNext(count) {
      const end = Math.min(list.length, rendered + count);
      if (end <= rendered) return;
      const frag = document.createDocumentFragment();
      for (let i = rendered; i < end; i++) {
        const node = renderItem(list[i], i, list.length);
        if (node) frag.append(node);
      }
      rendered = end;
      if (footer.parentNode === container) container.insertBefore(frag, footer);
      else container.append(frag);

      const remaining = list.length - rendered;
      if (remaining <= 0) {
        observer?.disconnect?.();
        footer.remove();
      } else {
        const btn = footer.querySelector('button');
        if (btn) btn.textContent = buttonLabel(remaining);
      }
    }

    if (list.length > initial) {
      const btn = el('button', 'chip-btn stem-chunk-btn', buttonLabel(list.length - initial));
      btn.type = 'button';
      btn.addEventListener('click', () => appendNext(step));
      footer.append(btn);
      container.append(footer);
      appendNext(initial);
      if (autoLoad) {
        observer = observeViewport(footer, {
          rootMargin: '280px 0px',
          once: false,
          onVisibilityChange: visible => {
            if (visible && rendered < list.length) appendNext(step);
          }
        });
      }
    } else {
      appendNext(list.length);
    }

    return {
      destroy() {
        observer?.disconnect?.();
      }
    };
  }

  const loadedScripts = new Map();
  function loadScript(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => {
        loadedScripts.delete(src);
        reject(new Error('CHUNK_LOAD_FAILED'));
      };
      document.head.append(s);
    });
    loadedScripts.set(src, p);
    return p;
  }

  host.StemLoader = {
    startTop,
    stopTop,
    setTopLoading,
    spinner,
    skeletonSidebar,
    skeletonCards,
    skeletonList,
    skeletonLab,
    errorCard,
    observeViewport,
    mountChunkedList,
    loadScript
  };
})(window);
