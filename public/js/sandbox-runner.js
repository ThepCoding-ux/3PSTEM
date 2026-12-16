(function (host) {
  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const currentTheme = () => (document.documentElement.dataset.theme === 'cream' ? 'cream' : 'dark');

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
    frame.style.height = (Number.isInteger(spec.height) ? spec.height : initialHeight) + 'px';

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
    const token = crypto.randomUUID();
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

    let { frame, pushRender } = buildFrame(spec, token, 420);
    let ready = false;
    let contentHeight = parseInt(frame.style.height, 10) || 420;
    function fitFrame() {
      const available = stage.clientWidth;
      if (!available) return;
      // Give authored widgets space for their controls and graph labels before scaling the frame.
      const layoutWidth = Math.max(720, available);
      const scale = Math.max(.75, available / layoutWidth);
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
        if (ready) pushRender();
      }, { signal: ac.signal });
    };
    attachListener(frame);

    window.addEventListener('message', event => {
      if (!wrap.isConnected) {
        ac.abort();
        return;
      }
      if (event.source !== frame.contentWindow || !event.data || typeof event.data !== 'object') return;
      if (event.data.type === '3pstem:sandbox:ready') {
        ready = true;
        pushRender();
      } else if (event.data.type === '3pstem:sandbox:height' && event.data.token === token) {
        const h = Number(event.data.height);
        if (Number.isFinite(h) && h >= 200 && h <= 920) {
          contentHeight = h;
          fitFrame();
        }
      }
    }, { signal: ac.signal });

    window.addEventListener('3pstem:theme-change', event => {
      if (!wrap.isConnected) {
        ac.abort();
        return;
      }
      const theme = event.detail?.theme || currentTheme();
      try {
        frame.contentWindow?.postMessage({ type: '3pstem:sandbox:theme', token, theme }, '*');
      } catch {}
    }, { signal: ac.signal });

    function releaseWidget() {
      try { frame.contentWindow?.postMessage({type:'3pstem:sandbox:dispose',token},'*'); } catch {}
    }
    let disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      releaseWidget();
      stageSize.disconnect();
      ac.abort();
    }

    const reloadBtn = makeButton('rotateCcw', 'โหลดใหม่', () => {
      releaseWidget();
      ready = false;
      const next = buildFrame(spec, token, parseInt(frame.style.height, 10) || 420);
      frame = next.frame;
      pushRender = next.pushRender;
      attachListener(frame);
      layout.replaceChildren(frame);
      fitFrame();
    });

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
      dispose, destroy: dispose,
      reload: () => { if (!disposed) pushRender(); }
    };
  }

  host.StemSandbox = { mount };
})(window);
