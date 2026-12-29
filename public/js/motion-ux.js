(function (host) {
  'use strict';

  const tiltCleanups = new WeakMap();
  const sliderCleanups = new WeakMap();
  const activeAnimations = new Set();
  let activeViewTransition = null;
  let reducedMotionMedia = null;

  const EASE = {
    arrive: 'cubic-bezier(.16, 1, .3, 1)',
    depart: 'cubic-bezier(.4, 0, 1, 1)',
    move: 'cubic-bezier(.22, .68, .2, 1)',
    spring: 'cubic-bezier(.2, .85, .3, 1.12)',
    numeric: 'cubic-bezier(.2, .65, .22, 1)'
  };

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

  function trackAnimation(anim) {
    if (!anim) return anim;
    activeAnimations.add(anim);
    const done = () => activeAnimations.delete(anim);
    try {
      anim.addEventListener?.('finish', done, { once: true });
      anim.addEventListener?.('cancel', done, { once: true });
      anim.finished?.then?.(done, done);
    } catch {}
    return anim;
  }

  function cancelAllAnimations() {
    if (activeViewTransition) {
      try { activeViewTransition.skipTransition?.(); } catch {}
      activeViewTransition = null;
    }
    for (const anim of [...activeAnimations]) {
      try { anim.cancel?.(); } catch {}
      activeAnimations.delete(anim);
    }
  }

  // Dual Reduced-Motion Guard: JS live subscription to prefers-reduced-motion changes
  try {
    reducedMotionMedia = host.window?.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
    if (reducedMotionMedia && typeof reducedMotionMedia.addEventListener === 'function') {
      reducedMotionMedia.addEventListener('change', ev => {
        if (ev?.matches) cancelAllAnimations();
      });
    }
  } catch {}

  function safeAnimate(el, keyframes, opts) {
    if (!el || typeof el.animate !== 'function' || isReducedMotion()) return null;
    try {
      return trackAnimation(el.animate(keyframes, opts));
    } catch {
      return null;
    }
  }

  function applyStaggerReveal(root, selector = '.study-feature, .study-subject, .study-showcase, .resource-card, .study-chapter-card', opts = {}) {
    if (!root || typeof root.querySelectorAll !== 'function') return [];
    const maxItems = Math.max(1, Math.min(12, Number(opts.maxItems) || 4));
    const stepMs = Math.max(16, Math.min(40, Number(opts.stepMs) || 28));
    const maxDelayMs = Number.isFinite(Number(opts.maxDelayMs)) ? Number(opts.maxDelayMs) : 84;
    const nodes = Array.from(root.querySelectorAll(selector));
    const reduced = isReducedMotion();
    nodes.forEach((node, idx) => {
      if (!node || !node.classList) return;
      if (reduced || idx >= maxItems) {
        node.classList.remove('ux-reveal');
        node.style?.removeProperty?.('--ux-delay');
        return;
      }
      const delay = Math.min(maxDelayMs, idx * stepMs);
      node.style?.setProperty?.('--ux-delay', `${delay}ms`);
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

  // 1. Main Navigation: Indexed Shelves (View Transitions API + WAAPI fallback)
  async function transitionRoute(contentEl, renderFn, opts = {}) {
    const isRouteChange = opts.isRouteChange !== false;
    if (!contentEl || typeof renderFn !== 'function') return;
    if (!isRouteChange || isReducedMotion()) {
      await renderFn();
      return;
    }

    const doc = host.document;
    if (opts.useViewTransition !== false && typeof doc?.startViewTransition === 'function') {
      try {
        activeViewTransition?.skipTransition?.();
        const vt = doc.startViewTransition(async () => { await renderFn(); });
        activeViewTransition = vt;
        await vt.finished.catch(() => {});
        if (activeViewTransition === vt) activeViewTransition = null;
        return;
      } catch {
        activeViewTransition = null;
      }
    }

    // WAAPI Indexed Shelves fallback: X 0 -> -12px (160ms) out, X 24px -> 0 (320ms) in
    const outAnim = safeAnimate(contentEl, [
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      { opacity: 0, transform: 'translate3d(-12px, 0, 0)' }
    ], { duration: 160, easing: EASE.depart, fill: 'none' });
    if (outAnim?.finished) {
      await outAnim.finished.catch(() => {});
    }
    await renderFn();
    safeAnimate(contentEl, [
      { opacity: 0, transform: 'translate3d(24px, 0, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' }
    ], { duration: 320, easing: EASE.arrive, fill: 'none' });
  }

  // 2. Lab Studio: Specimen to Instrument (Signature FLIP Expansion + Guardrail a cancellation)
  function expandLabSpecimen({
    sourceEl = null,
    title = 'Interactive Lab',
    subtitle = '',
    posterFactory = null,
    mountContent = null,
    onDispose = null,
    mountDelayMs = 520
  } = {}) {
    const doc = host.document;
    if (!doc || typeof doc.createElement !== 'function') return { close: () => {} };

    const firstRect = sourceEl?.getBoundingClientRect?.() || null;
    const dialog = doc.createElement('dialog');
    dialog.className = 'kl-flip-dialog';
    dialog.setAttribute('aria-label', title);

    const head = doc.createElement('header');
    head.className = 'kl-flip-head';
    const copy = doc.createElement('div');
    copy.className = 'kl-flip-head-copy';
    const h2 = doc.createElement('h2');
    h2.textContent = title;
    copy.append(h2);
    if (subtitle) {
      const sub = doc.createElement('small');
      sub.className = 'hint';
      sub.textContent = subtitle;
      copy.append(sub);
    }
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-quiet';
    closeBtn.textContent = 'ปิด';
    head.append(copy, closeBtn);

    const body = doc.createElement('div');
    body.className = 'kl-flip-body';

    const poster = typeof posterFactory === 'function' ? posterFactory() : (() => {
      const p = doc.createElement('div');
      p.className = 'kl-poster';
      const badge = doc.createElement('span');
      badge.className = 'kl-poster-badge';
      badge.textContent = 'KINETIC LAB STAGE';
      const pTitle = doc.createElement('strong');
      pTitle.textContent = title;
      const pHint = doc.createElement('span');
      pHint.className = 'hint';
      pHint.textContent = 'กำลังเตรียมเครื่องมือจำลอง 3 มิติ…';
      p.append(badge, pTitle, pHint);
      return p;
    })();

    const stageHost = doc.createElement('div');
    stageHost.className = 'kl-stage-host';
    stageHost.hidden = true;
    body.append(poster, stageHost);
    dialog.append(head, body);
    (doc.body || doc.documentElement)?.appendChild?.(dialog);

    let cancelled = false;
    let disposed = false;
    let closing = false;
    let mountTimer = null;
    let activeFlipAnim = null;
    let mountedInstance = null;

    const runDisposeOnce = () => {
      if (disposed) return;
      disposed = true;
      cancelled = true;
      if (mountTimer) {
        clearTimeout(mountTimer);
        mountTimer = null;
      }
      if (activeFlipAnim) {
        try { activeFlipAnim.cancel?.(); } catch {}
        activeFlipAnim = null;
      }
      try { mountedInstance?.dispose?.(); } catch {}
      mountedInstance = null;
      try { onDispose?.(); } catch {}
    };

    const finishClose = () => {
      runDisposeOnce();
      try { if (dialog.open) dialog.close(); } catch {}
      try { dialog.remove?.(); } catch {}
      try { sourceEl?.focus?.(); } catch {}
    };

    const closeWithReverseFlip = () => {
      if (closing) return;
      closing = true;
      // Always dispose heavy WebGL/Sandbox BEFORE reverse FLIP
      runDisposeOnce();
      stageHost.hidden = true;
      poster.hidden = false;
      poster.classList?.remove?.('is-ready');

      const targetRect = sourceEl?.isConnected !== false ? sourceEl?.getBoundingClientRect?.() : null;
      const curRect = dialog.getBoundingClientRect?.();
      if (!isReducedMotion() && targetRect && curRect && curRect.width > 0 && curRect.height > 0 && targetRect.width > 0) {
        const dx = targetRect.left - curRect.left;
        const dy = targetRect.top - curRect.top;
        const sx = Math.max(0.12, targetRect.width / curRect.width);
        const sy = Math.max(0.12, targetRect.height / curRect.height);
        dialog.style.transformOrigin = '0 0';
        const rev = safeAnimate(dialog, [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', opacity: 1 },
          { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, opacity: 0.25 }
        ], { duration: 280, easing: EASE.depart, fill: 'forwards' });
        if (rev?.finished) {
          rev.finished.then(finishClose, finishClose);
          return;
        }
      }
      finishClose();
    };

    closeBtn.addEventListener('click', closeWithReverseFlip);
    dialog.addEventListener('cancel', ev => {
      ev?.preventDefault?.();
      closeWithReverseFlip();
    });
    dialog.addEventListener('close', () => {
      // Guardrail (a): ensure direct dialog.close() (e.g. Escape or test) cancels mount & disposes cleanly
      runDisposeOnce();
      try { dialog.remove?.(); } catch {}
      try { sourceEl?.focus?.(); } catch {}
    }, { once: true });

    dialog.showModal?.();
    try { closeBtn.focus?.(); } catch {}

    const doMount = () => {
      mountTimer = null;
      // Guardrail (a): abort if dialog was closed or detached mid-FLIP
      if (cancelled || !dialog.open || dialog.isConnected === false) return;
      stageHost.hidden = false;
      try {
        mountedInstance = typeof mountContent === 'function' ? mountContent(stageHost) : null;
      } catch {}
      poster.classList?.add?.('is-ready');
      poster.hidden = true;
    };

    const reduced = isReducedMotion();
    const lastRect = dialog.getBoundingClientRect?.();
    if (!reduced && firstRect && lastRect && lastRect.width > 0 && lastRect.height > 0 && firstRect.width > 0) {
      const dx = firstRect.left - lastRect.left;
      const dy = firstRect.top - lastRect.top;
      const sx = Math.max(0.12, firstRect.width / lastRect.width);
      const sy = Math.max(0.12, firstRect.height / lastRect.height);
      dialog.style.transformOrigin = '0 0';
      activeFlipAnim = safeAnimate(dialog, [
        { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, opacity: 0.72 },
        { transform: 'translate3d(0, 0, 0) scale(1, 1)', opacity: 1 }
      ], { duration: 460, easing: EASE.move, fill: 'none' });
      const delay = Math.max(0, Number(mountDelayMs) || 520);
      mountTimer = setTimeout(doMount, delay);
    } else {
      doMount();
    }

    return { dialog, stageHost, close: closeWithReverseFlip };
  }

  // 3. Statistics: Scientific Instrument Readout (Digit Reel)
  function animateDigitReel(hostEl, rawValue, opts = {}) {
    if (!hostEl || typeof host.document?.createElement !== 'function') return;
    const suffix = opts.suffix || '';
    const formatted = typeof rawValue === 'number' && Number.isFinite(rawValue)
      ? rawValue.toLocaleString(opts.locale || 'en-US') + suffix
      : String(rawValue ?? '') + suffix;

    hostEl.setAttribute('aria-label', formatted);
    if (hostEl.dataset?.klValue === formatted) return;
    if (hostEl.dataset) hostEl.dataset.klValue = formatted;

    if (isReducedMotion()) {
      hostEl.textContent = formatted;
      return;
    }

    const doc = host.document;
    const wrap = doc.createElement('span');
    wrap.className = 'kl-reel';
    wrap.setAttribute('aria-hidden', 'true');

    let digitIdx = 0;
    for (const ch of formatted) {
      if (/[0-9]/.test(ch)) {
        const targetDigit = Number(ch);
        const col = doc.createElement('span');
        col.className = 'kl-reel-col';
        const track = doc.createElement('span');
        track.className = 'kl-reel-track';
        for (let d = 0; d <= targetDigit; d++) {
          const cell = doc.createElement('span');
          cell.className = 'kl-reel-digit';
          cell.textContent = String(d);
          track.appendChild(cell);
        }
        col.appendChild(track);
        wrap.appendChild(col);
        const delay = Math.min(72, digitIdx * 12);
        const pct = targetDigit > 0 ? -(targetDigit / (targetDigit + 1)) * 100 : 0;
        safeAnimate(track, [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: `translate3d(0, ${pct.toFixed(3)}%, 0)` }
        ], { duration: 520, delay, easing: EASE.numeric, fill: 'forwards' });
        digitIdx++;
      } else {
        const sep = doc.createElement('span');
        sep.className = 'kl-reel-sep';
        sep.textContent = ch;
        wrap.appendChild(sep);
      }
    }
    hostEl.replaceChildren(wrap);
  }

  // 4. Focus Runner: Meaningful Feedback & Solution Lab Unlock
  function playAnswerFeedback(el, outcome) {
    if (!el || isReducedMotion()) return null;
    if (outcome === 'correct') {
      return safeAnimate(el, [
        { transform: 'scale(0.65)', opacity: 0.7 },
        { transform: 'scale(1.1)', opacity: 1, offset: 0.65 },
        { transform: 'scale(1)', opacity: 1 }
      ], { duration: 240, easing: EASE.spring });
    }
    if (outcome === 'wrong' || outcome === 'incorrect') {
      return safeAnimate(el, [
        { transform: 'translate3d(0, 0, 0)' },
        { transform: 'translate3d(-4px, 0, 0)', offset: 0.25 },
        { transform: 'translate3d(3px, 0, 0)', offset: 0.55 },
        { transform: 'translate3d(-2px, 0, 0)', offset: 0.8 },
        { transform: 'translate3d(0, 0, 0)' }
      ], { duration: 200, easing: EASE.snap || EASE.move });
    }
    return null;
  }

  function playSolutionUnlock(badgeEl, ctaEl) {
    if (isReducedMotion()) return;
    if (badgeEl) {
      safeAnimate(badgeEl, [
        { transform: 'scale(0.85)', opacity: 0.4 },
        { transform: 'scale(1)', opacity: 1 }
      ], { duration: 160, easing: EASE.spring });
    }
    if (ctaEl) {
      safeAnimate(ctaEl, [
        { transform: 'translate3d(0, 8px, 0)', opacity: 0 },
        { transform: 'translate3d(0, 0, 0)', opacity: 1 }
      ], { duration: 240, easing: EASE.arrive });
    }
  }

  // 5. Command Palette & Filter Drawer Modal Choreography
  function getModalKeyframes(variant, entering) {
    const isMobile = Boolean(host.window?.matchMedia?.('(max-width: 767px)')?.matches);
    if (variant === 'drawer') {
      const from = isMobile ? 'translate3d(0, 24px, 0)' : 'translate3d(32px, 0, 0)';
      return entering
        ? [{ opacity: 0, transform: from }, { opacity: 1, transform: 'translate3d(0, 0, 0)' }]
        : [{ opacity: 1, transform: 'translate3d(0, 0, 0)' }, { opacity: 0, transform: from }];
    }
    return entering
      ? [{ opacity: 0, transform: 'translate3d(0, -10px, 0) scale(0.97)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }]
      : [{ opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }, { opacity: 0, transform: 'translate3d(0, -10px, 0) scale(0.97)' }];
  }

  function openModalMotion(dialog, variant = 'palette', triggerEl = null) {
    if (!dialog) return;
    if (triggerEl) dialog.__klTrigger = triggerEl;
    if (!dialog.open) dialog.showModal?.();
    const duration = variant === 'drawer' ? 260 : 220;
    safeAnimate(dialog, getModalKeyframes(variant, true), { duration, easing: EASE.arrive });
  }

  function closeModalMotion(dialog, variant = 'palette', triggerEl = null) {
    if (!dialog) return Promise.resolve();
    const restore = triggerEl || dialog.__klTrigger;
    const done = () => {
      try { if (dialog.open) dialog.close(); } catch {}
      try { restore?.focus?.(); } catch {}
    };
    if (isReducedMotion() || !dialog.open) {
      done();
      return Promise.resolve();
    }
    const duration = variant === 'drawer' ? 180 : 140;
    const anim = safeAnimate(dialog, getModalKeyframes(variant, false), { duration, easing: EASE.depart });
    if (anim?.finished) return anim.finished.then(done, done);
    done();
    return Promise.resolve();
  }

  const api = {
    isReducedMotion,
    isCoarsePointer,
    applyStaggerReveal,
    bindTiltCards,
    bindSlidingIndicator,
    triggerCelebrationBurst,
    transitionRoute,
    expandLabSpecimen,
    animateDigitReel,
    playAnswerFeedback,
    playSolutionUnlock,
    openModalMotion,
    closeModalMotion,
    cancelAllAnimations
  };
  host.StemMotionUX = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
