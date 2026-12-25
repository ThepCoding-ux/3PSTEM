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
          theme: currentTheme(),
          height: Number.isInteger(spec.height) ? spec.height : initialHeight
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

    const errBanner = document.createElement('div');
    errBanner.className = 'sandbox-inline-error';
    errBanner.setAttribute('role', 'alert');
    errBanner.hidden = true;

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
    let heightWindowStart = 0, upwardBursts = 0;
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
        errBanner.hidden = true;
        errBanner.textContent = '';
        heightWindowStart = Date.now();
        upwardBursts = 0;
        pushRender();
      } else if (event.data.type === '3pstem:sandbox:widget_error' && event.data.token === token) {
        errBanner.textContent = String(event.data.message || 'Widget Error');
        errBanner.hidden = false;
      } else if (event.data.type === '3pstem:sandbox:height' && event.data.token === token) {
        const h = Number(event.data.height);
        if (!Number.isFinite(h) || h < 200 || h > 920) return;
        if (Math.abs(h - contentHeight) < 4) return;
        const now = Date.now();
        if (now - heightWindowStart > 1500) { heightWindowStart = now; upwardBursts = 0; }
        if (h > contentHeight) {
          upwardBursts++;
          if (upwardBursts > 6) return;
        }
        contentHeight = h;
        fitFrame();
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
      errBanner.hidden = true;
      errBanner.textContent = '';
      heightWindowStart = Date.now();
      upwardBursts = 0;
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

    wrap.append(bar, errBanner, stage, codeDrawer);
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

  const v2Renderers = ['jsxgraph_v2','cytoscape_pathway','mol3d_asset','anatomy_glb'];
  function mountV2(container, renderer, spec, options = {}) {
    const token=crypto.randomUUID();
    const ac=new AbortController();
    const frame=document.createElement('iframe');
    frame.className='sandbox-frame';
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';
    frame.title=spec.title||renderer;
    frame.src='/widget-sandbox.html';
    frame.style.cssText='width:100%;height:460px;border:0;';
    const status=document.createElement('p');status.className='hint';status.setAttribute('role','status');
    status.textContent='กำลังตรวจสอบ Lab…';
    const footer=document.createElement('div');footer.className='tools';
    const post=(type,fields={},transfer=[])=>frame.contentWindow?.postMessage({type:'3pstem:sandbox:'+type,token,...fields},'*',transfer);
    let mounted=false, sent=false, disposed=false, failed=false, pending=[];
    let settle;
    const verified=new Promise(resolve=>{settle=resolve;});
    function error(code,message,detail=''){
      if(disposed||failed)return;
      failed=true;clearTimeout(timer);status.textContent=message;
      const result={ok:false,code,message,detail};
      settle(result);options.onError?.(result);
    }
    const timer=setTimeout(()=>error('RUNTIME_TIMEOUT','Sandbox did not finish within 12 seconds'),12000);
    function reset(){pending=[];if(mounted)post('reset');}
    function step(stepId,labAction){const fields={step_id:stepId,lab_action:labAction||{}};
      if(failed||disposed)return;if(mounted)post('step',fields);else pending.push(fields);}
    const resetButton=makeButton('rotateCcw','รีเซ็ต Lab',reset);
    footer.append(resetButton);
    if(Array.isArray(spec.expected_observations))for(const item of spec.expected_observations){
      const label=document.createElement('label');const checkbox=document.createElement('input');checkbox.type='checkbox';
      label.append(checkbox,document.createTextNode(item));footer.append(label);
    }
    window.addEventListener('message',async event=>{
      if(disposed||event.source!==frame.contentWindow||!event.data)return;
      const msg=event.data;
      if(msg.type==='3pstem:sandbox:ready'&&!sent&&!failed){
        sent=true;
        try{
          let assetData;
          if(renderer==='mol3d_asset'){
            const query=new URLSearchParams(spec.asset);
            const response=await fetch('/bff/sci-assets?'+query,{signal:ac.signal});
            const data=await response.json();
            if(!response.ok||!data.ok)throw new Error(data.error||'Scientific asset unavailable');
            assetData={asset_key:data.asset_key,format:data.format,payload:data.payload};
          }
          if(renderer==='anatomy_glb'){
            if(typeof spec.organ_id!=='string'||! /^[a-z][a-z0-9_-]{1,48}$/.test(spec.organ_id))throw new Error('Invalid anatomy organ ID');
            const response=await fetch('/bff/anatomy-assets/'+encodeURIComponent(spec.organ_id)+'/file',{signal:ac.signal});
            if(response.status===404){
              const data=await response.json();
              if(data.code!=='ANATOMY_GLB_NOT_INSTALLED')throw new Error(data.code||'Unknown anatomy organ');
              assetData={installed:false,organ_id:data.organ_id,expected_filename:data.expected_filename,install_hint:data.install_hint};
            }else{
              if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='model/gltf-binary')throw new Error('Anatomy asset unavailable or invalid');
              const buffer=await response.arrayBuffer();
              if(buffer.byteLength>25*1024*1024)throw new Error('Anatomy asset exceeds 25 MiB');
              assetData={installed:true,format:'glb',buffer};
            }
          }
          if(!disposed&&!failed)post('render_v2',{renderer,spec,assetData,theme:currentTheme()},assetData?.buffer?[assetData.buffer]:[]);
        }catch(err){error('ASSET_OR_RENDER_FAILED',err.message);}
      }
      if(msg.token!==token)return;
      if(msg.type==='3pstem:sandbox:error')error(msg.code,msg.message,msg.detail);
      if(msg.type==='3pstem:sandbox:rendered'&&msg.ok===true&&msg.renderer===renderer&&Number.isInteger(msg.objectCount)&&msg.objectCount>0&&!failed&&!mounted){
        clearTimeout(timer);mounted=true;status.textContent=msg.fallback_schematic?'Lab พร้อมใช้งาน · แบบแผนภาพ (ยังไม่มี GLB)':'Lab พร้อมใช้งาน';
        settle(msg);options.onRendered?.(msg);pending.forEach(fields=>post('step',fields));pending=[];
      }
      if(['3pstem:sandbox:height','3pstem:sandbox:rendered'].includes(msg.type)&&Number.isFinite(msg.height)){
        frame.style.height=Math.max(200,Math.min(900,msg.height))+'px';
      }
    },{signal:ac.signal});
    window.addEventListener('3pstem:theme-change',()=>post('theme',{theme:currentTheme()}),{signal:ac.signal});
    const dispose=()=>{if(disposed)return;disposed=true;clearTimeout(timer);post('dispose');ac.abort();observer.disconnect();settle({ok:false,code:'DISPOSED',message:'Preview disposed'});};
    const observer=new MutationObserver(()=>{if(!frame.isConnected)dispose();});
    container.replaceChildren(status,frame,footer);
    observer.observe(document.body,{childList:true,subtree:true});
    return {verified,step,reset,dispose,destroy:dispose};
  }
  host.StemSandbox = { mount, mountV2, v2Renderers };
})(window);
