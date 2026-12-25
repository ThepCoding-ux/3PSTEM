/* คิวสร้าง Lab & Frontier Prompt / 4-Key AI Per-Question Lab Manager */
(function (host) {
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? ''));
  const renderMath = s => (host.StemMath ? host.StemMath.render(s || '', part => part.replace(/\n/g, '<br>')) : esc(s));

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  const RENDERER_NAMES = {
    graph_2d: '2D Grapher',
    threejs: 'Lab สามมิติ',
    surface_3d: '3D Surface',
    jsxgraph: 'Geometry JSX',
    circuit_sim: 'Circuit Sim',
    optics_wave: 'Physics Sim',
    chem_lab: 'Chemistry Lab',
    pathway_canvas: 'Bio Pathway',
    interactive_html: 'AI Sandbox Widget'
  };

  async function render(container, { target = {}, api, requestOptions, message, taxonomy, openImport, openPrompt, onLaunchQuestion, onRefresh }) {
    const shell = el('div', 'lq-shell');
    container.replaceChildren(shell);

    const state = {
      tab: 'recommended',
      chapterId: target.chapter_id || '',
      subjectId: target.subject_id || '',
      collectionId: target.collection_id || '',
      q: '',
      offset: 0,
      selected: new Set(),
      langMap: new Map()
    };

    const head = el('section', 'callout lq-head');
    head.innerHTML = `
      <div class="lp-node-meta">
        <span class="pill-tag">คิวสร้าง Lab</span>
        <span class="pill-tag is-subtle">คัดข้อมีศักยภาพก่อนสร้าง Lab</span>
      </div>
      <h2>คิวคัดโจทย์สร้าง Interactive Lab เฉพาะข้อ</h2>
      <p class="hint">จัดอันดับข้อสอบที่เหมาะทำแบบจำลอง 3 มิติ / เรขาคณิต / กราฟ จากทั้งคลัง 3PMock, สอวน./TMO และ Error Log เลือกส่ง Prompt ชุดไป AI ใหญ่ หรือกดให้ 4-Key AI สร้างเข้าข้อทันที</p>
    `;

    const portalQueue=el('section','callout');
    portalQueue.append(el('h3','จุดบอดรอสร้างภาพจำลองจาก Portal'));
    head.after(portalQueue);
    const tabBar = el('div', 'lq-tabs tools');
    const filterForm = el('form', 'filters lq-filters');
    const qInput = el('input');
    qInput.type = 'search';
    qInput.placeholder = 'ค้นหาโจทย์ / สนามสอบ...';
    qInput.setAttribute('aria-label', 'ค้นหาโจทย์ในคิว');
    const chapSel = document.createElement('select');
    chapSel.setAttribute('aria-label', 'กรองตามบท');
    chapSel.append(new Option('ทุกบทเรียน', ''));
    for (const s of (taxonomy?.subjects || [])) {
      for (const c of (s.chapters || [])) {
        chapSel.append(new Option(`${s.name_th} · ${c.name_th}`, c.id));
      }
    }
    chapSel.value = state.chapterId;

    const colSel = document.createElement('select');
    colSel.setAttribute('aria-label', 'กรองตามชุดข้อสอบ 3PMock');
    colSel.append(new Option('ทุกชุดข้อสอบ 3PMock', ''));
    for (const col of (taxonomy?.collections || [])) {
      colSel.append(new Option(`${col.title} (${col.question_count || 0} ข้อ)`, String(col.id)));
    }
    colSel.value = state.collectionId;

    const findBtn = el('button', 'primary', 'กรองคิว');
    findBtn.type = 'submit';

    const batchBar = el('div', 'lq-batch-bar');
    const batchBtn = el('button', 'chip-btn', 'คัดลอก Prompt ชุด (เลือก 0/5 ข้อ)');
    batchBtn.type = 'button';
    batchBtn.disabled = true;
    const importBtn = el('button', 'chip-btn', '+ นำเข้า JSON/HTML Lab');
    importBtn.type = 'button';
    importBtn.addEventListener('click', () => openImport?.({ kind: 'diagram' }));
    batchBar.append(batchBtn, importBtn);
    if (window.StemLabManager) {
      const manager = el('button','chip-btn','เปิดหน้าจัดการ Lab');
      manager.type = 'button';
      manager.addEventListener('click',()=>window.StemStudyHome.navigate('lab-manager'));
      batchBar.append(manager);
    }
    if (typeof openUnassignedLabs === 'function') {
      const unassigned = el('button', 'chip-btn', 'Lab ที่ยังไม่จัดบท');
      unassigned.type = 'button';
      unassigned.addEventListener('click', () => openUnassignedLabs());
      batchBar.append(unassigned);
    }

    filterForm.append(qInput, chapSel, colSel, findBtn);

    const version=el('select','compact-select');
    version.append(new Option('Schema v1','1'),new Option('Schema v2 · Step-linked','2'));
    const scope=el('select','compact-select');
    scope.append(new Option('Personal Vault','personal_vault'),new Option('Shared','shared'));
    scope.hidden=true;version.onchange=()=>{scope.hidden=version.value!=='2';};
    batchBar.append(version,scope);
    const v2Options=()=>version.value==='2'?{schema_version:2,visibility_scope:scope.value}:{};
    const statusLine = el('p', 'hint', '');
    const listWrap = el('div', 'lq-list');
    const pagerWrap = el('div', 'tools');

    shell.append(head, tabBar, filterForm, batchBar, statusLine, listWrap, pagerWrap);

    function syncBatchBtn() {
      const n = state.selected.size;
      batchBtn.textContent = `คัดลอก Prompt ชุด (เลือก ${n}/5 ข้อ)`;
      batchBtn.disabled = n === 0;
    }

    batchBtn.addEventListener('click', async () => {
      const ids = [...state.selected].slice(0, 5);
      if (!ids.length) return;
      batchBtn.disabled = true;
      statusLine.textContent = 'กำลังสร้าง Prompt ชุดสำหรับ AI ขนาดใหญ่...';
      try {
        const data = await api('/lab-queue/batch-prompt', requestOptions('POST', { question_ids: ids, ...v2Options() }));
        statusLine.textContent = '';
        const dlg = document.createElement('dialog');
        dlg.className = 'hub-dialog';
        dlg.setAttribute('aria-label', 'Batch Lab Prompt');
        const dHead = el('div', 'dialog-title');
        dHead.append(el('h2', '', `Batch Prompt สำหรับ ${data.count} ข้อ (~${data.estimated_tokens} tokens)`), (() => {
          const b = el('button', '', 'ปิด'); b.type = 'button'; b.addEventListener('click', () => dlg.close()); return b;
        })());
        const ta = document.createElement('textarea');
        ta.rows = 16;
        ta.readOnly = true;
        ta.className = 'mono-input';
        ta.value = data.prompt;
        const dTools = el('div', 'tools');
        const copyB = el('button', 'primary', 'คัดลอก Prompt ทั้งหมด');
        copyB.type = 'button';
        const dMsg = el('span', 'hint', '');
        copyB.addEventListener('click', async () => {
          await navigator.clipboard.writeText(ta.value);
          dMsg.textContent = 'คัดลอกแล้ว · นำไปวางใน Claude / ChatGPT / Gemini แล้วเอา JSON มากดนำเข้า';
        });
        const impB = el('button', '', 'นำเข้า JSON ผลลัพธ์เลย');
        impB.type = 'button';
        impB.addEventListener('click', () => {
          dlg.close();
          openImport?.({ kind: data.schema_version===2?'solution_bundle':'diagram', chapter_id: data.chapter_id });
        });
        dTools.append(copyB, impB, dMsg);
        dlg.append(dHead, ta, dTools);
        document.body.append(dlg);
        dlg.addEventListener('close', () => dlg.remove(), { once: true });
        dlg.showModal();
      } catch (err) {
        statusLine.textContent = message ? message(err) : err.message;
      } finally {
        syncBatchBtn();
      }
    });

    async function loadList(resetOffset = false) {
      if (resetOffset) state.offset = 0;
      statusLine.textContent = 'กำลังโหลดรายการคัดกรอง...';
      if (window.StemLoader) {
        listWrap.replaceChildren(window.StemLoader.skeletonList(4, 'กำลังจัดอันดับและดึงโจทย์ที่เหมาะทำ Lab…'));
      }
      const qs = new URLSearchParams(Object.entries({
        tab: state.tab,
        subject_id: (state.chapterId || state.collectionId) ? '' : state.subjectId,
        chapter_id: state.chapterId,
        collection_id: state.collectionId,
        q: state.q,
        limit: '20',
        offset: String(state.offset)
      }).filter(([, v]) => v !== ''));
      let data;
      let handoffs=[];try{const r=await fetch('/bff/learning-handoffs');if(r.ok)handoffs=(await r.json()).data||[];}catch{}
      head.after(portalQueue);portalQueue.replaceChildren(el('h3','จุดบอดรอสร้างภาพจำลองจาก Portal'));
      if(!handoffs.length)portalQueue.append(el('p','ไม่มีรายการ หรือคิว Portal ยังไม่พร้อม'));
      for(const entry of handoffs.filter(h=>h.status!=='skipped')){
        const card=el('article','callout');card.append(el('strong',entry.content.recall_prompt),el('p',entry.content.own_summary));
        for(const c of entry.citations||[]){if(c.deep_link_url!=='https://tpwork.site/learning/citations/'+c.citation_id)continue;const a=el('a','pill-tag',c.source_title+' · '+(c.printed_page_number||c.page_number||'')+' · '+(c.item_number||''));a.href=c.deep_link_url;a.target='_blank';a.rel='noopener';card.append(a);}
        const b=el('button','primary',entry.status==='ready'?'เปิด Lab':'สร้าง Lab (4-Key AI)');b.type='button';b.onclick=async()=>{
          b.disabled=true;try{
            if(entry.status!=='ready'){await api('/lab-queue/'+entry.question_id+'/generate',requestOptions('POST',{visibility:'always'}));await fetch('/bff/learning-handoffs/'+entry.handoff_id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'ready'})});}
            await onLaunchQuestion?.({id:entry.question_id});await loadList(false);
          }catch(e){statusLine.textContent=message?message(e):e.message;}finally{b.disabled=false;}
        };card.append(b);portalQueue.append(card);
      }
      try {
        data = await api('/lab-queue?' + qs.toString());
      } catch (err) {
        const is404 = err?.message === 'HTTP_404' || /404/.test(String(err?.message || ''));
        const errText = is404
          ? 'Backend 3PMock ยังไม่มี endpoint /stem/lab-queue (HTTP 404) — ต้องอัปเดต container 3pmock-backoffice บน Proxmox ให้ตรงกับ 3PSTEM v3.5.0 ก่อนจึงจะโหลดคิวคัดกรองได้'
          : (message ? message(err) : err.message);
        statusLine.textContent = errText;
        listWrap.replaceChildren(window.StemLoader
          ? window.StemLoader.errorCard(errText, () => loadList(resetOffset))
          : el('section', 'callout is-warning', errText));
        pagerWrap.replaceChildren();
        return;
      }
      statusLine.textContent = '';

      const counts = data.counts || {};
      const tabDefs = [
        ['recommended', `แนะนำ (${Number(counts.recommended || 0).toLocaleString('th-TH')})`],
        ['queued', `คิวรอสร้าง (${Number(counts.queued || 0).toLocaleString('th-TH')})`],
        ['ready', `มี Lab แล้ว (${Number(counts.ready || 0).toLocaleString('th-TH')})`],
        ['skipped', `ข้าม (${Number(counts.skipped || 0).toLocaleString('th-TH')})`]
      ];
      tabBar.replaceChildren(...tabDefs.map(([tid, lbl]) => {
        const b = el('button', 'chip-btn', lbl);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(state.tab === tid));
        b.addEventListener('click', () => {
          state.tab = tid;
          state.selected.clear();
          syncBatchBtn();
          loadList(true).catch(e => { statusLine.textContent = message(e); });
        });
        return b;
      }));

      listWrap.replaceChildren();
      const items = data.items || [];
      if (!items.length) {
        listWrap.append(el('p', 'hint', 'ไม่พบรายการในสถานะนี้ ลองเลือกบทเรียนอื่นหรือชุดข้อสอบอื่น'));
        pagerWrap.replaceChildren();
        return;
      }

      for (const item of items) {
        const card = el('article', 'lq-row');
        const headRow = el('div', 'lq-row-head');

        const leftMeta = el('div', 'question-meta');
        const cb = el('input');
        cb.type = 'checkbox';
        cb.checked = state.selected.has(item.id);
        cb.setAttribute('aria-label', `เลือกข้อ ${item.id} เข้า Batch Prompt`);
        cb.addEventListener('change', () => {
          if (cb.checked) {
            if (state.selected.size >= 5) {
              cb.checked = false;
              statusLine.textContent = 'เลือกสร้าง Batch Prompt ได้สูงสุดครั้งละ 5 ข้อเพื่อคุมคุณภาพโค้ดของ AI';
              return;
            }
            state.selected.add(item.id);
          } else {
            state.selected.delete(item.id);
          }
          syncBatchBtn();
        });

        const scoreBadge = el('span', 'pill-tag lq-score-badge tabular-num', `Potential ${item.potential_score}/100`);
        const renBadge = el('span', 'pill-tag is-subtle', RENDERER_NAMES[item.suggested_renderer] || item.suggested_renderer);
        leftMeta.append(cb, scoreBadge, renBadge);
        const qRef = window.StemLabManager?.questionRef(item.id);
        if (qRef) leftMeta.append(qRef);
        if (item.collection_title) leftMeta.append(el('span', 'pill-tag', item.collection_title));
        if (item.contest_name) leftMeta.append(el('span', 'pill-tag is-subtle', item.contest_name));
        if (item.stem_chapter_id) leftMeta.append(el('span', 'pill-tag is-subtle', item.stem_chapter_id));
        if (item.diagram_count > 0) leftMeta.append(el('span', 'pill-tag', `มี ${item.diagram_count} Lab`));

        const langWrap = el('div', 'tools');
        const hasTh = Boolean(item.translation?.content_th);
        if (!state.langMap.has(item.id)) state.langMap.set(item.id, hasTh ? 'th' : 'en');
        const trBtn = el('button', 'chip-btn', hasTh ? (state.langMap.get(item.id) === 'th' ? 'ดูต้นฉบับ EN' : 'ดูฉบับแปลไทย') : 'แปลไทย (ข้อนี้)');
        trBtn.type = 'button';
        langWrap.append(trBtn);

        headRow.append(leftMeta, langWrap);

        const reasonEl = el('p', 'hint', `เหตุผลแนะนำ: ${item.reason || 'เหมาะสร้างแผนภาพประกอบ'}`);
        const bodyEl = el('div', 'lq-row-body');
        const paintText = () => {
          const showTh = state.langMap.get(item.id) === 'th' && item.translation?.content_th;
          const rawTxt = showTh ? item.translation.content_th : (item.content || '');
          bodyEl.innerHTML = `<div class="lq-stem">${renderMath(rawTxt.slice(0, 750))}${rawTxt.length > 750 ? '...' : ''}</div>`;
        };
        paintText();

        trBtn.addEventListener('click', async () => {
          if (item.translation?.content_th) {
            const nextL = state.langMap.get(item.id) === 'th' ? 'en' : 'th';
            state.langMap.set(item.id, nextL);
            trBtn.textContent = nextL === 'th' ? 'ดูต้นฉบับ EN' : 'ดูฉบับแปลไทย';
            paintText();
            return;
          }
          trBtn.disabled = true;
          trBtn.textContent = 'กำลังแปล...';
          try {
            const trRes = await api(`/questions/${item.id}/translate`, requestOptions('POST', { scope: 'question' }));
            item.translation = trRes.translation;
            state.langMap.set(item.id, 'th');
            trBtn.textContent = 'ดูต้นฉบับ EN';
            paintText();
          } catch (err) {
            trBtn.textContent = 'แปลไม่สำเร็จ';
            statusLine.textContent = message ? message(err) : err.message;
          } finally {
            trBtn.disabled = false;
          }
        });

        const linked=handoffs.find(h=>Number(h.question_id)===Number(item.id));
        const actRow = el('div', 'tools lq-actions');
        if(linked){
          const refs=el('div','tools');refs.append(el('span','pill-tag','Portal · จุดบอด'));
          for(const c of linked.citations||[]){if(c.deep_link_url!=='https://tpwork.site/learning/citations/'+c.citation_id)continue;const a=el('a','pill-tag',c.source_title+' · '+(c.printed_page_number||c.page_number||'')+' · '+(c.item_number||''));a.href=c.deep_link_url;a.target='_blank';a.rel='noopener';refs.append(a);}
          actRow.append(refs);
        }
        const aiBtn = el('button', 'primary', 'สร้าง Lab (4-Key AI)');
        aiBtn.type = 'button';
        aiBtn.addEventListener('click', async () => {
          aiBtn.disabled = true;
          aiBtn.textContent = 'กำลังสร้าง Lab...';
          try {
            const genRes = await api(`/lab-queue/${item.id}/generate`, requestOptions('POST', version.value==='2'?v2Options():{ renderer: item.suggested_renderer, visibility: 'always' }));
            if(genRes.schema_version===2){
              openImport?.({source:genRes.source,kind:'solution_bundle',question_id:item.id});
              aiBtn.textContent='สร้าง Lab (4-Key AI)';aiBtn.disabled=false;return;
            }
            item.diagram_count = (item.diagram_count || 0) + 1;
            item.queue_status = 'ready';
            if(linked)await fetch('/bff/learning-handoffs/'+linked.handoff_id,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'ready'})}).catch(()=>{});
            if (genRes.diagram) {
              item.diagrams = [genRes.diagram, ...(item.diagrams || [])];
            }
            statusLine.textContent = `สร้าง Lab เข้าข้อ #${item.id} ด้วย ${genRes.model || 'AI Engine'} เรียบร้อย`;
            onRefresh?.();
            await loadList(false);
          } catch (err) {
            if(err.data?.schema_version===2&&err.data.source)openImport?.({source:err.data.source,kind:'solution_bundle',question_id:item.id});
            aiBtn.textContent = 'สร้าง Lab (4-Key AI)';
            aiBtn.disabled = false;
            const baseMsg = message ? message(err) : err.message;
            statusLine.textContent = err.data?.detail ? `${baseMsg}: ${err.data.detail}` : baseMsg;
          }
        });

        const pBtn = el('button', '', 'สร้าง Lab ด้วย AI');
        pBtn.type = 'button';
        pBtn.addEventListener('click', () => openPrompt?.(item, version.value==='2'?'solution_bundle_v2':'interactive_model'));

        const impBtn = el('button', '', 'วาง/ลาก .html');
        impBtn.type = 'button';
        impBtn.addEventListener('click', () => {
          if (window.StemLabManager?.openHtmlUpload) {
            window.StemLabManager.openHtmlUpload({ question_id: item.id }, () => loadList(false));
          } else {
            openImport?.({ kind: 'diagram', question_id: item.id });
          }
        });

        const launchBtn = el('button', '', 'เปิด หน้าจอฝึกโจทย์คู่กับ Lab');
        launchBtn.type = 'button';
        launchBtn.addEventListener('click', async () => {
          launchBtn.disabled = true;
          const prevLabel = launchBtn.textContent;
          launchBtn.textContent = 'กำลังเปิด Lab...';
          try {
            await onLaunchQuestion?.(item);
          } finally {
            launchBtn.disabled = false;
            launchBtn.textContent = prevLabel;
          }
        });

        actRow.append(aiBtn, pBtn, impBtn, launchBtn);
        if (item.diagrams?.length && typeof openLabScope === 'function') {
          const select = el('select', 'compact-select');
          select.setAttribute('aria-label', 'เลือก Lab ที่จะจัดขอบเขต');
          for (const diagram of item.diagrams) select.add(new Option([diagram.lab_code,diagram.spec.title || diagram.renderer].filter(Boolean).join(' · '), diagram.id));
          const current = () => item.diagrams.find(diagram => String(diagram.id) === select.value);
          const promote = el('button', '', 'โปรโมตเป็น Lab ประจำบท');
          promote.type = 'button';
          promote.addEventListener('click', () => openLabScope(current(), 'chapter', () => loadList()));
          const link = el('button', '', 'ผูกเพิ่มกับข้อคล้ายกัน');
          link.type = 'button';
          link.addEventListener('click', () => openLabScope(current(), 'template', () => loadList()));
          const codeHost = el('span','lab-queue-code');
          const remove = el('button','btn-quiet is-danger','ลบ Lab');
          remove.type = 'button';
          const status = el('span','hint');
          status.setAttribute('role','status');
          const paintCode = () => {
            const diagram = current();
            const code = window.StemLabManager?.reference(diagram?.lab_code);
            codeHost.replaceChildren(...(code ? [code] : []));
            remove.disabled = promote.disabled = link.disabled = !diagram?.can_manage;
          };
          select.addEventListener('change',paintCode);
          remove.addEventListener('click',async()=>{
            const diagram = current();
            remove.disabled = true;
            try {
              if (!await window.StemLabManager.confirmDelete([diagram])) return;
              await api('/diagrams/'+diagram.id,{method:'DELETE'});
              window.StemLabManager.notifyChange();
              await loadList();
            } catch (error) { status.textContent = message ? message(error) : error.message; }
            finally { paintCode(); }
          });
          paintCode();
          actRow.append(select,codeHost,promote,link,remove,status);
        }

        if (state.tab === 'recommended') {
          const qBtn = el('button', 'btn-quiet', '+ ใส่คิว');
          qBtn.type = 'button';
          qBtn.addEventListener('click', async () => {
            await api('/lab-queue', requestOptions('POST', { question_id: item.id, status: 'queued' }));
            await loadList(false);
          });
          const skBtn = el('button', 'btn-quiet', 'ข้าม');
          skBtn.type = 'button';
          skBtn.addEventListener('click', async () => {
            await api('/lab-queue', requestOptions('POST', { question_id: item.id, status: 'skipped' }));
            await loadList(false);
          });
          actRow.append(qBtn, skBtn);
        } else if (state.tab === 'queued' || state.tab === 'skipped') {
          const rmBtn = el('button', 'btn-quiet', 'นำออกจากรายการ');
          rmBtn.type = 'button';
          rmBtn.addEventListener('click', async () => {
            await api('/lab-queue/' + item.id, { method: 'DELETE' });
            await loadList(false);
          });
          actRow.append(rmBtn);
        }

        card.append(headRow, reasonEl, bodyEl, actRow);
        listWrap.append(card);
      }

      pagerWrap.replaceChildren();
      if (state.offset > 0) {
        const prevB = el('button', '', '← หน้าก่อนหน้า');
        prevB.type = 'button';
        prevB.addEventListener('click', () => { state.offset = Math.max(0, state.offset - 20); loadList(false); });
        pagerWrap.append(prevB);
      }
      if (data.has_more) {
        const nextB = el('button', '', 'ถัดไป →');
        nextB.type = 'button';
        nextB.addEventListener('click', () => { state.offset += 20; loadList(false); });
        pagerWrap.append(nextB);
      }
    }

    filterForm.addEventListener('submit', e => {
      e.preventDefault();
      state.q = qInput.value.trim();
      state.chapterId = chapSel.value;
      state.collectionId = colSel.value;
      loadList(true).catch(err => { statusLine.textContent = message(err); });
    });

    await loadList(true);
  }

  host.StemLabQueue = { render };
})(window);
