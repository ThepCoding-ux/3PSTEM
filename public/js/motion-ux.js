(function (host) {
  'use strict';

  const tiltCleanups = new WeakMap();
  const sliderCleanups = new WeakMap();

  function isReducedMotion() {
    try {
      return Boolean(host.window?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  function isCoarsePointer() {
    try {
      return Boolean(host.window?.matchMedia?.('(pointer: coarse)')?.matches);
    } catch {
      return false;
    }
  }

  function applyStaggerReveal(root, selector = '.study-feature, .study-subject, .study-showcase, .resource-card, .study-chapter-card', opts = {}) {
    if (!root || typeof root.querySelectorAll !== 'function') return [];
    const maxItems = Math.max(1, Math.min(12, Number(opts.maxItems) || 6));
    const stepMs = Math.max(20, Math.min(80, Number(opts.stepMs) || 45));
    const nodes = Array.from(root.querySelectorAll(selector));
    const reduced = isReducedMotion();
    nodes.forEach((node, idx) => {
      if (!node || !node.classList) return;
      if (reduced || idx >= maxItems) {
        node.classList.remove('ux-reveal');
        node.style?.removeProperty?.('--ux-delay');
        return;
      }
      node.style?.setProperty?.('--ux-delay', `${idx * stepMs}ms`);
      node.classList.add('ux-reveal');
    });
    return nodes;
  }

  function bindTiltCardSingle(card, maxDeg = 2.6) {
    if (!card || typeof card.addEventListener !== 'function') return () => {};
    const prev = tiltCleanups.get(card);
    if (typeof prev === 'function') prev();

    card.classList?.add('ux-tilt-card');
    if (isReducedMotion() || isCoarsePointer()) {
      const noop = () => {
        card.classList?.remove('ux-tilt-card', 'is-tilting');
        card.style?.removeProperty?.('--rx');
        card.style?.removeProperty?.('--ry');
        card.style?.removeProperty?.('--mx');
        card.style?.removeProperty?.('--my');
        tiltCleanups.delete(card);
      };
      tiltCleanups.set(card, noop);
      return noop;
    }

    let rafId = 0;
    let lastEv = null;

    const flush = () => {
      rafId = 0;
      if (!lastEv) return;
      const rect = card.getBoundingClientRect?.();
      if (!rect || !rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (lastEv.clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastEv.clientY - rect.top) / rect.height));
      const ry = ((px - 0.5) * 2 * maxDeg).toFixed(2);
      const rx = (((0.5 - py) * 2) * maxDeg).toFixed(2);
      card.style?.setProperty?.('--mx', `${(px * 100).toFixed(1)}%`);
      card.style?.setProperty?.('--my', `${(py * 100).toFixed(1)}%`);
      card.style?.setProperty?.('--rx', `${rx}deg`);
      card.style?.setProperty?.('--ry', `${ry}deg`);
      card.classList?.add('is-tilting');
    };

    const onMove = ev => {
      lastEv = ev;
      if (rafId) return;
      const raf = host.window?.requestAnimationFrame;
      if (typeof raf === 'function') rafId = raf(flush);
      else flush();
    };

    const onLeave = () => {
      lastEv = null;
      if (rafId && typeof host.window?.cancelAnimationFrame === 'function') {
        host.window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.classList?.remove('is-tilting');
      card.style?.setProperty?.('--rx', '0deg');
      card.style?.setProperty?.('--ry', '0deg');
    };

    card.addEventListener('pointermove', onMove, { passive: true });
    card.addEventListener('pointerleave', onLeave, { passive: true });
    card.addEventListener('pointercancel', onLeave, { passive: true });

    const cleanup = () => {
      if (rafId && typeof host.window?.cancelAnimationFrame === 'function') {
        host.window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.removeEventListener('pointermove', onMove);
      card.removeEventListener('pointerleave', onLeave);
      card.removeEventListener('pointercancel', onLeave);
      card.classList?.remove('is-tilting');
      card.style?.removeProperty?.('--rx');
      card.style?.removeProperty?.('--ry');
      card.style?.removeProperty?.('--mx');
      card.style?.removeProperty?.('--my');
      tiltCleanups.delete(card);
    };
    tiltCleanups.set(card, cleanup);
    return cleanup;
  }

  function bindTiltCards(root, selector = '.study-feature, .study-subject, .study-showcase', opts = {}) {
    if (!root || typeof root.querySelectorAll !== 'function') {
      return { destroy: () => {} };
    }
    const maxDeg = Number.isFinite(Number(opts.maxDeg)) ? Math.min(4, Math.max(0.5, Number(opts.maxDeg))) : 2.6;
    const cards = Array.from(root.querySelectorAll(selector));
    const cleanups = cards.map(card => bindTiltCardSingle(card, maxDeg));
    return {
      destroy() {
        for (const fn of cleanups) {
          try { fn(); } catch {}
        }
      }
    };
  }

  function bindSlidingIndicator(navEl, itemSelector = 'a, button') {
    if (!navEl || typeof navEl.querySelectorAll !== 'function') {
      return { update: () => {}, destroy: () => {} };
    }

    // Guardrail (a): clean up any prior ResizeObserver/listeners bound on this nav element
    const prev = sliderCleanups.get(navEl);
    if (typeof prev === 'function') prev();

    navEl.classList?.add('ux-sliding-rail');
    let pill = navEl.querySelector?.(':scope > .ux-sliding-pill') || navEl.querySelector?.('.ux-sliding-pill');
    if (!pill && typeof host.document?.createElement === 'function') {
      pill = host.document.createElement('span');
      pill.className = 'ux-sliding-pill';
      pill.setAttribute?.('aria-hidden', 'true');
      navEl.appendChild?.(pill);
    }

    const findActive = () => {
      const items = Array.from(navEl.querySelectorAll(itemSelector));
      return items.find(el =>
        el.getAttribute?.('aria-current') === 'page' ||
        el.getAttribute?.('aria-pressed') === 'true' ||
        el.classList?.contains?.('is-active')
      ) || null;
    };

    const update = () => {
      if (!pill) return;
      const active = findActive();
      if (!active) {
        pill.style?.setProperty?.('opacity', '0');
        return;
      }
      const hasOffset = typeof active.offsetLeft === 'number' && typeof active.offsetWidth === 'number' && active.offsetWidth > 0;
      let x = 0;
      let y = 0;
      let w = 0;
      let h = 0;
      if (hasOffset && active.offsetParent === navEl) {
        x = Math.round(active.offsetLeft);
        y = Math.round(active.offsetTop);
        w = Math.round(active.offsetWidth);
        h = Math.round(active.offsetHeight);
      } else {
        const navRect = navEl.getBoundingClientRect?.();
        const itemRect = active.getBoundingClientRect?.();
        if (!navRect || !itemRect || !itemRect.width) {
          pill.style?.setProperty?.('opacity', '0');
          return;
        }
        x = Math.round(itemRect.left - navRect.left + (navEl.scrollLeft || 0));
        y = Math.round(itemRect.top - navRect.top + (navEl.scrollTop || 0));
        w = Math.round(itemRect.width);
        h = Math.round(itemRect.height);
      }
      pill.style?.setProperty?.('--pill-x', `${x}px`);
      pill.style?.setProperty?.('--pill-y', `${y}px`);
      pill.style?.setProperty?.('--pill-w', `${w}px`);
      pill.style?.setProperty?.('--pill-h', `${h}px`);
      pill.style?.setProperty?.('opacity', '1');
    };

    const scheduleUpdate = () => {
      const raf = host.window?.requestAnimationFrame;
      if (typeof raf === 'function') raf(update);
      else update();
    };

    navEl.addEventListener?.('click', scheduleUpdate);
    host.window?.addEventListener?.('resize', scheduleUpdate, { passive: true });
    let ro = null;
    const RO = host.ResizeObserver || host.window?.ResizeObserver;
    if (typeof RO === 'function') {
      ro = new RO(() => scheduleUpdate());
      try {
        ro.observe(navEl);
        for (const child of Array.from(navEl.querySelectorAll(itemSelector))) {
          ro.observe(child);
        }
      } catch {}
    }

    let mo = null;
    const MO = host.MutationObserver || host.window?.MutationObserver;
    if (typeof MO === 'function') {
      mo = new MO(() => scheduleUpdate());
      try {
        mo.observe(navEl, {
          attributes: true,
          attributeFilter: ['aria-current', 'aria-pressed', 'class', 'hidden'],
          childList: true,
          subtree: true
        });
      } catch {}
    }

    let disposed = false;
    try {
      host.document?.fonts?.ready?.then?.(() => {
        if (!disposed) scheduleUpdate();
      });
    } catch {}

    update();

    const destroy = () => {
      disposed = true;
      navEl.removeEventListener?.('click', scheduleUpdate);
      host.window?.removeEventListener?.('resize', scheduleUpdate);
      if (ro) {
        try { ro.disconnect(); } catch {}
        ro = null;
      }
      if (mo) {
        try { mo.disconnect(); } catch {}
        mo = null;
      }
      sliderCleanups.delete(navEl);
    };
    sliderCleanups.set(navEl, destroy);
    return { update, destroy };
  }

  function triggerCelebrationBurst(anchorEl, opts = {}) {
    if (!anchorEl || isReducedMotion() || typeof host.document?.createElementNS !== 'function') return null;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = host.document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 48 48');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'ux-burst' + (opts.levelUp ? ' is-levelup' : ''));
    const rays = opts.levelUp ? 8 : 6;
    for (let i = 0; i < rays; i++) {
      const angle = (i * Math.PI * 2) / rays;
      const line = host.document.createElementNS(ns, 'line');
      line.setAttribute('x1', (24 + Math.cos(angle) * 8).toFixed(1));
      line.setAttribute('y1', (24 + Math.sin(angle) * 8).toFixed(1));
      line.setAttribute('x2', (24 + Math.cos(angle) * 20).toFixed(1));
      line.setAttribute('y2', (24 + Math.sin(angle) * 20).toFixed(1));
      svg.appendChild(line);
    }
    anchorEl.classList?.add('ux-burst-host');
    anchorEl.appendChild?.(svg);
    setTimeout(() => {
      try { svg.remove(); } catch {}
    }, 520);
    return svg;
  }

  const api = {
    isReducedMotion,
    isCoarsePointer,
    applyStaggerReveal,
    bindTiltCards,
    bindSlidingIndicator,
    triggerCelebrationBurst
  };
  host.StemMotionUX = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
