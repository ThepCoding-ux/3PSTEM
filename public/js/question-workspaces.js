/* Shared question browser used by the verified Lab library and the question manager. */
(() => {
  const labRoute = id => '/questions/' + encodeURIComponent(id);
  const labTypes = {
    pathway_canvas: 'Bio',
    circuit_sim: 'Physics',
    optics_wave: 'Physics',
    threejs: '3D',
    surface_3d: '3D',
    glb_atlas_3d: '3D',
    molecular_3d: '3D',
    procedural_3d: '3D'
  };
  const rendererOptions = [
    ['interactive_html', 'Interactive HTML'], ['threejs', 'Three.js'], ['svg', 'SVG'],
    ['jsxgraph', 'JSXGraph'], ['function_plot', 'Function Plot'], ['desmos', 'Desmos'],
    ['geogebra', 'GeoGebra'], ['phet', 'PhET'], ['mermaid', 'Mermaid'],
    ['graph_2d', 'Graph 2D'], ['surface_3d', 'Surface 3D'], ['image', 'Image'],
    ['circuit_sim', 'Circuit'], ['optics_wave', 'Optics / Wave'], ['pathway_canvas', 'Biology Pathway']
  ];
  const visibilityOptions = [
    ['always', 'แสดงระหว่างทำ'], ['hint', 'เปิดเป็นคำใบ้'], ['solution_only', 'เฉพาะตอนดูเฉลย']
  ];

  function displayTitle(q) {
    return String(q.title || q.content || 'โจทย์').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 130);
  }

  function badge(q, verifiedOnly) {
    const lab = q.verified_labs?.[0];
    const label = lab ? (verifiedOnly ? (lab.source === 'resource' && !labTypes[lab.renderer] ? 'Dual-Mode' : labTypes[lab.renderer] || (q.stem_subject_id === 'biology' ? 'Bio' : q.stem_subject_id === 'physics' ? 'Physics' : '2D'))
      : 'มี Lab · ' + (rendererOptions.find(([key]) => key === lab.renderer)?.[1] || (lab.source === 'resource' ? 'Dual-Mode' : lab.renderer)))
      : q.in_lab_queue ? 'อยู่ในคิวสร้าง' : 'ยังไม่มี Lab';
    return node('span', label, 'qw-badge ' + (lab ? 'is-ready' : q.in_lab_queue ? 'is-queued' : ''));
  }

  function rich(parent, value, tag = 'div') {
    if (!value) return;
    const block = node(tag, '', 'qw-math');
    StemMath.renderInto(block, value);
    parent.append(block);
  }

  function renderStem(target, q, translation) {
    target.replaceChildren();
    const translated = translation?.content_th;
    if (!translated && q.group_context && q.group_context !== q.content) rich(target, q.group_context);
    rich(target, translated || q.content || q.title);
    rich(target, q.table_markdown);
    if (q.has_figure) {
      const img = document.createElement('img');
      img.src = '/bff' + labRoute(q.id) + '/figure';
      img.alt = 'ภาพประกอบโจทย์ Q#' + q.id;
      img.loading = 'lazy';
      target.append(img);
    }
    function appendChoices(choices) {
      const list = node('ol', '', 'qw-choices');
      for (const choice of choices) rich(list, typeof choice === 'object' ? choice?.text ?? choice?.content : choice, 'li');
      target.append(list);
    }
    const choices = translated && translation.choices_th?.length ? translation.choices_th : q.choices;
    if (choices?.length) appendChoices(choices);
    else if (q.answer_spec?.left_items?.length) {
      target.append(node('h4', 'รายการสำหรับจับคู่'));
      appendChoices(q.answer_spec.left_items);
      target.append(node('h4', 'ตัวเลือกจับคู่'));
      appendChoices(q.answer_spec.right_items || []);
    } else if (q.response_mode === 'true_false') appendChoices(['ถูก', 'ผิด']);

  }

  function labEditor(q, item, reload) {
    const resource = item?.resource_kind;
    const { dialog, body } = drawer(item ? 'แก้ไข Lab · Q#' + q.id : 'เพิ่ม Lab · Q#' + q.id);
    dialog.classList.add('qw-editor');
    const form = node('form', '', 'qw-editor-form');
    const title = field(form, 'ชื่อ Lab', input('text', item?.title || item?.spec?.title || displayTitle(q)));
    title.required = true;
    const renderer = resource ? null : field(form, 'Renderer', dropdown(rendererOptions, item?.renderer || 'interactive_html'));
    const visibility = resource ? null : field(form, 'การแสดงผล', dropdown(visibilityOptions, item?.visibility));
    const source = document.createElement('textarea');
    source.rows = 12;
    source.className = 'mono-input';
    source.required = true;
    const label = node('span');
    const sourceField = node('label');
    sourceField.append(label, source);
    form.append(sourceField);
    const status = node('p', '', 'hint');
    status.setAttribute('role', 'status');
    const save = node('button', 'บันทึก Lab', 'primary');
    save.type = 'submit';
    form.append(save, status);
    body.append(form);
    function updateLabel() {
      label.textContent = resource || renderer?.value === 'interactive_html' ? 'โค้ด HTML หรือสเปก JSON' : 'สเปก JSON';
    }
    updateLabel();
    renderer?.addEventListener('change', updateLabel);
    source.value = resource
      ? JSON.stringify({ workbench_spec: item.workbench_spec, solution_spec: item.solution_spec || {} }, null, 2)
      : item?.renderer === 'interactive_html' ? (item.spec?.html || '') : item?.spec ? JSON.stringify(item.spec, null, 2) : '';
    form.addEventListener('submit', async event => {
      event.preventDefault();
      save.disabled = true;
      try {
        if (resource) {
          const raw = source.value.trim();
          const specs = raw.startsWith('<')
            ? { workbench_spec: { ...item.workbench_spec, html: raw } } : JSON.parse(raw);
          const { workbench_spec, solution_spec } = specs;
          await api('/registry/' + encodeURIComponent(item.id), requestOptions('PATCH', { workbench_spec, solution_spec, title: title.value }));
        } else {
          const raw = source.value.trim();
          const spec = renderer.value === 'interactive_html' && !raw.startsWith('{')
            ? { ...(item?.renderer === 'interactive_html' ? item.spec : {}), html: raw }
            : JSON.parse(raw);
          const data = { renderer: renderer.value, visibility: visibility.value, spec: { ...spec, title: title.value } };
          const endpoint = item ? '/diagrams/' + item.id : '/diagrams';
          await api(endpoint, requestOptions(item ? 'PATCH' : 'POST', item ? data : { ...data, question_id: q.id }));
        }
        dialog.close();
        reload();
      } catch (err) {
        status.textContent = err instanceof SyntaxError ? 'ตรวจรูปแบบ JSON แล้วลองใหม่' : message(err);
      } finally { save.disabled = false; }
    });
  }

  async function render(container, { signal, verifiedOnly = false, questionId = '', isAdmin = false } = {}) {
    const taxonomy = state.taxonomy;
    const small = matchMedia('(max-width: 760px)');
    const root = node('div', '', 'qw-root' + (verifiedOnly ? ' is-library' : ''));
    const form = node('form', '', 'qw-filters');
    const controls = new Map();
    const add = (key, name, control) => {
      controls.set(key, field(form, name, control));
      return control;
    };
    if (!verifiedOnly) add('lab_status', 'สถานะ Lab', dropdown([
      ['', 'ทั้งหมด'], ['ready', 'มี Lab แล้ว'], ['missing', 'ยังไม่มี Lab'], ['queued', 'อยู่ในคิวสร้าง'], ['errors', 'Error Log']
    ]));
    const subject = add('subject_id', 'วิชา', dropdown([['', 'ทุกวิชา'], ...taxonomy.subjects.map(s => [s.id, s.name_th])]));
    const chapter = add('chapter_id', 'บทเรียน', dropdown([['', 'ทุกบทเรียน']]));
    function populateChapters() {
      const subjects = subject.value ? taxonomy.subjects.filter(s => s.id === subject.value) : taxonomy.subjects;
      chapter.replaceChildren(new Option('ทุกบทเรียน', ''), ...subjects.flatMap(s => s.chapters.map(c => new Option(
        subject.value ? c.name_th : s.name_th + ' · ' + c.name_th, c.id
      ))));
    }
    populateChapters();
    subject.addEventListener('change', populateChapters);
    if (!verifiedOnly) {
      add('collection_id', 'ชุดข้อสอบ 3PMock', dropdown([['', 'ทุกชุดข้อสอบ'], ...(taxonomy.collections || []).map(s => [s.id, s.title])]));
      add('difficulty_id', 'ความยาก', dropdown([['', 'ทุกระดับ'], ...taxonomy.difficulties.map(d => [d.id, d.name_th])]));
    }
    const search = add('q', 'ค้นหาโจทย์', input('search'));
    search.placeholder = small.matches && !verifiedOnly ? 'Q#425' : 'Q#425 / คำสำคัญ';
    search.setAttribute('aria-description', 'ค้นหาจากรหัส Q# หรือคำสำคัญ');
    const submit = node('button', 'ค้นหา', 'primary');
    submit.type = 'submit';
    const searchGroup = node('div', '', 'qw-search');
    searchGroup.append(search.parentElement, submit);
    form.append(searchGroup);

    const split = node('div', '', 'qw-master-detail');
    const master = node('section', '', 'qw-master');
    const detail = node('section', '', 'qw-inspector');
    detail.setAttribute('aria-label', verifiedOnly ? 'ตัวอย่างโจทย์และ Lab' : 'รายละเอียดโจทย์');
    const listHeader = node('div', '', 'qw-list-head');
    const status = node('p', '', 'hint');
    status.setAttribute('role', 'status');
    listHeader.append(node('h2', verifiedOnly ? 'โจทย์ที่มี Lab' : 'รายการโจทย์'), status);
    const list = node('div', '', 'qw-list');
    const more = button('โหลดโจทย์เพิ่มเติม', () => load(next), 'btn-quiet qw-more');
    more.hidden = true;
    master.append(listHeader, list, more);
    detail.append(node('p', 'เลือกโจทย์เพื่อดูรายละเอียด', 'hint'));
    split.append(master, detail);
    root.append(form, split);
    container.append(root);

    const rows = new Map();
    let selected = null;
    let next = null;
    let listRequest;
    let previewRequest;
    let mountedLab;
    function stopPreview() {
      previewRequest?.abort();
      StemDiagrams.disposeWithin(detail);
      if (mountedLab?.dispose) mountedLab.dispose();
      else mountedLab?.destroy?.();
      mountedLab = null;
    }
    signal?.addEventListener('abort', () => { listRequest?.abort(); stopPreview(); }, { once: true });
    const route = verifiedOnly ? 'lab-questions' : 'manage';
    function practice(q) {
      return launchSingleQuestion(q, {
        forceSplit: verifiedOnly || q.has_lab,
        verifiedOnly,
        returnTo: () => window.StemStore.actions.navigate(route, { question_id: q.id })
      });
    }

    function makeRow(q) {
      const row = node('article', '', 'qw-row');
      const title = button(displayTitle(q), () => inspect(q, { reveal: true }), 'qw-row-title');
      title.setAttribute('aria-pressed', String(selected?.id === q.id));
      const top = node('div', '', 'qw-row-top');
      top.append(node('span', 'Q#' + q.id, 'qw-id'), badge(q, verifiedOnly));
      const sub = taxonomy.subjects.find(s => s.id === q.stem_subject_id);
      const chap = sub?.chapters.find(c => c.id === q.stem_chapter_id);
      const labels = [sub?.name_th || q.subject, chap?.name_th, q.collection_display_title || q.collection_title || q.contest_name].filter(Boolean);
      const meta = node('p', labels.join(' · '), 'qw-meta');
      const foot = node('div', '', 'qw-row-foot');
      const actions = node('div', '', 'tools');
      if (q.has_lab) actions.append(button(verifiedOnly ? 'พรีวิว Lab' : 'เปิด Lab', () => inspect(q, { reveal: true, jumpToLab: true })));
      actions.append(button('ฝึกข้อนี้', () => practice(q), verifiedOnly ? 'primary' : ''));
      if (!verifiedOnly) foot.append(node('span', `ทำ ${q.attempt_count || 0} · ผิดพลาด ${q.error_count || 0}`, 'qw-meta tabular-num'));
      foot.append(actions);
      row.append(top, title, meta, foot);
      rows.set(q.id, { row, title });
      return row;
    }

    function markSelected(q) {
      selected = q;
      for (const [id, refs] of rows) {
        refs.row.classList.toggle('is-selected', id === q.id);
        refs.title.setAttribute('aria-pressed', String(id === q.id));
      }
    }

    async function refreshQuestion(q) {
      if (signal?.aborted) return;
      await load('', q.id, true);
    }

    async function inspect(q, { reveal = false, jumpToLab = false } = {}) {
      stopPreview();
      const request = new AbortController();
      previewRequest = request;
      markSelected(q);
      root.classList.toggle('is-detail', reveal || root.classList.contains('is-detail'));
      const head = node('header', '', 'qw-detail-head');
      const back = button('กลับรายการโจทย์', () => {
        root.classList.remove('is-detail');
        rows.get(q.id)?.title.focus();
      }, 'btn-quiet qw-back');
      const metadata = node('div', '', 'qw-row-top');
      metadata.append(node('span', 'Q#' + q.id, 'qw-id'), badge(q, verifiedOnly));
      const heading = node('h2', displayTitle(q));
      heading.tabIndex = -1;
      head.append(back, metadata, heading);
      const actions = node('div', '', 'tools');
      actions.append(button('ฝึกข้อนี้', () => practice(q), 'primary'));
      head.append(actions);

      const stem = node('section', '', 'qw-question-stem');
      const questionBody = node('div');
      let translated = q.translation;
      let showThai = false;
      const translate = button('แปลไทย (ข้อนี้)', async control => {
        control.disabled = true;
        try {
          if (!showThai && !translated?.content_th) {
            const res = await api(labRoute(q.id) + '/translate', requestOptions('POST', { scope: 'question' }));
            translated = res.translation;
          }
          showThai = !showThai;
          renderStem(questionBody, q, showThai ? translated : null);
          control.textContent = showThai ? 'แสดงต้นฉบับ' : 'แปลไทย (ข้อนี้)';
        } catch (error) { actionStatus.textContent = message(error); }
        finally { control.disabled = false; }
      }, 'btn-quiet');
      const stemHead = node('div', '', 'qw-section-head');
      stemHead.append(node('h3', 'โจทย์และตัวเลือก'), translate);
      stem.append(stemHead, questionBody);
      renderStem(questionBody, q);

      const lab = node('section', '', 'qw-labs');
      const labHead = node('div', '', 'qw-section-head');
      const labTitle = node('h3', verifiedOnly ? 'พรีวิว Lab' : 'Lab ประจำข้อ');
      const labBody = node('div', 'กำลังโหลด Lab…', 'hint qw-lab-body');
      const labActions = node('div', '', 'tools');
      labHead.append(labTitle, labActions);
      lab.append(labHead, labBody);
      const actionStatus = node('p', '', 'hint');
      actionStatus.setAttribute('role', 'status');

      const refresh = () => refreshQuestion(q);
      if (isAdmin) {
        labActions.append(
          button('เพิ่ม Lab', () => labEditor(q, null, refresh)),
          button('คัดลอก AI Lab Prompt', async control => {
            control.disabled = true;
            try {
              const data = await api('/studio/build-prompt', requestOptions('POST', { question_id: q.id }));
              try {
                await navigator.clipboard.writeText(data.prompt);
                actionStatus.textContent = 'คัดลอกพรอมต์สำหรับ Q#' + q.id + ' แล้ว';
              } catch {
                const view = drawer('AI Lab Prompt · Q#' + q.id);
                const text = document.createElement('textarea');
                text.readOnly = true; text.rows = 14; text.value = data.prompt;
                field(view.body, 'พรอมต์สำหรับคัดลอก', text);
                text.select();
              }
            } catch (error) { actionStatus.textContent = message(error); }
            finally { control.disabled = false; }
          })
        );
        if (!q.has_lab) {
          const queue = button(q.in_lab_queue ? 'อยู่ในคิวสร้างแล้ว' : 'ส่งเข้าคิวสร้าง Lab', async control => {
            control.disabled = true;
            try {
              await api('/lab-queue/enqueue', requestOptions('POST', { question_id: q.id }));
              refresh();
            } catch (error) { actionStatus.textContent = message(error); control.disabled = false; }
          });
          queue.disabled = q.in_lab_queue;
          labActions.append(queue);
        }
      }

      detail.replaceChildren(head, actionStatus, ...(verifiedOnly ? [lab, stem] : [stem]));
      if (isAdmin && !verifiedOnly) {
        const taxonomyPanel = node('section', '', 'qw-classification');
        taxonomyPanel.append(node('h3', 'จัดหมวดโจทย์'));
        const picker = targetPicker(taxonomyPanel, {
          subject_id: q.stem_subject_id, chapter_id: q.stem_chapter_id
        }, { chapterOnly: true });
        taxonomyPanel.append(button('บันทึกวิชาและบทเรียน', async control => {
          control.disabled = true;
          try {
            const { subject_id, chapter_id } = picker.read();
            await api(labRoute(q.id) + '/taxonomy', requestOptions('PATCH', { subject_id, chapter_id }));
            refresh();
          } catch (error) { actionStatus.textContent = message(error); control.disabled = false; }
        }));
        detail.append(taxonomyPanel);
      }
      if (!verifiedOnly) detail.append(lab);
      if (reveal && small.matches) {
        heading.focus({ preventScroll: true });
        detail.scrollIntoView({ block: 'start' });
      }

      try {
        const options = { signal: request.signal };
        const [diagrams, resources] = await Promise.all([
          api(labRoute(q.id) + '/diagrams' + (isAdmin ? '?include_solution=1' : ''), options),
          api(labRoute(q.id) + '/labs' + (isAdmin ? '?admin_preview=1' : ''), options)
        ]);
        if (request.signal.aborted) return;
        const verified = new Set((q.verified_labs || []).map(item => item.source + ':' + item.id));
        const labs = [
          ...(diagrams.items || []).map(item => ({ item, kind: 'diagram', label: item.spec?.title || item.lab_code || item.renderer })),
          ...(resources.question_labs || []).map(item => ({ item, kind: 'resource', label: item.title }))
        ].filter(({ item, kind }) => !verifiedOnly || verified.has(kind + ':' + item.id));
        labBody.replaceChildren();
        if (!labs.length) {
          labBody.append(node('p', 'ยังไม่มี Lab สำหรับข้อนี้', 'hint'));
          return;
        }
        const stage = node('div', '', 'qw-preview');
        async function change(control, method, endpoint, data, confirmation) {
          if (confirmation && !window.confirm(confirmation)) return;
          control.disabled = true;
          try {
            await api(endpoint, data ? requestOptions(method, data) : { method });
            refresh();
          } catch (err) { actionStatus.textContent = message(err); }
          finally { control.disabled = false; }
        }
        function preview({ item, kind }) {
          if (mountedLab?.dispose) mountedLab.dispose();
          else mountedLab?.destroy?.();
          mountedLab = null;
          StemDiagrams.disposeWithin(stage);
          stage.replaceChildren();
          if (kind === 'resource') {
            mountedLab = StemResourceStudio.launchResourceViewer(item, stage, {
              managed: false, solutionUnlocked: resources.solution_unlocked
            });
            if (!mountedLab) stage.append(node('p', 'Lab นี้ยังไม่มี Workbench ให้เล่น', 'hint'));
          } else {
            mountedLab = StemDiagrams.mountRenderer(stage, item.renderer, item.spec, { eager: true, inline: true });
          }
        }
        if (verifiedOnly) {
          const picker = dropdown(labs.map(({ label }, index) => [index, label]));
          if (labs.length > 1) field(labBody, 'เลือก Lab', picker);
          picker.addEventListener('change', () => preview(labs[Number(picker.value)]));
          labBody.append(stage);
          preview(labs[0]);
        } else {
          for (const [index, entry] of labs.entries()) {
            const { item, kind, label } = entry;
            const card = node('article', '', 'qw-lab-item');
            const controls = node('div', '', 'tools');
            const endpoint = kind === 'resource' ? '/registry/' + encodeURIComponent(item.id) : '/diagrams/' + item.id;
            controls.append(button('พรีวิว / เล่น', () => {
              card.append(stage);
              preview(entry);
            }));
            if (isAdmin || item.can_manage) {
              if (kind === 'resource' && item.binding_id) {
                controls.append(button(item.hidden_for_practice ? 'แสดงในโจทย์นี้' : 'ซ่อนจากโจทย์นี้', control =>
                  change(control, 'PATCH', endpoint + '/bind/' + item.binding_id, { hidden_for_practice: !item.hidden_for_practice })));
              }
              controls.append(button('แก้ไข / แทนที่', () => labEditor(q, item, refresh)));
              const unbind = kind === 'resource'
                ? endpoint + '/bind/' + item.binding_id : labRoute(q.id) + endpoint;
              if (kind === 'diagram' || item.binding_id) {
                controls.append(button('ยกเลิกผูกกับข้อนี้', control => change(control, 'DELETE', unbind, null, 'ยกเลิกการผูก Lab นี้กับ Q#' + q.id + '?')));
              }
              controls.append(button('ลบ Lab', control => change(control, 'DELETE', endpoint, null, 'ลบ Lab นี้ออกจากคลังและทุกข้อที่ผูกไว้?'), 'danger-quiet'));
              if (kind === 'diagram') {
                const select = dropdown(visibilityOptions, item.visibility);
                field(card, 'การแสดงผล', select);
                select.addEventListener('change', async () => {
                  await change(select, 'PATCH', endpoint, { visibility: select.value });
                  if (select.isConnected) select.value = item.visibility;
                });
              }
            }
            card.prepend(node('h4', label));
            card.append(controls);
            labBody.append(card);
            if (jumpToLab && index === 0) {
              card.append(stage);
              preview(entry);
            }
          }
          if (jumpToLab) lab.scrollIntoView({ block: 'start' });
        }
      } catch (err) {
        if (!request.signal.aborted) labBody.textContent = message(err);
      }
    }

    async function load(before = '', prefer = '', preserveDetail = false) {
      listRequest?.abort();
      const request = new AbortController();
      listRequest = request;
      const query = new URLSearchParams({ limit: '18' });
      if (verifiedOnly) query.set('has_lab', '1');
      for (const [key, control] of controls) if (control.value.trim()) query.set(key, control.value.trim());
      if (before) query.set('before', before);
      status.textContent = 'กำลังโหลด…';
      more.disabled = true;
      try {
        const data = await api('/questions?' + query, { signal: request.signal });
        if (request.signal.aborted) return;
        if (!before) { rows.clear(); list.replaceChildren(); }
        for (const q of data.items) list.append(makeRow(q));
        next = data.next_before;
        more.hidden = !next;
        status.textContent = rows.size ? rows.size.toLocaleString('th-TH') + ' ข้อที่แสดง' : 'ไม่พบโจทย์ที่ตรงกับตัวกรอง';
        if (!before) {
          let match = data.items.find(item => String(item.id) === String(prefer));
          if (!match && prefer) {
            const direct = new URLSearchParams({ question_id: prefer });
            if (verifiedOnly) direct.set('has_lab', '1');
            match = (await api('/questions?' + direct, { signal: request.signal })).items[0];
          }
          if (request.signal.aborted) return;
          const first = match || data.items[0];
          if (first) inspect(first, { reveal: Boolean(match && !preserveDetail) });
          else {
            stopPreview();
            selected = null;
            detail.replaceChildren(node('p', 'เลือกตัวกรองเพื่อค้นหาโจทย์', 'hint'));
          }
        }
      } catch (err) {
        if (!request.signal.aborted) status.textContent = message(err);
      } finally {
        if (!request.signal.aborted) more.disabled = false;
      }
    }
    function resetAndLoad() {
      root.classList.remove('is-detail');
      load();
    }
    form.addEventListener('submit', event => { event.preventDefault(); resetAndLoad(); });
    form.addEventListener('change', event => { if (event.target.tagName === 'SELECT') resetAndLoad(); });
    await load('', questionId);
  }

  window.StemQuestionWorkspaces = { render };
})();
