/* Shared Calm Editorial Kinetic Motion Kit
 * Pure DOM APIs (zero innerHTML, zero inline handlers, zero external URLs).
 * Safe to load in browsers (window.CalmKinetic) and require() in Node.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CalmKinetic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var navBindings = typeof WeakMap === 'function' ? new WeakMap() : null;

  function prefersReducedMotion() {
    try {
      return typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_err) {
      return false;
    }
  }

  function clearEl(el) {
    if (!el) return;
    if (typeof el.replaceChildren === 'function') {
      el.replaceChildren();
    } else {
      el.textContent = '';
    }
  }

  function createSvgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return node;
  }

  function makeCheckIcon() {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    svg.appendChild(createSvgEl('path', { d: 'M3.5 8.5 6.5 11.5 12.5 4.5' }));
    return svg;
  }

  function makeDotIcon(radius) {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 16 16',
      fill: 'currentColor',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    svg.appendChild(createSvgEl('circle', { cx: '8', cy: '8', r: String(radius) }));
    return svg;
  }

  function makeArrowRightIcon() {
    var svg = createSvgEl('svg', {
      viewBox: '0 0 20 20',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    svg.appendChild(createSvgEl('path', { d: 'M4 10h11.5' }));
    svg.appendChild(createSvgEl('path', { d: 'M11 5.5 15.5 10 11 14.5' }));
    return svg;
  }

  function isAsciiWord(str) {
    return /^[\x21-\x7E]+$/.test(str);
  }

  function segmentText(text) {
    var raw = [];
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      try {
        var seg = new Intl.Segmenter('th', { granularity: 'word' });
        var iter = seg.segment(text);
        var arr = Array.from(iter);
        for (var i = 0; i < arr.length; i++) {
          var part = arr[i].segment;
          if (!part) continue;
          raw.push({ text: part, isSpace: /^\s+$/.test(part) });
        }
        return raw;
      } catch (_err) {
        // Fallback below
      }
    }
    var matches = text.match(/\s+|\S+/g) || [];
    for (var j = 0; j < matches.length; j++) {
      raw.push({ text: matches[j], isSpace: /^\s+$/.test(matches[j]) });
    }
    return raw;
  }

  function groupWordTokens(rawParts, maxTokens) {
    var tokens = [];
    var buffer = '';

    function flushBuffer() {
      if (buffer) {
        tokens.push({ type: 'word', text: buffer });
        buffer = '';
      }
    }

    for (var i = 0; i < rawParts.length; i++) {
      var part = rawParts[i];
      if (part.isSpace) {
        flushBuffer();
        tokens.push({ type: 'space', text: part.text });
        continue;
      }
      var s = part.text;
      if (isAsciiWord(s)) {
        if (buffer && !isAsciiWord(buffer)) {
          flushBuffer();
        }
        flushBuffer();
        tokens.push({ type: 'word', text: s });
        continue;
      }
      if (!buffer) {
        buffer = s;
      } else if (buffer.length < 6 || buffer.length + s.length <= 12) {
        buffer += s;
      } else {
        flushBuffer();
        buffer = s;
      }
    }
    flushBuffer();

    var wordIndices = [];
    for (var k = 0; k < tokens.length; k++) {
      if (tokens[k].type === 'word') wordIndices.push(k);
    }

    if (wordIndices.length > maxTokens && maxTokens > 0) {
      var mergeFrom = wordIndices[maxTokens - 1];
      var merged = '';
      for (var m = mergeFrom; m < tokens.length; m++) {
        merged += tokens[m].text;
      }
      tokens.length = mergeFrom;
      tokens.push({ type: 'word', text: merged });
    }

    return tokens;
  }

  function revealWords(el, text, options) {
    if (!el) return el;
    var opts = options || {};
    var staggerMs = typeof opts.staggerMs === 'number' ? opts.staggerMs : 52;
    var baseDelayMs = typeof opts.baseDelayMs === 'number' ? opts.baseDelayMs : 0;
    var maxTokens = typeof opts.maxTokens === 'number' && opts.maxTokens > 0 ? Math.floor(opts.maxTokens) : 14;
    var content = String(text == null ? '' : text);

    clearEl(el);

    if (!content.trim() || prefersReducedMotion() || typeof document === 'undefined') {
      el.textContent = content;
      return el;
    }

    if (el.classList && typeof el.classList.add === 'function') {
      el.classList.add('kw-host');
    }

    var rawParts = segmentText(content);
    var tokens = groupWordTokens(rawParts, maxTokens);
    var wordIndex = 0;

    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (tok.type === 'space') {
        el.appendChild(document.createTextNode(tok.text));
      } else {
        var span = document.createElement('span');
        span.className = 'kw-word';
        span.textContent = tok.text;
        span.style.animationDelay = Math.max(0, Math.round(baseDelayMs + wordIndex * staggerMs)) + 'ms';
        el.appendChild(span);
        wordIndex++;
      }
    }

    return el;
  }

  function renderProgressTiles(container, options) {
    if (!container || typeof document === 'undefined') return null;
    var opts = options || {};
    var total = typeof opts.total === 'number' && opts.total >= 0 ? Math.floor(opts.total) : 5;
    var results = Array.isArray(opts.results) ? opts.results : [];
    var currentIndex = typeof opts.currentIndex === 'number' ? opts.currentIndex : 0;
    var label = typeof opts.label === 'string' && opts.label ? opts.label : 'Progress';

    clearEl(container);

    var list = document.createElement('div');
    list.className = 'calm-tiles';
    list.setAttribute('role', 'list');
    list.setAttribute('aria-label', label);

    for (var i = 0; i < total; i++) {
      var res = results[i];
      var tile = document.createElement('div');
      tile.setAttribute('role', 'listitem');

      if (res === 'correct' || res === true) {
        tile.className = 'calm-tile is-done-correct';
        tile.setAttribute('aria-label', 'Step ' + (i + 1) + ': completed');
        tile.appendChild(makeCheckIcon());
      } else if (res === 'review' || res === false || res === 'wrong') {
        tile.className = 'calm-tile is-done-review';
        tile.setAttribute('aria-label', 'Step ' + (i + 1) + ': marked for review');
        tile.appendChild(makeDotIcon(3.25));
      } else if (i === currentIndex) {
        tile.className = 'calm-tile is-current';
        tile.setAttribute('aria-current', 'step');
        tile.setAttribute('aria-label', 'Step ' + (i + 1) + ': current');
        tile.appendChild(makeDotIcon(3.75));
      } else {
        tile.className = 'calm-tile is-upcoming';
        tile.setAttribute('aria-label', 'Step ' + (i + 1) + ': upcoming');
      }

      list.appendChild(tile);
    }

    container.appendChild(list);
    return list;
  }

  function mountSlideToStart(container, options) {
    var noop = {
      destroy: function () {},
      setDisabled: function () {},
      setLabel: function () {},
      reset: function () {}
    };
    if (!container || typeof document === 'undefined') return noop;

    var opts = options || {};
    var currentLabel = opts.label != null ? String(opts.label) : 'เลื่อนเพื่อเริ่ม';
    var currentHint = opts.hint != null ? String(opts.hint) : 'กด Enter เพื่อเริ่มทันที';
    var isDisabled = Boolean(opts.disabled);
    var onStart = typeof opts.onStart === 'function' ? opts.onStart : function () {};
    var threshold = typeof opts.threshold === 'number' ? opts.threshold : 0.72;

    var isCompleted = false;
    var isDragging = false;
    var activePointerId = null;
    var grabOffset = 0;
    var trackLeft = 0;
    var maxTravel = 1;
    var currentProgress = 0;

    clearEl(container);

    var track = document.createElement('div');
    track.className = 'calm-slider';
    track.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');

    var fill = document.createElement('div');
    fill.className = 'calm-slider-fill';
    fill.setAttribute('aria-hidden', 'true');

    var labelWrap = document.createElement('div');
    labelWrap.className = 'calm-slider-label';
    labelWrap.setAttribute('aria-hidden', 'true');

    var labelText = document.createElement('span');
    labelText.className = 'calm-slider-text';
    labelText.textContent = currentLabel;
    labelWrap.appendChild(labelText);

    var hintText = document.createElement('span');
    hintText.className = 'calm-slider-hint';
    hintText.textContent = currentHint;
    if (!currentHint) {
      hintText.style.display = 'none';
    }
    labelWrap.appendChild(hintText);

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'calm-slider-trigger';
    trigger.disabled = isDisabled;

    var thumb = document.createElement('div');
    thumb.className = 'calm-slider-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.appendChild(makeArrowRightIcon());

    track.appendChild(fill);
    track.appendChild(labelWrap);
    track.appendChild(trigger);
    track.appendChild(thumb);
    container.appendChild(track);

    function syncAriaLabel() {
      var combined = currentHint ? currentLabel + ' - ' + currentHint : currentLabel;
      trigger.setAttribute('aria-label', combined);
    }

    function applyProgress(progress) {
      var clamped = Math.max(0, Math.min(1, progress));
      currentProgress = clamped;
      var travel = maxTravel;
      if (track.getBoundingClientRect && thumb.getBoundingClientRect) {
        var tRect = track.getBoundingClientRect();
        var hRect = thumb.getBoundingClientRect();
        if (tRect.width > 0 && hRect.width > 0) {
          travel = Math.max(1, tRect.width - hRect.width - 8);
        }
      }
      var x = Math.round(clamped * travel * 100) / 100;
      thumb.style.transform = 'translate3d(' + x + 'px, 0, 0)';
      fill.style.transform = 'scaleX(' + clamped + ')';
    }

    function syncDisabledState() {
      if (isDisabled) {
        track.classList.add('is-disabled');
      } else {
        track.classList.remove('is-disabled');
      }
      track.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
      trigger.disabled = isDisabled || isCompleted;
    }

    function complete() {
      if (isDisabled || isCompleted) return;
      isCompleted = true;
      isDragging = false;
      activePointerId = null;
      track.classList.remove('is-dragging');
      track.classList.add('is-complete');
      trigger.disabled = true;
      applyProgress(1);
      onStart();
    }

    function handlePointerDown(e) {
      if (isDisabled || isCompleted) return;
      if (typeof e.button === 'number' && e.button !== 0) return;

      var tRect = track.getBoundingClientRect();
      var hRect = thumb.getBoundingClientRect();
      trackLeft = tRect.left;
      maxTravel = Math.max(1, tRect.width - hRect.width - 8);
      grabOffset = typeof e.clientX === 'number' ? e.clientX - hRect.left : hRect.width / 2;
      isDragging = true;
      activePointerId = e.pointerId;
      track.classList.add('is-dragging');

      if (typeof thumb.setPointerCapture === 'function' && e.pointerId != null) {
        try {
          thumb.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore capture errors in synthetic events
        }
      }
    }

    function handlePointerMove(e) {
      if (!isDragging) return;
      if (activePointerId != null && e.pointerId != null && e.pointerId !== activePointerId) return;
      var rawX = e.clientX - trackLeft - 4 - grabOffset;
      var nextProgress = Math.max(0, Math.min(1, rawX / maxTravel));
      applyProgress(nextProgress);
    }

    function finishDrag(e, cancelled) {
      if (!isDragging) return;
      if (activePointerId != null && e && e.pointerId != null && e.pointerId !== activePointerId) return;

      var releaseId = activePointerId;
      isDragging = false;
      activePointerId = null;
      track.classList.remove('is-dragging');

      if (typeof thumb.releasePointerCapture === 'function' && releaseId != null) {
        try {
          thumb.releasePointerCapture(releaseId);
        } catch (_err) {
          // Ignore release errors
        }
      }

      if (!cancelled && currentProgress >= threshold) {
        complete();
      } else {
        applyProgress(0);
      }
    }

    function handlePointerUp(e) {
      finishDrag(e, false);
    }

    function handlePointerCancel(e) {
      finishDrag(e, true);
    }

    function handleTriggerClick(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      complete();
    }

    function handleTriggerKeydown(e) {
      if (!e) return;
      if (e.key === 'Enter' || e.key === ' ') {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        complete();
      }
    }

    syncAriaLabel();
    syncDisabledState();
    applyProgress(0);

    thumb.addEventListener('pointerdown', handlePointerDown);
    thumb.addEventListener('pointermove', handlePointerMove);
    thumb.addEventListener('pointerup', handlePointerUp);
    thumb.addEventListener('pointercancel', handlePointerCancel);
    trigger.addEventListener('click', handleTriggerClick);
    trigger.addEventListener('keydown', handleTriggerKeydown);

    return {
      setDisabled: function (next) {
        isDisabled = Boolean(next);
        if (isDisabled && isDragging) {
          finishDrag(null, true);
        }
        syncDisabledState();
      },
      setLabel: function (nextLabel, nextHint) {
        if (nextLabel != null) {
          currentLabel = String(nextLabel);
          labelText.textContent = currentLabel;
        }
        if (typeof nextHint !== 'undefined') {
          currentHint = nextHint ? String(nextHint) : '';
          hintText.textContent = currentHint;
          hintText.style.display = currentHint ? '' : 'none';
        }
        syncAriaLabel();
      },
      reset: function () {
        isCompleted = false;
        isDragging = false;
        activePointerId = null;
        track.classList.remove('is-dragging');
        track.classList.remove('is-complete');
        syncDisabledState();
        applyProgress(0);
      },
      destroy: function () {
        thumb.removeEventListener('pointerdown', handlePointerDown);
        thumb.removeEventListener('pointermove', handlePointerMove);
        thumb.removeEventListener('pointerup', handlePointerUp);
        thumb.removeEventListener('pointercancel', handlePointerCancel);
        trigger.removeEventListener('click', handleTriggerClick);
        trigger.removeEventListener('keydown', handleTriggerKeydown);
        if (track.parentNode === container && typeof track.remove === 'function') {
          track.remove();
        }
      }
    };
  }

  function bindFluidNavIndicator(navEl, activeSelector) {
    var noop = { update: function () {}, destroy: function () {} };
    if (!navEl || typeof document === 'undefined') return noop;

    var selector = activeSelector || '.active, [aria-current="page"]';

    if (navBindings && navBindings.has(navEl)) {
      navBindings.get(navEl).destroy();
    }

    if (navEl.classList && typeof navEl.classList.add === 'function') {
      navEl.classList.add('calm-nav-host');
    }

    var indicator = document.createElement('span');
    indicator.className = 'calm-nav-indicator';
    indicator.setAttribute('aria-hidden', 'true');

    if (navEl.firstChild && typeof navEl.insertBefore === 'function') {
      navEl.insertBefore(indicator, navEl.firstChild);
    } else if (typeof navEl.appendChild === 'function') {
      navEl.appendChild(indicator);
    }

    var rafId = null;
    var hasPlaced = false;
    var destroyed = false;

    function measureAndPlace() {
      rafId = null;
      if (destroyed) return;
      var active = typeof navEl.querySelector === 'function' ? navEl.querySelector(selector) : null;
      if (!active || !active.getBoundingClientRect || !navEl.getBoundingClientRect) {
        indicator.style.opacity = '0';
        return;
      }

      var navRect = navEl.getBoundingClientRect();
      var itemRect = active.getBoundingClientRect();
      if (!itemRect.width) {
        indicator.style.opacity = '0';
        return;
      }

      var scrollLeft = typeof navEl.scrollLeft === 'number' ? navEl.scrollLeft : 0;
      var x = Math.round((itemRect.left - navRect.left + scrollLeft) * 100) / 100;
      var w = Math.round(itemRect.width * 100) / 100;

      if (!hasPlaced) {
        indicator.style.transition = 'none';
      }
      indicator.style.width = w + 'px';
      indicator.style.transform = 'translate3d(' + x + 'px, 0, 0)';
      indicator.style.opacity = '1';

      if (!hasPlaced) {
        hasPlaced = true;
        var restore = function () {
          if (!destroyed) {
            indicator.style.transition = '';
          }
        };
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(restore);
        } else {
          restore();
        }
      }
    }

    function scheduleUpdate() {
      if (destroyed) return;
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        if (rafId != null && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(rafId);
        }
        rafId = window.requestAnimationFrame(measureAndPlace);
      } else {
        measureAndPlace();
      }
    }

    var resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      try {
        resizeObserver.observe(navEl);
      } catch (_err) {
        // Ignore observe errors on synthetic targets
      }
    }

    var mutationObserver = null;
    if (typeof MutationObserver === 'function') {
      mutationObserver = new MutationObserver(scheduleUpdate);
      try {
        mutationObserver.observe(navEl, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'aria-current']
        });
      } catch (_err) {
        // Ignore observe errors on synthetic targets
      }
    }

    if (typeof navEl.addEventListener === 'function') {
      navEl.addEventListener('click', scheduleUpdate);
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', scheduleUpdate);
    }

    measureAndPlace();

    var handle = {
      update: measureAndPlace,
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (rafId != null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        if (mutationObserver) {
          mutationObserver.disconnect();
          mutationObserver = null;
        }
        if (typeof navEl.removeEventListener === 'function') {
          navEl.removeEventListener('click', scheduleUpdate);
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('resize', scheduleUpdate);
        }
        if (indicator.parentNode === navEl && typeof indicator.remove === 'function') {
          indicator.remove();
        }
        if (navBindings && navBindings.get(navEl) === handle) {
          navBindings.delete(navEl);
        }
      }
    };

    if (navBindings) {
      navBindings.set(navEl, handle);
    }

    return handle;
  }

  return {
    revealWords: revealWords,
    renderProgressTiles: renderProgressTiles,
    mountSlideToStart: mountSlideToStart,
    bindFluidNavIndicator: bindFluidNavIndicator
  };
});
