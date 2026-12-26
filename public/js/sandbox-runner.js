(function (host) {
  const MIN_HEIGHT = 48;
  const MAX_HEIGHT = 2400;
  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const currentTheme = () => (document.documentElement.dataset.theme === 'cream' ? 'cream' : 'dark');

  function makeToken() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function clampHeight(raw) {
    const h = Math.round(Number(raw));
    if (!Number.isFinite(h)) return null;
    return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, h));
  }

  function makeButton(iconName, label, onClick, cls = 'btn-quiet') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.innerHTML = `${icon(iconName, 14)}<span>${StemMath.escape(label)}</span>`;
    btn.addEventListener('click', onClick);
    return btn;
  }

  function buildFrame(spec, token, initialHeight) {
    const frame = document.createElement('iframe');
    frame.className = 'sandbox-frame';
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.loading = 'lazy';
    frame.title = spec.title || 'Interactive AI Widget';
    frame.src = '/widget-sandbox.html';
    const safeInit = Number.isInteger(spec.height) ? (clampHeight(spec.height) || initialHeight) : initialHeight;
    frame.style.height = safeInit + 'px';

    const pushRender = () => {
      try {
        frame.contentWindow?.postMessage({
          type: '3pstem:sandbox:render',
          token,
          html: spec.html,
          libs: Array.isArray(spec.libs) ? spec.libs : [],
          theme: currentTheme()
        }, '*');
      } catch {}
    };

    return { frame, pushRender };
  }

  function mount(container, spec, options = {}) {
    const pingIntervalMs = Number.isFinite(options.pingIntervalMs) ? Math.max(10, options.pingIntervalMs) : 5000;
    const pongTimeoutMs = Number.isFinite(options.pongTimeoutMs) ? Math.max(10, options.pongTimeoutMs) : 4000;

    let activeToken = makeToken();
    const wrap = document.createElement('div');
    wrap.className = 'sandbox-runner';

    const bar = document.createElement('div');
    bar.className = 'sandbox-toolbar';

    const libsMeta = document.createElement('div');
    libsMeta.className = 'sandbox-libs';
    const libs = Array.isArray(spec.libs) ? spec.libs : [];
    const libLabel = document.createElement('span');
    libLabel.className = 'pill-tag';
    libLabel.textContent = libs.length ? 'Libs: ' + libs.join(', ') : 'HTML5 Canvas/DOM';
    const shieldTag = document.createElement('span');
    shieldTag.className = 'pill-tag is-subtle';
    shieldTag.textContent = 'Isolated Sandbox';
    libsMeta.append(shieldTag, libLabel);

    const actions = document.createElement('div');
    actions.className = 'sandbox-actions';

    const stage = document.createElement('div');
    stage.className = 'sandbox-stage';
    stage.tabIndex = 0;
    stage.setAttribute('aria-label', 'พื้นที่เลื่อนดู Lab');
    const viewport = document.createElement('div');
    viewport.className = 'sandbox-viewport';
    const layout = document.createElement('div');
    layout.className = 'sandbox-layout';
    viewport.append(layout);
    stage.append(viewport);

    const codeDrawer = document.createElement('pre');
    codeDrawer.className = 'sandbox-code';
    codeDrawer.hidden = true;
    const codeEl = document.createElement('code');
    codeEl.textContent = String(spec.html || '');
    codeDrawer.append(codeEl);

    let { frame, pushRender } = buildFrame(spec, activeToken, 420);
    let ready = false;
    let disposed = false;
    let crashed = false;
    let contentHeight = parseInt(frame.style.height, 10) || 420;
    let pingTimer = null;
    let pongTimer = null;
    let pingSeq = 0;
    let awaitingSeq = null;

    function stopWatchdog() {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (pongTimer) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
      awaitingSeq = null;
    }

    function terminateAndShowRecovery() {
      if (disposed || crashed) return;
      crashed = true;
      ready = false;
      stopWatchdog();
      try {
        frame.src = 'about:blank';
        frame.remove();
      } catch {}

      const card = document.createElement('div');
      card.className = 'sandbox-recovery';
      card.setAttribute('role', 'alert');
      const msg = document.createElement('p');
      msg.className = 'hint';
      msg.textContent = 'วิดเจ็ตหยุดตอบสนองชั่วคราว (อาจเกิดการคำนวณค้าง) ระบบตัดการทำงานเพื่อความปลอดภัยแล้ว';
      const retryBtn = makeButton('rotateCcw', 'รีโหลดวิดเจ็ต', () => reloadFrame());
      card.append(msg, retryBtn);
      layout.replaceChildren(card);
    }

    function sendPing() {
      if (disposed || crashed || !ready || document.hidden) return;
      if (awaitingSeq !== null) return;
      pingSeq += 1;
      const currentSeq = pingSeq;
      awaitingSeq = currentSeq;
      try {
        frame.contentWindow?.postMessage({ type: '3pstem:sandbox:ping', token: activeToken, seq: currentSeq }, '*');
      } catch {
        terminateAndShowRecovery();
        return;
      }
      pongTimer = setTimeout(() => {
        if (awaitingSeq === currentSeq) {
          terminateAndShowRecovery();
        }
      }, pongTimeoutMs);
    }

    function startWatchdog() {
      stopWatchdog();
      if (disposed || crashed) return;
      pingTimer = setInterval(sendPing, pingIntervalMs);
    }

    function fitFrame() {
      const available = stage.clientWidth;
      if (!available) return;
      // Give authored widgets space for their controls and graph labels before scaling the frame.
      const layoutWidth = Math.max(720, available);
      const scale = Math.max(0.75, available / layoutWidth);
      layout.style.width = layoutWidth + 'px';
      layout.style.height = contentHeight + 'px';
      layout.style.transform = 'scale(' + scale + ')';
      frame.style.height = contentHeight + 'px';
      viewport.style.width = Math.ceil(layoutWidth * scale) + 'px';
      viewport.style.height = Math.ceil(contentHeight * scale) + 'px';
    }

    const stageSize = new ResizeObserver(fitFrame);
    const ac = new AbortController();
    const attachListener = target => {
      target.addEventListener('load', () => {
        if (ready && !crashed) pushRender();
      }, { signal: ac.signal });
    };
    attachListener(frame);

    function releaseWidget() {
      try {
        frame.contentWindow?.postMessage({ type: '3pstem:sandbox:dispose', token: activeToken }, '*');
      } catch {}
    }

    function reloadFrame() {
      if (disposed) return;
      releaseWidget();
      stopWatchdog();
      crashed = false;
      ready = false;
      activeToken = makeToken();
      const next = buildFrame(spec, activeToken, parseInt(frame.style.height, 10) || 420);
      frame = next.frame;
      pushRender = next.pushRender;
      attachListener(frame);
      layout.replaceChildren(frame);
      fitFrame();
      startWatchdog();
    }

    window.addEventListener('message', event => {
      if (!wrap.isConnected) {
        dispose();
        return;
      }
      if (crashed || event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') return;
      const msg = event.data;
      if (msg.type === '3pstem:sandbox:ready') {
        ready = true;
        pushRender();
        startWatchdog();
      } else if (msg.token !== activeToken) {
        return;
      } else if (msg.type === '3pstem:sandbox:height') {
        const clamped = clampHeight(msg.height);
        if (clamped !== null) {
          contentHeight = clamped;
          fitFrame();
        }
      } else if (msg.type === '3pstem:sandbox:pong' && msg.seq === awaitingSeq) {
        awaitingSeq = null;
        if (pongTimer) {
          clearTimeout(pongTimer);
          pongTimer = null;
        }
      }
    }, { signal: ac.signal });

    window.addEventListener('3pstem:theme-change', event => {
      if (!wrap.isConnected) {
        dispose();
        return;
      }
      if (crashed) return;
      const theme = event.detail?.theme || currentTheme();
      try {
        frame.contentWindow?.postMessage({ type: '3pstem:sandbox:theme', token: activeToken, theme }, '*');
      } catch {}
    }, { signal: ac.signal });

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopWatchdog();
      releaseWidget();
      stageSize.disconnect();
      ac.abort();
    }

    const reloadBtn = makeButton('rotateCcw', 'โหลดใหม่', reloadFrame);

    const codeBtn = makeButton('code', 'ดูโค้ด HTML', () => {
      codeDrawer.hidden = !codeDrawer.hidden;
      codeBtn.setAttribute('aria-pressed', String(!codeDrawer.hidden));
    });
    codeBtn.setAttribute('aria-pressed', 'false');

    const expandBtn = makeButton('maximize', 'ขยายเต็มจอ', () => {
      if (typeof options.onExpand === 'function') {
        options.onExpand();
        return;
      }
      const dialog = document.createElement('dialog');
      dialog.className = 'hub-dialog is-fullscreen';
      const head = document.createElement('div');
      head.className = 'dialog-title';
      const heading = document.createElement('h2');
      heading.textContent = spec.title || 'Interactive AI Widget';
      const closeBtn = makeButton('x', 'ปิด', () => dialog.close());
      head.append(heading, closeBtn);
      const modalBody = document.createElement('div');
      modalBody.className = 'sandbox-modal-body';
      const instance = mount(modalBody, { ...spec, height: 680 }, { inline: true });
      dialog.append(head, modalBody);
      document.body.append(dialog);
      dialog.addEventListener('close', () => { instance.dispose(); dialog.remove(); }, { once: true });
      dialog.showModal();
    });

    actions.append(reloadBtn, codeBtn);
    if (!options.inline) actions.append(expandBtn);
    bar.append(libsMeta, actions);
    layout.append(frame);

    wrap.append(bar, stage, codeDrawer);
    if (spec.summary) {
      const cap = document.createElement('p');
      cap.className = 'hint';
      cap.textContent = spec.summary;
      wrap.append(cap);
    }
    container.replaceChildren(wrap);
    stageSize.observe(stage);
    fitFrame();

    return {
      dispose,
      destroy: dispose,
      reload: () => { if (!disposed) reloadFrame(); }
    };
  }

  host.StemSandbox = { mount };
})(window);
