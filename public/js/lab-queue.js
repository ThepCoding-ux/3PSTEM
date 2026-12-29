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
    pathway_canvas: 'Bio Pathway',
    interactive_html: 'AI Sandbox Widget'
  };

  // Shared 1-click idempotent Lab Queue state store across /bank, /study, /lab, and Focus Runner
  const queueStatusCache = new Map();
  const normalizeQueueStatus = raw => (raw === 'has_lab' || raw === 'ready' ? 'has_lab' : (raw === 'queued' ? 'queued' : 'none'));

  function getQuestionQueueStatus(q) {
    const qid = Number(q?.id || 0);
    if (qid > 0 && queueStatusCache.has(qid)) return queueStatusCache.get(qid);
    if (q?.lab_queue_status) return normalizeQueueStatus(q.lab_queue_status);
    if (q?.has_lab || Number(q?.diagram_count || 0) > 0 || Number(q?.dual_lab_count || 0) > 0 || q?.queue_status === 'ready') return 'has_lab';
    if (q?.in_lab_queue || q?._queuedLab || q?.queue_status === 'queued') return 'queued';
    return 'none';
  }

  function applyQueueButtonVisual(btn, status, idleLabel = '+ ส่งเข้าคิว Lab') {
    if (!btn) return;
    btn.dataset.labQueueStatus = status;
    btn.classList.toggle('is-queued', status === 'queued');
    btn.classList.toggle('is-has-lab', status === 'has_lab');
    if (status === 'has_lab') {
      btn.textContent = 'มี Lab แล้ว';
      btn.disabled = false;
      btn.removeAttribute('aria-disabled');
    } else if (status === 'queued') {
      btn.textContent = 'อยู่ในคิวแล้ว';
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
    } else {
      btn.textContent = idleLabel;
      btn.disabled = false;
      btn.removeAttribute('aria-disabled');
    }
  }

  function setQuestionQueueStatus(questionId, rawStatus, extra = {}) {
    const qid = Number(questionId);
    if (!Number.isSafeInteger(qid) || qid < 1) return;
    const status = normalizeQueueStatus(rawStatus);
    queueStatusCache.set(qid, status);
    if (typeof document !== 'undefined') {
      document.querySelectorAll(`[data-lab-queue-qid="${qid}"]`).forEach(btn => {
        applyQueueButtonVisual(btn, status, btn.dataset.labQueueIdleLabel || '+ ส่งเข้าคิว Lab');
      });
    }
    if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      host.dispatchEvent(new CustomEvent('3pstem:lab-queue-changed', {
        detail: { question_id: qid, status, ...extra }
      }));
    }
  }

  function bindQueueButton(btn, q, { api, requestOptions, onOpenLab, onError, toast, idleLabel = '+ ส่งเข้าคิว Lab' } = {}) {
    const qid = Number(q?.id || 0);
    btn.type = 'button';
    btn.dataset.labQueueQid = String(qid);
    btn.dataset.labQueueIdleLabel = idleLabel;
    const initial = getQuestionQueueStatus(q);
    if (qid > 0 && initial !== 'none') queueStatusCache.set(qid, initial);
    applyQueueButtonVisual(btn, initial, idleLabel);

    btn.addEventListener('click', async () => {
      const current = getQuestionQueueStatus(q);
      if (current === 'has_lab') {
        onOpenLab?.(q);
        return;
      }
      if (current === 'queued' || btn.disabled) return;
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = 'กำลังส่งเข้าคิว...';
      try {
        const res = await api('/lab-queue/enqueue', requestOptions('POST', { question_id: qid }));
        const nextStatus = res?.already_has_lab || res?.status === 'has_lab' ? 'has_lab' : 'queued';
        q.lab_queue_status = nextStatus;
        q.in_lab_queue = nextStatus === 'queued';
        q.has_lab = nextStatus === 'has_lab' ? true : Boolean(q.has_lab);
        q._queuedLab = nextStatus === 'queued';
        setQuestionQueueStatus(qid, nextStatus);
        if (toast) {
          if (res?.already_has_lab) toast('ข้อนี้มี Lab พร้อมใช้งานแล้ว');
          else if (res?.already_queued) toast('ข้อนี้อยู่ในคิวสร้าง Lab แล้ว');
          else toast('เพิ่มเข้าคิวสร้าง Lab แล้ว');
        }
      } catch (err) {
        applyQueueButtonVisual(btn, 'none', idleLabel);
        onError?.(err);
      }
    });
    return btn;
  }

  host.StemLabQueueSync = {
    getStatus: getQuestionQueueStatus,
    setStatus: setQuestionQueueStatus,
    applyVisual: applyQueueButtonVisual,
    bindButton: bindQueueButton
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
      <p class="hint">จัดอันดับข้อสอบที่เหมาะทำแบบจำลอง 3 มิติ / เรขาคณิต / กราฟ จากทั้งคลัง 3PMock, สอวน./TMO และ Error Log เลือกส่ง Prompt ชุดไป AI ใหญ่ หรือเปิด Hybrid AI Studio เพื่อสร้างหรือวางโค้ด Lab ทันที</p>
      <div class="kpi-grid lq-kpi-strip" hidden>
        <article class="hub-kpi"><h3>แนะนำสร้าง Lab</h3><strong class="tabular-num" data-lq-kpi="recommended">0</strong></article>
        <article class="hub-kpi"><h3>มี Lab แล้ว</h3><strong class="tabular-num" data-lq-kpi="ready">0</strong></article>
        <article class="hub-kpi"><h3>คิวรอสร้าง</h3><strong class="tabular-num" data-lq-kpi="queued">0</strong></article>
      </div>
    `;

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
        const data = await api('/lab-queue/batch-prompt', requestOptions('POST', { question_ids: ids }));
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
          openImport?.({ kind: 'diagram', chapter_id: data.chapter_id });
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
      const kpiStrip = head.querySelector('.lq-kpi-strip');
      if (kpiStrip) {
        kpiStrip.hidden = false;
        for (const [k, rawNum] of [
          ['recommended', Number(counts.recommended || 0)],
          ['ready', Number(counts.ready || 0)],
          ['queued', Number(counts.queued || 0)]
        ]) {
          const targetEl = kpiStrip.querySelector(`[data-lq-kpi="${k}"]`);
          if (!targetEl) continue;
          if (window.StemMotionUX?.animateDigitReel) {
            window.StemMotionUX.animateDigitReel(targetEl, rawNum);
          } else {
            targetEl.textContent = rawNum.toLocaleString('th-TH');
          }
        }
      }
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
        if (item.stem_chapter_id) {
          const chLabel = window.StemFocusRunner?.formatChapterLabel?.(item.stem_chapter_id, taxonomy) || item.stem_chapter_id;
          leftMeta.append(el('span', 'pill-tag is-subtle', chLabel));
        }
        if (item.diagram_count > 0) leftMeta.append(el('span', 'pill-tag', `Lab ประจำข้อ (${item.diagram_count})`));
        if (Array.isArray(item.dual_labs) && item.dual_labs.length > 0) {
          leftMeta.append(el('span', 'pill-tag is-accent', `Dual-Mode Lab (${item.dual_labs.length})`));
        }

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

        // Button Diet: 2 clear primary actions per Lab Queue card
        const actRow = el('div', 'tools lq-actions');
        const studioBtn = el('button', 'primary', 'สร้าง / วางโค้ด Lab');
        studioBtn.type = 'button';
        studioBtn.addEventListener('click', () => {
          if (window.StemAiLabStudio?.open) {
            window.StemAiLabStudio.open({
              question_id: item.id,
              subject_id: item.stem_subject_id || '',
              chapter_id: item.stem_chapter_id || '',
              question: item
            }, () => {
              onRefresh?.();
              loadList(false);
            });
          } else {
            openPrompt?.(item, 'interactive_model');
          }
        });

        const launchBtn = el('button', '', 'ฝึกคู่กับ Lab');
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

        actRow.append(studioBtn, launchBtn);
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

        if (Array.isArray(item.dual_labs) && item.dual_labs.length > 0) {
          const previewDualBtn = el('button', 'chip-btn', `เปิดดู Dual-Mode Lab (${item.dual_labs[0].title || 'Lab'})`);
          previewDualBtn.type = 'button';
          previewDualBtn.addEventListener('click', async () => {
            previewDualBtn.disabled = true;
            try {
              const labsRes = await api(`/questions/${item.id}/labs?admin_preview=1`);
              const firstLab = (labsRes?.question_labs || labsRes?.items || [])[0];
              if (firstLab && host.StemDualLabViewer?.mount && host.drawer) {
                const { body, dialog } = host.drawer(`Dual-Mode Lab: ${firstLab.title || 'Q#' + item.id}`);
                const slot = el('div', '');
                body.append(slot);
                const inst = host.StemDualLabViewer.mount(slot, { ...firstLab, solution_unlocked: Boolean(labsRes.solution_unlocked) });
                dialog.addEventListener('close', () => inst?.dispose?.(), { once: true });
              } else {
                await onLaunchQuestion?.(item);
              }
            } catch (err) {
              statusLine.textContent = message ? message(err) : err.message;
            } finally {
              previewDualBtn.disabled = false;
            }
          });
          actRow.append(previewDualBtn);
        }

        if (state.tab === 'recommended') {
          const qBtn = el('button', 'btn-quiet', '+ ใส่คิว');
          bindQueueButton(qBtn, item, {
            api,
            requestOptions,
            idleLabel: '+ ใส่คิว',
            onOpenLab: () => onLaunchQuestion?.(item),
            onError: err => { statusLine.textContent = message ? message(err) : err.message; },
            toast: msg => host.StemStudyHome?.toast?.(msg)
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
            setQuestionQueueStatus(item.id, 'none');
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

    const onExternalQueueChange = () => {
      if (!shell.isConnected) {
        host.removeEventListener('3pstem:lab-queue-changed', onExternalQueueChange);
        return;
      }
      loadList(false).catch(() => {});
    };
    host.addEventListener('3pstem:lab-queue-changed', onExternalQueueChange);

    await loadList(true);
  }

  host.StemLabQueue = { render };
})(window);
