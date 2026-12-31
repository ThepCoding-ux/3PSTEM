(function (host) {
  'use strict';
  // Hybrid AI Generation Studio (Auto-Fill Context + Gear 1 Fast API + Gear 2 Copy-Paste Prompt Bridge)

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function makeBtn(label, onClick, cls = '') {
    const b = el('button', label, cls);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function open(initial = {}, onSaved = () => {}) {
    const { body, dialog } = host.drawer('Hybrid AI Lab Studio (Dual-Mode Workbench / Solution)');
    dialog.classList.add('resource-add-dialog');

    const tabs = el('div', '', 'resource-modal-tabs');
    const gear2Btn = makeBtn('เกียร์ 2: Copy-Paste Prompt Bridge', () => switchGear('copy'), 'chip-btn');
    const gear1Btn = makeBtn('เกียร์ 1: Internal Fast API', () => switchGear('api'), 'chip-btn');
    tabs.append(gear2Btn, gear1Btn);

    const ctxForm = el('div', '', 'lab-manager-form');
    const initialScope = ['question', 'chapter', 'general'].includes(initial.scope)
      ? initial.scope
      : (initial.question_id ? 'question' : (initial.chapter_id ? 'chapter' : 'general'));
    const scopeSel = host.field(ctxForm, 'ขอบเขตการผูก Lab (Scope)', host.dropdown([
      ['question', 'แล็บประจำข้อ (Question Lab) — ผูกเฉพาะโจทย์ข้อนี้'],
      ['chapter', 'แล็บประจำบท (Chapter Lab) — ใช้ร่วมกันทั้งบท'],
      ['general', 'เครื่องมือทั่วไป / Lab Studio — แสดงในคลังกลาง']
    ], initialScope));

    const picker = host.targetPicker(ctxForm, {
      subject_id: initial.subject_id || '',
      chapter_id: initial.chapter_id || ''
    }, { chapterOnly: true });
    const qIdIn = host.field(ctxForm, 'รหัสโจทย์ (question_id สำหรับแล็บประจำข้อ)', host.input('number', initialScope === 'question' ? (initial.question_id || '') : ''));
    const qIdRow = qIdIn.closest('label') || qIdIn;
    const syncScopeVisibility = () => {
      const sc = scopeSel.value;
      qIdRow.hidden = sc !== 'question';
      if (sc !== 'question') qIdIn.value = '';
      else if (!qIdIn.value && initial.question_id) qIdIn.value = String(initial.question_id);
    };
    scopeSel.addEventListener('change', syncScopeVisibility);
    syncScopeVisibility();
    const depthSel = host.field(ctxForm, 'ระดับความลึก', host.dropdown([
      ['L1_BASIC', 'L1 พื้นฐาน'],
      ['L2_HS', 'L2 ม.ปลาย'],
      ['L3_OLYMPIAD', 'L3 โอลิมปิก'],
      ['L4_UNI', 'L4 มหาวิทยาลัย']
    ], initial.depth_level || 'L2_HS'));
    const kindSel = host.field(ctxForm, 'ประเภท Lab', host.dropdown([
      ['2d_problem_lab', '2D Dual-Mode Problem Lab'],
      ['procedural_3d', 'Procedural 3D (Math/Physics Stem3D)'],
      ['interactive_tool', 'Interactive Tool']
    ], initial.lab_kind || '2d_problem_lab'));
    const conceptIn = host.field(ctxForm, 'หัวข้อ / แนวคิด (Auto-Fill จากโจทย์ได้)', host.input('text', initial.concept || initial.question?.title || ''));
    const qContentIn = host.field(ctxForm, 'ข้อความโจทย์ / รายละเอียด', document.createElement('textarea'));
    qContentIn.rows = 3;
    qContentIn.value = initial.question?.content || initial.question_content || '';

    const targetSummary = el('section', '', 'ai-version-target');
    targetSummary.setAttribute('aria-label', 'โจทย์ที่จะบันทึก Lab');
    const saveSettings = el('div', '', 'ai-version-save');
    const saveMode = host.field(saveSettings, 'วิธีบันทึก Lab', host.dropdown([['', 'เลือกวิธีบันทึก']]));
    const targetStatus = el('p', '', 'hint');
    targetStatus.setAttribute('role', 'status');
    let lookup;
    let targetInfo;
    let inspectedQuestionId;
    let commitButton;
    function syncCommit() {
      if (!commitButton) return;
      commitButton.disabled = scopeSel.value === 'question' && (!targetInfo ||
        Number(qIdIn.value) !== targetInfo.id || (targetInfo.versions.length > 0 && !saveMode.value));
    }
    saveMode.addEventListener('change', syncCommit);
    async function inspectTarget() {
      lookup?.abort();
      targetInfo = null;
      saveSettings.hidden = true;
      targetSummary.replaceChildren();
      targetSummary.hidden = scopeSel.value !== 'question';
      syncCommit();
      if (targetSummary.hidden) return;
      targetSummary.append(targetStatus);
      const id = Number(qIdIn.value);
      if (!Number.isSafeInteger(id) || id < 1) {
        targetStatus.textContent = 'ระบุ Q# เพื่อดูโจทย์ก่อนบันทึก';
        return;
      }
      targetStatus.textContent = 'กำลังตรวจสอบ Q#' + id + '…';
      const request = new AbortController();
      lookup = request;
      try {
        const [questions, labs] = await Promise.all([
          host.api('/questions?question_id=' + id, { signal: request.signal }),
          host.api('/questions/' + id + '/labs?admin_preview=1', { signal: request.signal })
        ]);
        if (request.signal.aborted) return;
        const q = questions.items?.[0];
        if (!q) throw new Error('ไม่พบโจทย์ Q#' + id);
        targetInfo = { id, subject_id: q.stem_subject_id, chapter_id: q.stem_chapter_id,
          versions: labs.versions || [], primary: labs.versions?.find(item => item.is_primary) };
        if (inspectedQuestionId !== id) {
          if (Number(initial.question_id) !== id) {
            conceptIn.value = q.title || '';
            qContentIn.value = q.content || '';
          }
          if (q.stem_subject_id && [...picker.subject.options].some(option => option.value === q.stem_subject_id)) {
            picker.subject.value = q.stem_subject_id;
            picker.subject.dispatchEvent(new Event('change'));
            if (q.stem_chapter_id) picker.chapter.value = q.stem_chapter_id;
          }
          inspectedQuestionId = id;
        }
        const heading = el('h3', 'Q#' + id + ' · ' + (q.title || 'โจทย์ที่จะบันทึก'), '');
        const stem = el('div', '', 'ai-version-stem');
        host.StemMath?.renderInto(stem, q.content || q.title);
        if (!host.StemMath) stem.textContent = q.content || q.title;
        targetSummary.replaceChildren(heading, stem);
        if (q.choices?.length) {
          const choices = el('ul', '', 'ai-version-choices');
          for (const choice of q.choices) {
            const text = typeof choice === 'object' ? choice?.text ?? choice?.content ?? '' : choice;
            const li = el('li', text);
            host.StemMath?.renderInto(li, text);
            choices.append(li);
          }
          targetSummary.append(choices);
        }
        if (targetInfo.versions.length) {
          saveMode.replaceChildren(new Option('เลือกวิธีบันทึก', ''),
            new Option('บันทึกเป็นเวอร์ชันใหม่ (v' + labs.next_version_no + ' และตั้งเป็นหลัก)', 'new_version'));
          if (targetInfo.primary) saveMode.append(new Option('แทนที่เวอร์ชันปัจจุบัน (ไม่สร้างซ้ำ)', 'replace_active'));
          saveMode.value = '';
          saveSettings.hidden = false;
        }
        syncCommit();
      } catch (error) {
        if (!request.signal.aborted) targetStatus.textContent = host.message ? host.message(error) : error.message;
      }
    }
    function changeTarget() {
      renderLivePreview(null);
      inspectTarget();
    }
    scopeSel.addEventListener('change', changeTarget);
    qIdIn.addEventListener('input', changeTarget);

    const gearPanel = el('div', '', 'ai-studio-gear');
    const previewHost = el('div', '', 'ai-studio-preview');
    const warnBox = el('div', '', 'callout is-warning');
    warnBox.hidden = true;
    const status = el('p', '', 'hint');
    status.setAttribute('role', 'status');

    let latestCandidate = null;
    let activePreview = null;

    function readContext() {
      const target = picker.read();
      const scope = scopeSel.value || 'question';
      const qVal = Number(qIdIn.value);
      const matchedQuestion = scope === 'question' && targetInfo?.id === qVal ? targetInfo : null;
      return {
        scope,
        subject_id: (matchedQuestion ? matchedQuestion.subject_id : target.subject_id) || '',
        chapter_id: (matchedQuestion ? matchedQuestion.chapter_id : target.chapter_id) || '',
        question_id: (scope === 'question' && Number.isSafeInteger(qVal) && qVal > 0) ? qVal : null,
        depth_level: depthSel.value,
        lab_kind: kindSel.value,
        concept: conceptIn.value.trim(),
        question_content: qContentIn.value.trim()
      };
    }

    function showWarnings(warnings) {
      if (Array.isArray(warnings) && warnings.length) {
        warnBox.hidden = false;
        warnBox.textContent = 'คำเตือนความปลอดภัย/Anti-Spoiler: ' + warnings.join(' · ');
      } else {
        warnBox.hidden = true;
        warnBox.textContent = '';
      }
    }

    function renderLivePreview(candidate) {
      activePreview?.dispose?.();
      activePreview = null;
      previewHost.replaceChildren();
      commitButton = null;
      latestCandidate = candidate;
      if (!candidate) return;

      const head = el('div', '', 'tools ai-studio-preview-head');
      head.append(el('h4', 'Live Split Preview: ' + (candidate.title || 'Dual-Mode Lab')));
      let saving = false;
      const saveBtn = makeBtn('ยืนยันและบันทึกเข้าคลัง', async btn => {
        if (saving) return;
        saving = true;
        btn.disabled = true;
        status.textContent = 'กำลังบันทึก...';
        let savedOk = false;
        try {
          const ctx = readContext();
          if (ctx.scope === 'chapter' && !ctx.chapter_id) {
            throw new Error('กรุณาเลือกบทเรียนสำหรับแล็บประจำบท');
          }
          if (ctx.scope === 'question' && !ctx.question_id) {
            throw new Error('กรุณาระบุรหัสโจทย์สำหรับแล็บประจำข้อ หรือสลับขอบเขตเป็นแล็บประจำบท');
          }
          if (ctx.scope === 'question' && (!targetInfo || targetInfo.id !== ctx.question_id ||
            (targetInfo.versions.length && !saveMode.value))) {
            throw new Error('ตรวจสอบโจทย์และเลือกวิธีบันทึกก่อน');
          }
          const bindings = [];
          if (ctx.scope === 'question' && ctx.question_id) {
            bindings.push({
              question_id: ctx.question_id,
              subject_id: ctx.subject_id || null,
              chapter_id: ctx.chapter_id || null,
              binding_role: 'workbench'
            });
          } else if (ctx.scope === 'chapter' && ctx.chapter_id) {
            bindings.push({
              subject_id: ctx.subject_id || null,
              chapter_id: ctx.chapter_id,
              question_id: null,
              binding_role: 'chapter_lab'
            });
          } else if (ctx.subject_id || ctx.chapter_id) {
            bindings.push({
              subject_id: ctx.subject_id || null,
              chapter_id: ctx.chapter_id || null,
              question_id: null,
              binding_role: 'reference'
            });
          }
          const saved = await host.api('/registry', host.requestOptions('POST', {
            scope: ctx.scope,
            subject_id: ctx.subject_id || null,
            chapter_id: ctx.chapter_id || null,
            question_id: ctx.scope === 'question' ? ctx.question_id : null,
            resource_kind: candidate.resource_kind || ctx.lab_kind || '2d_problem_lab',
            depth_level: candidate.depth_level || ctx.depth_level || 'L2_HS',
            title: candidate.title,
            summary_th: candidate.summary_th || '',
            ...(ctx.scope === 'question' ? {
              save_mode: targetInfo.versions.length ? saveMode.value : 'new_version',
              expected_lab_key: saveMode.value === 'replace_active' ? targetInfo.primary?.lab_key : undefined
            } : {}),
            workbench_spec: candidate.workbench_spec || {},
            solution_spec: candidate.solution_spec || {},
            bindings
          }));
          if (ctx.scope === 'question' && ctx.question_id) {
            if (host.StemLabQueueSync?.setStatus) {
              host.StemLabQueueSync.setStatus(ctx.question_id, 'has_lab', { resource: saved?.resource });
            } else if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
              host.dispatchEvent(new CustomEvent('3pstem:lab-queue-changed', {
                detail: { question_id: ctx.question_id, status: 'has_lab', resource: saved?.resource }
              }));
            }
          } else if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            host.dispatchEvent(new CustomEvent('3pstem:lab-queue-changed', {
              detail: { chapter_id: ctx.chapter_id, scope: ctx.scope, status: 'chapter_lab', resource: saved?.resource }
            }));
          }
          savedOk = true;
          host.StemStudyHome?.toast?.(ctx.scope === 'chapter' ? 'บันทึกแล็บประจำบทเรียบร้อยแล้ว' : 'บันทึก Dual-Mode Lab เรียบร้อยแล้ว');
          onSaved(saved);
          dialog.close();
        } catch (err) {
          status.textContent = host.message ? host.message(err) : String(err?.message || err);
          if (err?.message === 'ACTIVE_LAB_CHANGED') inspectTarget();
        } finally {
          if (!savedOk) {
            saving = false;
            syncCommit();
          }
        }
      }, 'primary');
      commitButton = saveBtn;
      syncCommit();
      head.append(saveBtn);
      previewHost.append(head);

      const viewerSlot = el('div', '', '');
      previewHost.append(viewerSlot);
      if (host.StemDualLabViewer?.mount) {
        activePreview = host.StemDualLabViewer.mount(viewerSlot, {
          title: candidate.title,
          solution_unlocked: true,
          has_solution_lab: true,
          workbench_spec: candidate.workbench_spec || {},
          solution_spec: candidate.solution_spec || {}
        }, { showLockBanner: false });
      }
    }

    function switchGear(gear) {
      gear2Btn.setAttribute('aria-pressed', String(gear === 'copy'));
      gear1Btn.setAttribute('aria-pressed', String(gear === 'api'));
      gearPanel.replaceChildren();

      if (gear === 'copy') {
        const promptArea = document.createElement('textarea');
        promptArea.rows = 6;
        promptArea.readOnly = true;
        promptArea.className = 'mono-input';
        promptArea.hidden = true;

        const copyBtn = makeBtn('คัดลอกพรอมต์เต็ม (1-Click)', async btn => {
          btn.disabled = true;
          status.textContent = 'กำลังสร้างพรอมต์...';
          try {
            const res = await host.api('/studio/build-prompt', host.requestOptions('POST', readContext()));
            promptArea.value = res.prompt || '';
            promptArea.hidden = false;
            try {
              await navigator.clipboard.writeText(res.prompt || '');
              status.textContent = `คัดลอกพรอมต์แล้ว (~${res.estimated_tokens || 0} tokens) — นำไปวางใน AI ตัวใหญ่แล้วคัดลอก JSON กลับมาวางด้านล่าง`;
            } catch {
              promptArea.select();
              status.textContent = 'สร้างพรอมต์แล้ว (กด Ctrl/Cmd+C เพื่อคัดลอก)';
            }
          } catch (err) {
            status.textContent = host.message ? host.message(err) : String(err?.message || err);
          } finally {
            btn.disabled = false;
          }
        }, 'primary');

        const pasteArea = host.field(gearPanel, 'วางผลลัพธ์ JSON (รองรับ Markdown ```json ... ```)', document.createElement('textarea'));
        pasteArea.rows = 7;
        pasteArea.className = 'mono-input';
        const valBtn = makeBtn('ตรวจสอบ & Live Split Preview', async btn => {
          btn.disabled = true;
          status.textContent = 'กำลังตรวจสอบ JSON...';
          try {
            const res = await host.api('/studio/validate-paste', host.requestOptions('POST', { raw: pasteArea.value }));
            showWarnings(res.warnings);
            if (!res.valid) {
              status.textContent = 'พบข้อผิดพลาด: ' + (res.errors || []).join(' · ');
              renderLivePreview(null);
              return;
            }
            status.textContent = 'JSON ถูกต้อง — ทดสอบสลับ Workbench / Solution ด้านล่างแล้วกดบันทึก';
            renderLivePreview(res.parsed);
          } catch (err) {
            status.textContent = host.message ? host.message(err) : String(err?.message || err);
          } finally {
            btn.disabled = false;
          }
        }, 'primary');

        gearPanel.prepend(copyBtn, promptArea);
        gearPanel.append(valBtn);
      } else {
        const batchIn = host.field(gearPanel, 'Batch question_ids (ไม่บังคับ, คั่นด้วยจุลภาค สูงสุด 5 ข้อ)', host.input('text', ''));
        const genBtn = makeBtn('สร้างด้วย Internal AI (4-Key Engine)', async btn => {
          btn.disabled = true;
          status.textContent = 'กำลังเรียก Internal AI...';
          try {
            const ctx = readContext();
            const batchIds = batchIn.value.split(',').map(s => Number(s.trim())).filter(n => Number.isSafeInteger(n) && n > 0).slice(0, 5);
            const payload = batchIds.length ? { ...ctx, question_ids: batchIds } : ctx;
            const res = await host.api('/studio/generate-lab', host.requestOptions('POST', payload));
            const first = (res.results || [])[0];
            if (first) {
              showWarnings(first.warnings);
              renderLivePreview(first);
              status.textContent = `สร้างสำเร็จ ${res.count || 1} รายการ ด้วย ${first.model || 'AI'}`;
            }
          } catch (err) {
            if (err?.message === 'STEM_AI_BUDGET_CAP') {
              status.textContent = 'งบประมาณ AI ภายในเดือนนี้เต็มแล้ว (STEM_AI_BUDGET_CAP) — สลับไปใช้เกียร์ 2 (Copy-Paste Prompt Bridge) ได้ทันที';
              gearPanel.append(makeBtn('สลับไปเกียร์ 2 ทันที', () => switchGear('copy'), 'primary'));
            } else {
              status.textContent = host.message ? host.message(err) : String(err?.message || err);
            }
          } finally {
            btn.disabled = false;
          }
        }, 'primary');
        gearPanel.append(genBtn);
      }
    }

    dialog.addEventListener('close', () => {
      lookup?.abort();
      activePreview?.dispose?.();
      activePreview = null;
    }, { once: true });

    body.append(targetSummary, saveSettings, tabs, ctxForm, gearPanel, warnBox, status, previewHost);
    inspectTarget();
    switchGear('copy');
  }

  const api = { open };
  host.StemAiLabStudio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
