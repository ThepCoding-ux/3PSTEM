(() => {
  const scopes = {
    question_only: 'เฉพาะข้อ',
    chapter_shared: 'ประจำบท',
    template_reusable: 'แม่แบบใช้ซ้ำ'
  };
  const filters = [
    ['all','ทั้งหมด','all_count'], ['question_only','เฉพาะข้อ'], ['chapter_shared','ประจำบท'],
    ['template_reusable','แม่แบบ'], ['unassigned','ยังไม่จัดบท'], ['duplicates','ข้อที่มี Lab ซ้ำ']
  ];
  const labName = item => item.spec?.title || item.title || item.renderer;
  const control = (label, action, cls = '') => button(label, action, cls);

  function reference(value) {
    if (!value) return null;
    const copy = control(value, async () => {
      try {
        await navigator.clipboard.writeText(value);
        window.StemStudyHome?.toast?.('คัดลอก ' + value + ' แล้ว');
      } catch {
        window.prompt('คัดลอกรหัสอ้างอิง',value);
      }
    }, 'lab-ref');
    copy.setAttribute('aria-label','คัดลอก ' + value);
    copy.title = 'คัดลอก ' + value;
    return copy;
  }

  function questionRef(id) {
    return Number.isSafeInteger(Number(id)) && Number(id)>0 ? reference('Q#'+id) : null;
  }

  function confirmDelete(items) {
    return new Promise(resolve => {
      const {body,dialog} = drawer(items.length > 1 ? 'ลบ Lab ที่เลือก' : 'ลบ Lab นี้');
      dialog.classList.add('lab-delete-dialog');
      const list = node('ul','','lab-delete-list');
      for (const item of items) list.append(node('li',[item.lab_code,labName(item)].filter(Boolean).join(' · ')));
      const actions = node('div','','tools');
      let confirmed = false;
      actions.append(control('ยกเลิก',()=>dialog.close()),control('ยืนยันลบ',()=>{
        confirmed = true;
        dialog.close();
      },'danger'));
      body.append(list,actions);
      dialog.addEventListener('close',()=>resolve(confirmed),{once:true});
    });
  }

  function notifyChange() {
    window.dispatchEvent(new Event('3pstem:data-changed'));
    refreshDashboard().catch(()=>{});
  }

  function assign(item, onChange) {
    const {body,dialog} = drawer('ย้าย / เปลี่ยนขอบเขต Lab');
    const initialId = item.chapter_id || item.effective_chapter_id;
    const subject = state.taxonomy.subjects.find(row=>row.chapters.some(chapter=>chapter.id===initialId));
    const scope = field(body,'ขอบเขต',dropdown(Object.entries(scopes),item.scope));
    const chapterBox = node('div');
    const target = targetPicker(chapterBox,{subject_id:subject?.id,chapter_id:initialId},{chapterOnly:true});
    const questionBox = node('div','','lab-question-picker');
    const search = document.createElement('form');
    search.className = 'tools';
    const query = field(search,'เลขข้อหรือข้อความในโจทย์',input('search'));
    query.placeholder = 'Q#4120 หรือ รถไฟความเร็วสูง';
    const submit = node('button','ค้นหาโจทย์');
    submit.type = 'submit';
    search.append(submit);
    const selectedView = node('div','','tools');
    const results = node('div','','lab-question-results');
    const selected = new Map();
    if (item.scope === 'template_reusable') {
      for (const question of item.question_links || []) {
        if (question.question_id !== item.question_id) selected.set(question.question_id,question.title);
      }
    } else if (item.question_id) selected.set(item.question_id,item.question_title);
    function paintSelection() {
      selectedView.replaceChildren();
      for (const [id,title] of selected) {
        const chip = control('Q#'+id+' ×',()=>{selected.delete(id);paintSelection();},'chip-btn');
        chip.setAttribute('aria-label','เอา Q#'+id+' ออกจากรายการ');
        if (title) chip.title = title;
        selectedView.append(chip);
      }
    }
    let queryNumber = 0;
    search.addEventListener('submit',async event=>{
      event.preventDefault();
      const term = query.value.trim();
      if (!term) return;
      const seq = ++queryNumber;
      const match = /^(?:Q#)?([1-9][0-9]*)$/i.exec(term);
      const params = new URLSearchParams({limit:'12',[match?'question_id':'q']:match ? match[1] : term});
      results.replaceChildren(node('p','กำลังค้นหา…','hint'));
      try {
        const response = await api('/questions?'+params);
        if (!dialog.open || seq !== queryNumber) return;
        results.replaceChildren();
        for (const candidate of response.items || []) {
          const row = node('div','','lab-question-match');
          row.append(questionRef(candidate.id),node('span',candidate.title || candidate.content.slice(0,120)),
            control('เลือกข้อนี้',()=>{
              if (scope.value !== 'template_reusable') selected.clear();
              selected.set(candidate.id,candidate.title);
              paintSelection();
            }));
          results.append(row);
        }
        if (!results.children.length) results.append(node('p','ไม่พบโจทย์','hint'));
      } catch (error) {
        if (dialog.open && seq===queryNumber) results.textContent = message(error);
      }
    });
    questionBox.append(search,selectedView,results);
    const status = node('p','','hint');
    status.setAttribute('role','status');
    function toggleTarget() {
      chapterBox.hidden = scope.value !== 'chapter_shared';
      questionBox.hidden = scope.value === 'chapter_shared';
    }
    scope.addEventListener('change',toggleTarget);
    toggleTarget();
    paintSelection();
    body.append(chapterBox,questionBox,control('บันทึก',async el=>{
      const ids = [...selected.keys()];
      const next = {scope:scope.value};
      if (next.scope === 'chapter_shared') {
        if (!target.chapter.value) { status.textContent='เลือกบทปลายทาง'; return; }
        next.chapter_id = target.chapter.value;
        next.question_id = null;
      } else if (next.scope === 'question_only') {
        if (ids.length !== 1) { status.textContent='เลือกโจทย์ปลายทางหนึ่งข้อ'; return; }
        next.question_id = ids[0];
      } else {
        next.question_ids = ids;
        next.replace_question_ids = true;
      }
      el.disabled = true;
      try {
        await api('/diagrams/'+item.id,requestOptions('PATCH',next));
        dialog.close();
        notifyChange();
        onChange();
      } catch (error) { status.textContent=message(error); el.disabled=false; }
    },'primary'),status);
  }

  function edit(item, onChange) {
    const {body,dialog} = drawer('แก้ไขชื่อ / รหัส / โค้ด');
    const form = document.createElement('form');
    form.className = 'lab-manager-form';
    const title = field(form,'ชื่อ Lab',input('text',labName(item)));
    title.required = true;
    title.maxLength = 120;
    const code = field(form,'รหัสกำหนดเอง',input('text',item.lab_code_locked ? item.lab_code : ''));
    code.maxLength = 100;
    code.placeholder = item.lab_code || 'สร้างรหัสอัตโนมัติ';
    form.append(node('p','เว้นรหัสว่างเพื่อใช้รหัสอัตโนมัติตามข้อหรือบท','hint'));
    const visibility = field(form,'การแสดงผล',dropdown([
      ['always','แสดงระหว่างทำ'],['solution_only','เฉพาะตอนดูเฉลย'],['hint','เปิดเป็นคำใบ้']
    ],item.visibility));
    const html = item.renderer === 'interactive_html';
    const source = field(form, html ? 'โค้ด HTML' : 'สเปก JSON', document.createElement('textarea'));
    source.className = 'mono-input';
    source.rows = 10;
    source.value = html ? item.spec?.html || '' : JSON.stringify(item.spec || {},null,2);
    const save = node('button','บันทึก','primary');
    save.type = 'submit';
    const status = node('p','','hint');
    status.setAttribute('role','status');
    form.append(save,status);
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      save.disabled = true;
      try {
        const spec = html ? {...item.spec,html:source.value} : JSON.parse(source.value);
        await api('/diagrams/'+item.id,requestOptions('PATCH',{
          title:title.value.trim(),lab_code:code.value,visibility:visibility.value,spec
        }));
        dialog.close();
        notifyChange();
        onChange();
      } catch (error) {
        status.className = 'hint lab-validation-error';
        status.textContent = formatValidationError(error);
      } finally { save.disabled = false; }
    });
    body.append(form);
  }

  function formatValidationError(error) {
    const map = {
      LAB_CODE_IN_USE: 'รหัสนี้มี Lab อื่นใช้อยู่',
      INVALID_LAB_CODE: 'ใช้ตัวอักษรอังกฤษ ตัวเลข จุด ขีด หรือขีดล่าง และเว้นรหัสระบบไว้',
      INVALID_DIAGRAM_SPEC: 'รูปแบบโค้ดไม่ตรงกับ renderer นี้',
      LAB_CHAPTER_OR_CONCEPT_REQUIRED: 'เลือกบทหรือพิมพ์แนวคิดหลัก'
    };
    const base = map[error?.message] || (error instanceof SyntaxError ? 'ตรวจรูปแบบ JSON' : message(error));
    const detail = error?.data?.detail;
    return detail ? `${base}: ${detail}` : base;
  }

  function detectHtmlLibs(htmlText) {
    const src = String(htmlText || '');
    const libs = [];
    if (/from\s+['"](?:three|OrbitControls)|\/sandbox-libs\/three\//i.test(src)) libs.push('three');
    if (/katex/i.test(src)) libs.push('katex');
    if (/jsxgraph|JXG\./i.test(src)) libs.push('jsxgraph');
    if (/<canvas\b|getContext\s*\(\s*['"]2d['"]/i.test(src)) libs.push('canvas');
    return libs.slice(0, 4);
  }

  function extractHtmlTitle(htmlText) {
    return /<title\b[^>]*>([^<]{1,120})<\/title\s*>/i.exec(String(htmlText || ''))?.[1]?.trim() || '';
  }

  function buildHtmlUploadPanel(hostEl, initial = {}, { dialog, onSaved = () => {} } = {}) {
    const form = node('div', '', 'lab-manager-form');
    const target = targetPicker(form, initial, { chapterOnly: true });
    const qidInput = field(form, 'หรือผูกกับรหัสโจทย์ (Q# ไม่บังคับ)', input('number', initial.question_id ? String(initial.question_id) : ''));
    qidInput.placeholder = 'เว้นว่างถ้าเป็น Lab ประจำบท';
    const titleInput = field(form, 'ชื่อ Lab', input('text', initial.title || ''));
    titleInput.maxLength = 120;
    titleInput.placeholder = 'ดึงจาก <title> อัตโนมัติถ้าเว้นว่าง';
    const visibility = field(form, 'การแสดงผล', dropdown([
      ['always', 'แสดงระหว่างทำ'],
      ['solution_only', 'เฉพาะตอนดูเฉลย'],
      ['hint', 'เปิดเป็นคำใบ้']
    ], initial.visibility || 'always'));

    const dropzone = node('div', '', 'html-dropzone');
    dropzone.setAttribute('role', 'region');
    dropzone.setAttribute('aria-label', 'พื้นที่ลากวางไฟล์ .html');
    const dzText = node('p', 'ลากไฟล์ .html / .htm มาวางตรงนี้ หรือเลือกไฟล์จากเครื่อง');
    const fileInput = input('file');
    fileInput.accept = '.html,.htm,text/html';
    dropzone.append(dzText, fileInput);

    const htmlArea = field(form, 'หรือวางโค้ด HTML โดยตรง', document.createElement('textarea'));
    htmlArea.rows = 8;
    htmlArea.className = 'mono-input';
    htmlArea.spellcheck = false;
    htmlArea.placeholder = '<!doctype html> ... (รองรับ Three.js + OrbitControls และ --ink/--text)';
    htmlArea.value = initial.html || '';

    const status = node('div', '', 'hint');
    status.setAttribute('role', 'status');
    const previewHost = node('div', '', 'lab-html-preview');
    let previewInstance = null;
    const disposePreview = () => { previewInstance?.dispose?.(); previewInstance = null; previewHost.replaceChildren(); };
    if (dialog) dialog.addEventListener('close', disposePreview, { once: true });

    const loadFile = async file => {
      if (!file) return;
      if (!/\.(?:html?|txt)$/i.test(file.name) && file.type && !/html|text/.test(file.type)) {
        status.className = 'hint lab-validation-error';
        status.textContent = 'รองรับเฉพาะไฟล์ .html หรือ .htm';
        return;
      }
      const text = await file.text();
      htmlArea.value = text;
      if (!titleInput.value.trim()) titleInput.value = extractHtmlTitle(text) || file.name.replace(/\.(?:html?|txt)$/i, '');
      status.className = 'hint';
      status.textContent = `โหลดไฟล์ "${file.name}" แล้ว (${text.length.toLocaleString('th-TH')} ตัวอักษร)`;
    };
    fileInput.addEventListener('change', () => loadFile(fileInput.files?.[0]).catch(err => { status.textContent = formatValidationError(err); }));
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      loadFile(e.dataTransfer?.files?.[0]).catch(err => { status.textContent = formatValidationError(err); });
    });

    const actions = node('div', '', 'tools');
    actions.append(control('พรีวิวทันที', () => {
      disposePreview();
      const rawHtml = htmlArea.value.trim();
      if (!rawHtml) { status.className = 'hint lab-validation-error'; status.textContent = 'วางโค้ดหรือลากไฟล์ .html ก่อนพรีวิว'; return; }
      const libs = detectHtmlLibs(rawHtml);
      const spec = { title: titleInput.value.trim() || extractHtmlTitle(rawHtml) || 'HTML Lab Preview', html: rawHtml, libs, height: 420 };
      if (window.StemSandbox?.mount) {
        previewInstance = window.StemSandbox.mount(previewHost, spec, { inline: true });
        status.className = 'hint';
        status.textContent = `พรีวิวใน Sandbox แล้ว · Libs ที่ตรวจพบ: ${libs.join(', ') || 'DOM/CSS'}`;
      }
    }));

    actions.append(control('บันทึก Lab', async el => {
      const rawHtml = htmlArea.value.trim();
      if (!rawHtml) { status.className = 'hint lab-validation-error'; status.textContent = 'วางโค้ดหรือลากไฟล์ .html ก่อนบันทึก'; return; }
      const qid = Number(qidInput.value || 0);
      const isChapter = !(Number.isSafeInteger(qid) && qid > 0);
      if (isChapter && !target.chapter.value) {
        status.className = 'hint lab-validation-error';
        status.textContent = 'เลือกบทปลายทาง หรือกรอกรหัสโจทย์ (Q#)';
        return;
      }
      const libs = detectHtmlLibs(rawHtml);
      const labTitle = titleInput.value.trim() || extractHtmlTitle(rawHtml) || 'Interactive HTML Lab';
      const payload = {
        ...(isChapter ? { ...target.read(), chapter_lab: true } : { question_id: qid }),
        kind: 'diagram',
        source: JSON.stringify({
          schema_version: 1,
          kind: 'diagram',
          model: 'Direct HTML Upload',
          items: [{
            ...(isChapter ? {} : { question_id: qid }),
            renderer: 'interactive_html',
            visibility: visibility.value,
            spec: { title: labTitle, html: rawHtml, libs, height: 460 }
          }]
        }),
        request_id: crypto.randomUUID()
      };
      el.disabled = true;
      try {
        const review = await api('/hub/import/preview', requestOptions('POST', payload));
        const invalid = (review.rows || []).filter(row => row.status !== 'valid');
        if (invalid.length) {
          status.className = 'hint lab-validation-error';
          status.textContent = 'ตรวจสอบไม่ผ่าน: ' + invalid.map(row => row.hint).join(' · ');
          return;
        }
        const saved = await api('/hub/import/commit', requestOptions('POST', payload));
        status.className = 'hint';
        status.replaceChildren(node('span', 'บันทึก HTML Lab แล้ว '));
        for (const item of saved.diagrams || []) if (item.lab_code) status.append(reference(item.lab_code));
        notifyChange();
        onSaved(saved);
      } catch (error) {
        status.className = 'hint lab-validation-error';
        status.textContent = formatValidationError(error);
      } finally {
        el.disabled = false;
      }
    }, 'primary'));

    form.append(dropzone, htmlArea, actions, status, previewHost);
    hostEl.append(form);
  }

  function openHtmlUpload(initial = {}, onSaved = () => {}) {
    const { body, dialog } = drawer('วาง / ลากไฟล์ .html ตรงๆ');
    dialog.classList.add('lab-prompt-dialog');
    buildHtmlUploadPanel(body, initial, { dialog, onSaved });
    return dialog;
  }

  function openPhetCatalog(initial = {}, onAttached = () => {}) {
    const { body, dialog } = drawer('คลัง PhET & GeoGebra (~25+ ซิมูเลชัน)');
    dialog.classList.add('lab-prompt-dialog');
    const catalog = window.StemPhetCatalog;
    if (!catalog?.CATALOG?.length) {
      body.append(node('p', 'ไม่พบข้อมูลคลัง PhET / GeoGebra', 'hint'));
      return dialog;
    }

    const filterRow = node('div', '', 'upload-controls');
    const subjSel = field(filterRow, 'วิชา', dropdown([
      ['', 'ทุกวิชา'],
      ['physics', 'ฟิสิกส์'],
      ['chemistry', 'เคมี'],
      ['biology', 'ชีววิทยา'],
      ['math', 'คณิตศาสตร์']
    ], initial.subject_id || ''));
    const qInput = field(filterRow, 'ค้นหา', input('search', ''));
    qInput.placeholder = 'เช่น projectile, titration, circle...';

    const targetBox = node('div', '', 'callout');
    const targetPickerObj = targetPicker(targetBox, initial, { chapterOnly: true });
    const qidInput = field(targetBox, 'หรือแนบเข้ารหัสโจทย์ (Q# ไม่บังคับ)', input('number', initial.question_id ? String(initial.question_id) : ''));
    const visSelect = field(targetBox, 'การแสดงผล', dropdown([
      ['always', 'แสดงระหว่างทำ'],
      ['solution_only', 'เฉพาะตอนดูเฉลย'],
      ['hint', 'คำใบ้']
    ], 'always'));
    const status = node('div', '', 'hint');
    status.setAttribute('role', 'status');
    const grid = node('div', '', 'phet-catalog-grid');

    function renderGrid() {
      const items = catalog.search({ subject_id: subjSel.value, q: qInput.value });
      grid.replaceChildren();
      for (const sim of items) {
        const card = node('article', '', 'phet-sim-card');
        const head = node('div', '', 'tools');
        head.append(node('span', sim.renderer === 'geogebra' ? 'GeoGebra' : 'PhET', 'pill-tag'), node('span', sim.chapter_id, 'pill-tag is-subtle'));
        const info = node('div');
        info.append(head, node('h4', sim.title), node('p', sim.summary, 'hint'));
        const btns = node('div', '', 'tools');
        btns.append(
          control('พรีวิว', () => window.StemDiagrams?.openFullscreenLab?.(sim.renderer, { title: sim.title, url: sim.url })),
          control('แนบเข้าบท / โจทย์', async el => {
            const qid = Number(qidInput.value || 0);
            const chapterId = targetPickerObj.chapter.value || sim.chapter_id;
            const bodyPayload = {
              renderer: sim.renderer,
              visibility: visSelect.value,
              spec: { title: sim.title, url: sim.url },
              ...(Number.isSafeInteger(qid) && qid > 0 ? { question_id: qid } : { chapter_id: chapterId })
            };
            el.disabled = true;
            try {
              const saved = await api('/diagrams', requestOptions('POST', bodyPayload));
              status.className = 'hint';
              status.replaceChildren(node('span', `แนบ "${sim.title}" เรียบร้อย `));
              if (saved.lab_code) status.append(reference(saved.lab_code));
              notifyChange();
              onAttached(saved);
            } catch (error) {
              status.className = 'hint lab-validation-error';
              status.textContent = formatValidationError(error);
            } finally {
              el.disabled = false;
            }
          }, 'primary')
        );
        card.append(info, btns);
        grid.append(card);
      }
      if (!items.length) grid.append(node('p', 'ไม่พบซิมูเลชันที่ตรงคำค้น', 'hint'));
    }

    subjSel.addEventListener('change', renderGrid);
    qInput.addEventListener('input', renderGrid);
    body.append(filterRow, targetBox, status, grid);
    renderGrid();
    return dialog;
  }

  function openPromptBuilder(initial = {}, onSaved = () => {}) {
    const {body,dialog} = drawer('สร้าง / อัปโหลด Lab ประจำบท');
    dialog.classList.add('lab-prompt-dialog');

    const tabs = node('div', '', 'lab-dialog-tabs');
    const promptPane = node('div');
    const htmlPane = node('div');
    htmlPane.hidden = initial.tab !== 'html';
    promptPane.hidden = initial.tab === 'html';
    const tabPrompt = control('สร้างพรอมต์ AI', () => {
      promptPane.hidden = false; htmlPane.hidden = true;
      tabPrompt.setAttribute('aria-pressed', 'true'); tabHtml.setAttribute('aria-pressed', 'false');
    }, 'chip-btn');
    const tabHtml = control('วาง / ลากไฟล์ .html ตรงๆ', () => {
      promptPane.hidden = true; htmlPane.hidden = false;
      tabPrompt.setAttribute('aria-pressed', 'false'); tabHtml.setAttribute('aria-pressed', 'true');
    }, 'chip-btn');
    tabPrompt.setAttribute('aria-pressed', String(initial.tab !== 'html'));
    tabHtml.setAttribute('aria-pressed', String(initial.tab === 'html'));
    tabs.append(tabPrompt, tabHtml);
    body.append(tabs, promptPane, htmlPane);
    buildHtmlUploadPanel(htmlPane, initial, { dialog, onSaved });

    const form = node('div','','lab-manager-form');
    const target = targetPicker(form,initial,{chapterOnly:true});
    const concept = field(form,'แนวคิดหลัก (ไม่บังคับเมื่อเลือกบท)',input());
    concept.maxLength = 300;
    concept.placeholder = 'เช่น กฎของเลนส์บาง';
    const renderer = field(form,'ประเภท Lab',dropdown([
      ['interactive_html','Interactive 2D / HTML Sandbox'],['threejs','Interactive 3D (Three.js)'],['chem_lab','Chemistry Lab (ไทเทรต/ผสมสาร/สมดุล/อัตรา)']
    ]));
    const parameters = field(form,'พารามิเตอร์หรือสไลเดอร์ (ไม่บังคับ)',document.createElement('textarea'));
    parameters.rows = 2;
    parameters.maxLength = 1000;
    const promptBox = field(form,'พรอมต์สำหรับ AI',document.createElement('textarea'));
    promptBox.readOnly = true;
    promptBox.rows = 5;
    promptBox.hidden = true;
    promptBox.parentElement.hidden = true;
    const promptStatus = node('p','','hint');
    promptStatus.setAttribute('role','status');
    let promptVersion = 0;
    const copy = control('คัดลอกพรอมต์', async ()=>{
      try {
        await navigator.clipboard.writeText(promptBox.value);
        promptStatus.textContent = 'คัดลอกพรอมต์แล้ว';
      } catch { promptBox.select(); promptStatus.textContent='เลือกข้อความแล้ว กดคัดลอกได้เลย'; }
    });
    copy.hidden = true;
    function invalidatePrompt() {
      promptVersion++;
      promptBox.value = '';
      promptBox.parentElement.hidden = true;
      copy.hidden = true;
      promptStatus.textContent = '';
    }
    for (const element of [target.row,concept,renderer,parameters]) element.addEventListener('input',invalidatePrompt);
    const promptActions = node('div','','tools');
    form.append(promptActions,promptStatus);
    promptActions.append(control('สร้างพรอมต์',async el=>{
      const version = ++promptVersion;
      el.disabled = true;
      try {
        const data = await api('/diagrams/chapter-prompt',requestOptions('POST',{
          ...target.read(),concept:concept.value,renderer:renderer.value,parameters:parameters.value
        }));
        if (version !== promptVersion || !dialog.open) return;
        promptBox.value = data.prompt;
        promptBox.hidden = false;
        promptBox.parentElement.hidden = false;
        copy.hidden = false;
      } catch (error) {
        if (version === promptVersion) promptStatus.textContent = formatValidationError(error);
      } finally { el.disabled = false; }
    }),copy);

    const paste = field(form,'วาง JSON / HTML ที่ AI สร้างมา',document.createElement('textarea'));
    paste.rows = 4;
    paste.className = 'mono-input';
    const status = node('div','','hint');
    status.setAttribute('role','status');
    let previous = '', requestId = '';
    form.append(control('นำเข้าเป็น Lab ประจำบท',async el=>{
      if (!target.chapter.value) { status.textContent='เลือกบทปลายทางก่อนบันทึก'; return; }
      if (!paste.value.trim()) { status.textContent='วาง JSON หรือ HTML ก่อนบันทึก'; return; }
      const pasted = paste.value;
      const normalized = normalizeExternalImport(pasted,{diagramMode:true,title:concept.value.trim() || undefined});
      const payload = {...target.read(),...normalized,kind:'diagram',chapter_lab:true};
      const snapshot = JSON.stringify(payload);
      if (snapshot !== previous) { requestId=crypto.randomUUID(); previous=snapshot; }
      const body = {...payload,request_id:requestId};
      el.disabled = true;
      try {
        const review = await api('/hub/import/preview',requestOptions('POST',body));
        const invalid = (review.rows || []).filter(row=>row.status!=='valid');
        if (invalid.length) {
          status.className = 'hint lab-validation-error';
          status.textContent = 'ตรวจสอบไม่ผ่าน: ' + invalid.map(row=>row.hint).join(' · ');
          return;
        }
        if (!dialog.open) return;
        const saved = await api('/hub/import/commit',requestOptions('POST',body));
        if (!dialog.open) return;
        status.className = 'hint';
        status.replaceChildren(node('span','บันทึก Lab ประจำบทแล้ว '));
        for (const item of saved.diagrams || []) if (item.lab_code) status.append(reference(item.lab_code));
        status.append(control('เปิดบทเรียน',()=>{
          dialog.close();
          window.StemStudyHome.navigate('lab',{subject_id:payload.subject_id,chapter_id:payload.chapter_id},
            {lab_id:String(saved.ids[0])});
        }));
        if (paste.value===pasted && target.chapter.value===payload.chapter_id) paste.value='';
        notifyChange();
        onSaved();
      } catch (error) {
        status.className = 'hint lab-validation-error';
        status.textContent = formatValidationError(error);
      }
      finally { el.disabled = false; }
    },'primary'),status);
    promptPane.append(form);
  }

  function render(container, signal) {
    const header = node('div','','lab-manager-header');
    header.append(
      control('+ สร้างพรอมต์ Lab ประจำบท',()=>openPromptBuilder({},()=>load()),'primary'),
      control('+ วาง / ลากไฟล์ .html',()=>openHtmlUpload({},()=>load())),
      control('คลัง PhET / GeoGebra',()=>openPhetCatalog({},()=>load())),
      control('คิวสร้าง Lab',()=>window.StemStudyHome.navigate('lab',{}, {subview:'queue'}))
    );
    const tabs = node('nav','','lab-manager-filters');
    tabs.setAttribute('aria-label','กรอง Lab ตามขอบเขต');
    const search = document.createElement('form');
    search.className = 'tools lab-manager-search';
    const query = field(search,'ค้นหา Lab',input('search'));
    query.placeholder = 'รหัส Lab, Q#4120, วิชา, บทเรียน หรือ renderer';
    const find = node('button','ค้นหา'); find.type = 'submit';
    search.append(find);
    const status = node('p','','hint');
    status.setAttribute('role','status');
    const actions = node('div','','tools');
    const list = node('div','','lab-manager-list');
    const footer = node('div','','tools');
    const selection = new Map();
    let filter = 'all', term = '', sequence = 0, counts = {}, busy = false;
    const clear = control('ล้างที่เลือก',()=>{selection.clear();syncSelection();});
    const remove = control('ลบที่เลือก',async()=>{
      const items = [...selection.values()];
      if (!items.length || !await confirmDelete(items)) return;
      await removeLabs(items,true);
    },'danger');
    actions.append(remove,clear);
    container.append(header,tabs,search,actions,status,list,footer);

    function syncSelection() {
      remove.textContent = 'ลบที่เลือก' + (selection.size ? ' ('+selection.size+')' : '');
      remove.disabled = clear.disabled = busy || !selection.size;
      for (const checkbox of list.querySelectorAll('input[data-lab-select]')) checkbox.checked=selection.has(Number(checkbox.dataset.labSelect));
    }
    async function removeLabs(items, bulk = false) {
      if (busy) return;
      busy = true;
      syncSelection();
      try {
        await (bulk ? api('/diagrams/bulk-delete',requestOptions('POST',{ids:items.map(item=>item.id)}))
          : api('/diagrams/'+items[0].id,{method:'DELETE'}));
        items.forEach(item=>selection.delete(item.id));
        notifyChange();
        await load();
        status.textContent = 'ลบแล้ว '+items.length+' Lab';
      } catch (error) { status.textContent=message(error); }
      finally { busy=false; syncSelection(); }
    }
    function paintTabs() {
      tabs.replaceChildren(...filters.map(([value,label,key = value])=>{
        const count = counts[key];
        const unit = value==='duplicates' ? ' ข้อ' : '';
        const tab = control(label+(count == null ? '' : ' ('+count+unit+')'),()=>{
          filter=value;
          selection.clear();
          load();
        },'chip-btn');
        tab.setAttribute('aria-pressed',String(value===filter));
        return tab;
      }));
    }
    function paintItem(item) {
      const card = node('article','','lab-manager-item');
      const main = node('div','','lab-item-main');
      const meta = node('div','','tools');
      const check = input('checkbox');
      check.dataset.labSelect=item.id;
      check.setAttribute('aria-label','เลือก '+(item.lab_code || labName(item)));
      check.addEventListener('change',()=>{
        if (check.checked && selection.size>=100) { check.checked=false;status.textContent='เลือกได้สูงสุด 100 Lab ต่อครั้ง';return; }
        if (check.checked) selection.set(item.id,item); else selection.delete(item.id);
        syncSelection();
      });
      meta.append(check);
      if (item.lab_code) meta.append(reference(item.lab_code));
      const itemScope = !item.question_id && !item.chapter_id && !item.question_links?.length && item.scope!=='template_reusable'
        ? 'ยังไม่จัดบท' : scopes[item.scope];
      meta.append(node('span',itemScope,'pill-tag'),node('span',item.renderer,'pill-tag is-subtle'));
      const binding = node('div','','tools');
      for (const link of (item.question_links || []).slice(0,5)) binding.append(questionRef(link.question_id));
      if ((item.question_links?.length || 0)>5) binding.append(node('span','+'+(item.question_links.length-5),'hint'));
      if (item.subject_title || item.chapter_title) binding.append(node('span',[item.subject_title,item.chapter_title].filter(Boolean).join(' / '),'hint'));
      const date = item.created_at ? new Date(item.created_at.replace(' ','T')+'Z') : null;
      const time = date && Number.isFinite(date.valueOf()) ? date.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}) : 'ไม่ทราบวันสร้าง';
      main.append(meta,node('h3',labName(item)),binding);
      if (item.question_excerpt) main.append(node('p',item.question_excerpt.replace(/\s+/g,' '),'lab-item-excerpt hint'));
      main.append(node('small',time,'hint'));
      const buttons = node('div','','tools lab-item-actions');
      if (item.spec) buttons.append(control('พรีวิว / เปิดเล่น',()=>window.StemDiagrams.openFullscreenLab(item.renderer,item.spec)));
      buttons.append(control('ย้าย / เปลี่ยน Scope',()=>assign(item,()=>load())),
        control('แก้ไขชื่อ / รหัส / โค้ด',()=>edit(item,()=>load())),
        control('ลบ',async()=>{if (await confirmDelete([item])) await removeLabs([item]);},'btn-quiet is-danger'));
      card.append(main,buttons);
      list.append(card);
    }
    async function load(before) {
      const id = ++sequence;
      const params = new URLSearchParams({filter,q:term});
      if (before) params.set('before',before);
      if (!before) list.replaceChildren();
      footer.replaceChildren();
      status.textContent = 'กำลังโหลดรายการ…';
      try {
        const response = await api('/diagrams/manage?'+params,{signal});
        if (signal?.aborted || id!==sequence) return;
        counts = response.counts || {};
        paintTabs();
        (response.items || []).forEach(paintItem);
        status.textContent = list.children.length ? '' : 'ไม่พบ Lab ที่ตรงกับตัวกรอง';
        if (response.next_before) footer.append(control('โหลดเพิ่มเติม',()=>load(response.next_before)));
      } catch (error) {
        if (!signal?.aborted && id===sequence) status.textContent=message(error);
      }
      syncSelection();
    }
    search.addEventListener('submit',event=>{
      event.preventDefault();
      term=query.value.trim();
      selection.clear();
      load();
    });
    syncSelection();
    paintTabs();
    load();
  }

  window.StemLabManager = {render,openPromptBuilder,openHtmlUpload,openPhetCatalog,reference,questionRef,confirmDelete,notifyChange};
})();
