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
        status.textContent = ({
          LAB_CODE_IN_USE:'รหัสนี้มี Lab อื่นใช้อยู่',
          INVALID_LAB_CODE:'ใช้ตัวอักษรอังกฤษ ตัวเลข จุด ขีด หรือขีดล่าง และเว้นรหัสระบบไว้',
          INVALID_DIAGRAM_SPEC:'รูปแบบโค้ดไม่ตรงกับ renderer นี้'
        })[error.message] || (error instanceof SyntaxError ? 'ตรวจรูปแบบ JSON' : message(error));
      } finally { save.disabled = false; }
    });
    body.append(form);
  }

  function openPromptBuilder(initial = {}, onSaved = () => {}) {
    const {body,dialog} = drawer('สร้างพรอมต์ Lab ประจำบท');
    dialog.classList.add('lab-prompt-dialog');
    const form = node('div','','lab-manager-form');
    const target = targetPicker(form,initial,{chapterOnly:true});
    const concept = field(form,'แนวคิดหลัก (ไม่บังคับเมื่อเลือกบท)',input());
    concept.maxLength = 300;
    concept.placeholder = 'เช่น กฎของเลนส์บาง';
    const renderer = field(form,'ประเภท Lab',dropdown([
      ['interactive_html','Interactive 2D / HTML Sandbox'],
      ['vibe_xml','Vibe Coding XML (One-Screen Vanilla)'],
      ['threejs','Interactive 3D (Three.js + Stem3D Helper)']
    ]));
    const threeHint = node('p','โหมด 3D ใช้ window.Stem3D ออฟไลน์ใน Sandbox (Orbit/Zoom/Pan, Play/Reset, Axes/Clipping — 0 CDN; งานชีวะ/กายวิภาคแนะนำอัปโหลด .glb หรือ .pdb/.cif)','hint');
    threeHint.hidden = true;
    renderer.addEventListener('change', () => { threeHint.hidden = renderer.value !== 'threejs'; });
    form.append(threeHint);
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
        const isVibeXml = renderer.value === 'vibe_xml';
        const data = await api('/diagrams/chapter-prompt',requestOptions('POST',{
          ...target.read(),
          concept:concept.value,
          renderer:isVibeXml ? 'interactive_html' : renderer.value,
          ...(isVibeXml ? { mode: 'vibe_xml' } : {}),
          parameters:parameters.value
        }));
        if (version !== promptVersion || !dialog.open) return;
        promptBox.value = data.prompt;
        promptBox.hidden = false;
        promptBox.parentElement.hidden = false;
        copy.hidden = false;
      } catch (error) {
        if (version === promptVersion) promptStatus.textContent = error.message==='LAB_CHAPTER_OR_CONCEPT_REQUIRED'
          ? 'เลือกบทหรือพิมพ์แนวคิดหลัก' : message(error);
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
        if (invalid.length) throw new Error(invalid.map(row=>row.hint).join(' · '));
        const warnings = (review.rows || []).flatMap(row=>Array.isArray(row.warnings) ? row.warnings : []);
        if (warnings.length) {
          const warnBox = node('div','','callout');
          warnBox.setAttribute('role','alert');
          warnBox.textContent = 'คำเตือน Sandbox CSP: ' + warnings.join(' · ');
          status.replaceChildren(warnBox);
        }
        if (!dialog.open) return;
        const saved = await api('/hub/import/commit',requestOptions('POST',body));
        if (!dialog.open) return;
        const doneMsg = node('span','บันทึก Lab ประจำบทแล้ว ');
        if (warnings.length) status.append(doneMsg);
        else status.replaceChildren(doneMsg);
        for (const item of saved.diagrams || []) if (item.lab_code) status.append(reference(item.lab_code));
        status.append(control('เปิดบทเรียน',()=>{
          dialog.close();
          window.StemStudyHome.navigate('lab',{subject_id:payload.subject_id,chapter_id:payload.chapter_id},
            {lab_id:String(saved.ids[0])});
        }));
        if (paste.value===pasted && target.chapter.value===payload.chapter_id) paste.value='';
        notifyChange();
        onSaved();
      } catch (error) { status.textContent=message(error); }
      finally { el.disabled = false; }
    },'primary'),status);
    body.append(form);
  }

  function render(container, signal) {
    const header = node('div','','lab-manager-header');
    header.append(control('+ สร้างพรอมต์ Lab ประจำบท',()=>openPromptBuilder({},()=>load()),'primary'));
    if (window.StemResourceStudio?.openAddModal) {
      header.append(control('+ เพิ่ม Resource',()=>window.StemResourceStudio.openAddModal({},()=>load())));
    }
    if (window.StemAiLabStudio?.open) {
      header.append(control('สร้าง Lab ด้วย AI',()=>window.StemAiLabStudio.open({},()=>{load();loadHiddenPrebuilds();})));
    }
    header.append(control('คิวสร้าง Lab',()=>window.StemStudyHome.navigate('lab',{}, {subview:'queue'})));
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
    const hiddenPanel = node('section','','callout hidden-prebuilds-panel');
    hiddenPanel.hidden = true;
    async function loadHiddenPrebuilds() {
      try {
        const prefs = await api('/registry/preferences',{signal});
        const ids = Array.isArray(prefs?.hidden_builtin_ids) ? prefs.hidden_builtin_ids : [];
        hiddenPanel.replaceChildren();
        if (!ids.length) { hiddenPanel.hidden = true; return; }
        hiddenPanel.hidden = false;
        hiddenPanel.append(node('h4','','Prebuild ที่ซ่อนไว้ ('+ids.length+')'));
        const row = node('div','','tools');
        for (const bid of ids) {
          const b = control('กู้คืน: '+bid,async()=>{
            const next = ids.filter(x=>x!==bid);
            await api('/registry/preferences',requestOptions('PUT',{hidden_builtin_ids:next}));
            window.StemStudyHome?.toast?.('กู้คืน '+bid+' แล้ว');
            loadHiddenPrebuilds();
          },'chip-btn');
          row.append(b);
        }
        row.append(control('กู้คืนทั้งหมด',async()=>{
          await api('/registry/preferences',requestOptions('PUT',{hidden_builtin_ids:[]}));
          window.StemStudyHome?.toast?.('กู้คืน Prebuild ทั้งหมดแล้ว');
          loadHiddenPrebuilds();
        }));
        hiddenPanel.append(row);
      } catch {}
    }
    container.append(header,tabs,search,actions,hiddenPanel,status,list,footer);
    loadHiddenPrebuilds();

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

  window.StemLabManager = {render,openPromptBuilder,reference,questionRef,confirmDelete,notifyChange};
})();
