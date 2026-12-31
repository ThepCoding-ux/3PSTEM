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

  const filters = [
    ['all', 'ทั้งหมด'], ['has_lab', 'มี Lab แล้ว'], ['multi_version', 'มีหลายเวอร์ชัน'],
    ['unverified', 'รอยืนยัน Lab'], ['verified', 'ยืนยันแล้ว (Verified)'], ['no_lab', 'ยังไม่มี Lab']
  ];
  const reviewLabels = { verified: 'Verified Lab', unverified: 'รอยืนยัน', archived: 'เก็บเข้ากรุ' };
  const versionName = item => 'v' + item.version_no;

  function displayTitle(q) {
    return String(q.title || q.content || 'โจทย์').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 130);
  }

  function badge(q, verifiedOnly) {
    const lab = q.verified_labs?.[0];
    if (!verifiedOnly && q.primary_lab) return reviewBadge(q.primary_lab);
    const label = lab ? (verifiedOnly ? (lab.source === 'resource' && !labTypes[lab.renderer] ? 'Dual-Mode' : labTypes[lab.renderer] || (q.stem_subject_id === 'biology' ? 'Bio' : q.stem_subject_id === 'physics' ? 'Physics' : '2D'))
      : 'มี Lab · ' + (rendererOptions.find(([key]) => key === lab.renderer)?.[1] || (lab.source === 'resource' ? 'Dual-Mode' : lab.renderer)))
      : q.in_lab_queue ? 'อยู่ในคิวสร้าง' : 'ยังไม่มี Lab';
    return node('span', label, 'qw-badge ' + (lab ? 'is-ready' : q.in_lab_queue ? 'is-queued' : ''));
  }

  function reviewBadge(item) {
    return node('span', reviewLabels[item.review_status], 'qw-badge ' +
      (item.review_status === 'verified' ? 'is-ready' : item.review_status === 'unverified' ? 'is-queued' : ''));
  }

  function versionBadges(container, q) {
    if (q.primary_lab) container.append(node('span', versionName(q.primary_lab) + ' · ใช้งานอยู่', 'qw-badge'));
    if (q.lab_version_count > 1) container.append(node('span', q.lab_version_count + ' เวอร์ชัน', 'qw-badge'));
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
    if (!verifiedOnly) add('lab_status', 'คิวและข้อผิดพลาด', dropdown([
      ['', 'ทุกข้อ'], ['queued', 'อยู่ในคิวสร้าง'], ['errors', 'Error Log']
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

    let activeFilter = 'all';
    let currentPanel = 'versions';
    let reviewAnchor = '';
    const filterButtons = new Map();
    if (!verifiedOnly) {
      const bar = node('div', '', 'qw-version-filters');
      bar.setAttribute('role', 'group');
      bar.setAttribute('aria-label', 'ตัวกรองเวอร์ชัน Lab');
      for (const [key, label] of filters) {
        const count = node('span', '', 'qw-filter-count tabular-num');
        const control = button(label, () => {
          activeFilter = key;
          for (const [id, item] of filterButtons) item.control.setAttribute('aria-pressed', String(id === key));
          resetAndLoad();
        }, 'chip-btn');
        control.setAttribute('aria-pressed', String(key === activeFilter));
        control.append(count);
        filterButtons.set(key, { control, count });
        bar.append(control);
      }
      root.prepend(bar);
    }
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
      const badges = node('div', '', 'qw-version-badges');
      versionBadges(badges, q);
      badges.append(badge(q, verifiedOnly));
      top.append(node('span', 'Q#' + q.id, 'qw-id'), badges);
      const sub = taxonomy.subjects.find(s => s.id === q.stem_subject_id);
      const chap = sub?.chapters.find(c => c.id === q.stem_chapter_id);
      const labels = [sub?.name_th || q.subject, chap?.name_th, q.collection_display_title || q.collection_title || q.contest_name].filter(Boolean);
      const meta = node('p', labels.join(' · '), 'qw-meta');
      const foot = node('div', '', 'qw-row-foot');
      const actions = node('div', '', 'tools');
      if (q.has_lab || q.lab_version_count) actions.append(button(verifiedOnly ? 'พรีวิว Lab' : 'เปิด Lab', () => inspect(q, { reveal: true, jumpToLab: true })));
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
      if (selected?.id !== q.id) currentPanel = 'versions';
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
      if (verifiedOnly) actions.append(button('จัดการเวอร์ชัน', () => window.StemStore.actions.navigate('manage', { question_id: q.id })));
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
          button('Hybrid AI Lab Studio', () => StemAiLabStudio.open({
            question_id: q.id, question: q, subject_id: q.stem_subject_id, chapter_id: q.stem_chapter_id
          }, refresh)),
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

      detail.replaceChildren(head, actionStatus);
      const info = node('div', '', 'qw-question-info');
      const testPanel = node('section', '', 'qw-version-test');
      const stage = node('div', '', 'qw-preview');
      const previewTitle = node('h3', 'พรีวิว Lab');
      const previewControl = node('div', '', 'qw-version-preview-control');
      testPanel.append(previewTitle, previewControl, stage);
      info.append(stem);
      const tabs = node('nav', '', 'qw-version-tabs');
      tabs.setAttribute('aria-label', 'ส่วนของรายละเอียดโจทย์');
      const panelControls = new Map();
      function openPanel(panel) {
        currentPanel = panel;
        for (const [name, control] of panelControls) control.setAttribute('aria-pressed', String(name === panel));
        lab.hidden = panel !== 'versions';
        testPanel.hidden = panel === 'info';
        info.hidden = panel !== 'info';
      }
      if (verifiedOnly) detail.append(lab, stem);
      else {
        for (const [name, title] of [
          ['versions', 'เวอร์ชัน Lab (' + (q.lab_version_count || 0) + ')'],
          ['preview', 'พรีวิว & ทดสอบ'],
          ['info', 'ข้อมูลโจทย์ & หมวดหมู่']
        ]) {
          const control = button(title, () => openPanel(name), 'chip-btn');
          panelControls.set(name, control);
          tabs.append(control);
        }
        detail.append(tabs, lab, testPanel, info);
        stage.append(node('p', 'เลือกเวอร์ชันเพื่อทดสอบ Lab', 'hint'));
        openPanel(jumpToLab ? 'preview' : currentPanel);
      }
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
        info.append(taxonomyPanel);
      }

      if (reveal && small.matches) {
        heading.focus({ preventScroll: true });
        detail.scrollIntoView({ block: 'start' });
      }

      try {
        const response = await api(labRoute(q.id) + '/labs' + (isAdmin ? '?admin_preview=1' : ''), { signal: request.signal });
        if (request.signal.aborted) return;
        const versions = (response.versions || []).filter(item => !verifiedOnly ||
          item.is_primary && item.review_status === 'verified');
        labBody.replaceChildren();
        function preview(item) {
          if (mountedLab?.dispose) mountedLab.dispose();
          else mountedLab?.destroy?.();
          mountedLab = null;
          stage.replaceChildren();
          previewTitle.textContent = 'พรีวิว ' + versionName(item) + ' · ' + item.title;
          if (item.lab_source === 'resource') {
            mountedLab = StemResourceStudio.launchResourceViewer(item, stage, {
              managed: false, solutionUnlocked: response.solution_unlocked
            });
            if (!mountedLab) stage.append(node('p', 'Lab นี้ยังไม่มี Workbench ให้เล่น', 'hint'));
          } else if (item.spec) {
            mountedLab = StemDiagrams.mountRenderer(stage, item.renderer, item.spec, { eager: true, inline: true });
          } else {
            stage.append(node('p', 'เปิด Lab นี้ไม่ได้ ตรวจรูปแบบสเปกแล้วบันทึกใหม่', 'hint'));
          }
        }
        if (verifiedOnly) {
          if (versions[0]) {
            labBody.append(stage);
            preview(versions[0]);
          } else labBody.append(node('p', 'ยังไม่มี Lab หลักที่ยืนยันแล้ว', 'hint'));
          return;
        }
        if (!versions.length) labBody.append(node('p', 'ยังไม่มีเวอร์ชัน Lab สำหรับข้อนี้', 'hint'));
        for (const item of versions) {
          const card = node('article', '', 'qw-lab-item qw-version-card');
          const badges = node('div', '', 'qw-version-badges');
          badges.append(node('span', versionName(item), 'qw-badge tabular-num'));
          if (item.is_primary) badges.append(node('span', 'ใช้งานอยู่ (หลัก)', 'qw-badge is-ready'));
          const kind = item.lab_source === 'resource'
            ? (item.resource_kind === '2d_problem_lab' ? 'Dual-Mode' : StemResourceStudio.KIND_LABELS?.[item.resource_kind] || item.resource_kind)
            : rendererOptions.find(([key]) => key === item.renderer)?.[1] || item.renderer;
          badges.append(reviewBadge(item), node('span', kind, 'qw-badge'));
          const date = node('time', item.created_at ? new Date(item.created_at.replace(' ', 'T') + (item.created_at.endsWith('Z') ? '' : 'Z')).toLocaleString('th-TH') : '', 'qw-meta');
          if (item.created_at) date.dateTime = item.created_at.replace(' ', 'T');
          const controls = node('div', '', 'tools');
          card.append(badges, node('h4', item.title), date, controls);
          const notes = node('details', '', 'qw-version-note');
          notes.append(node('summary', 'บันทึกการตรวจทาน'));
          const note = isAdmin ? field(notes, 'บันทึกการตรวจทาน', input('text', item.version_note || '')) : null;
          if (note) note.maxLength = 1000;
          else if (item.version_note) card.append(node('p', item.version_note, 'hint'));
          const versionEndpoint = labRoute(q.id) + '/labs/' + encodeURIComponent(item.lab_key);
          async function mutate(control, action) {
            if (action === 'delete' && !window.confirm('ลบการผูก ' + versionName(item) + ' กับ Q#' + q.id + '?')) return;
            control.disabled = true;
            try {
              if (action === 'delete') {
                const data = await api(versionEndpoint, { method: 'DELETE' });
                reviewAnchor = data.primary?.lab_key || '';
              } else {
                await api(versionEndpoint, requestOptions('PATCH', { action, version_note: note.value }));
                reviewAnchor = item.lab_key;
              }
              currentPanel = 'versions';
              refresh();
            } catch (error) { actionStatus.textContent = message(error); }
            finally { control.disabled = false; }
          }
          controls.append(button('พรีวิว', () => {
            preview(item);
            previewControl.querySelector('select').value = item.lab_key;
            openPanel('preview');
            tabs.scrollIntoView({ block: 'start' });
          }));
          if (isAdmin) {
            if (item.review_status === 'archived') controls.append(button('กู้คืน', control => mutate(control, 'restore')));
            else {
              if (!item.is_primary) controls.append(button('ตั้งเป็นหลัก', control => mutate(control, 'set_primary')));
              controls.append(item.review_status === 'verified'
                ? button('ยกเลิกการยืนยัน', control => mutate(control, 'unverify'))
                : button('ยืนยัน Lab', control => mutate(control, 'verify'), 'primary'));
              if (!item.is_shared) controls.append(button('แก้ไข Lab', () => labEditor(q, item, refresh)));
              controls.append(button('เก็บเข้ากรุ', control => mutate(control, 'archive')));
            }
            controls.append(button('ลบเวอร์ชันนี้', control => mutate(control, 'delete'), 'danger-quiet'));
            notes.append(button('บันทึกการตรวจทาน', control => mutate(control, 'note'), 'btn-quiet'));
            card.append(notes);
          }
          if (item.lab_key === reviewAnchor) {
            reviewAnchor = '';
            requestAnimationFrame(() => {
              if (!card.isConnected) return;
              const first = controls.querySelector('button');
              first?.focus({ preventScroll: true });
              card.scrollIntoView({ block: 'start' });
            });
          }
          labBody.append(card);
        }
        const primary = versions.find(item => item.is_primary);
        if (versions.length) {
          const first = primary || versions[0];
          const select = dropdown(versions.map(item => [item.lab_key, versionName(item) + ' · ' + item.title]), first.lab_key);
          field(previewControl, 'เวอร์ชันที่ทดสอบ', select);
          select.addEventListener('change', () => preview(versions.find(item => item.lab_key === select.value)));
          preview(first);
        }
        if (jumpToLab) testPanel.scrollIntoView({ block: 'start' });
      } catch (err) {
        if (!request.signal.aborted) labBody.textContent = message(err);
      }
    }

    async function load(before = '', prefer = '', preserveDetail = false) {
      listRequest?.abort();
      const request = new AbortController();
      listRequest = request;
      const query = new URLSearchParams({ limit: '18' });
      if (verifiedOnly) {
        query.set('has_lab', '1');
        query.set('lab_filter', 'verified');
        query.set('primary_lab_only', '1');
      } else {
        if (activeFilter !== 'all') query.set('lab_filter', activeFilter);
        if (!before) query.set('include_lab_counts', '1');
      }
      for (const [key, control] of controls) if (control.value.trim()) query.set(key, control.value.trim());
      if (before) query.set('before', before);
      status.textContent = 'กำลังโหลด…';
      more.disabled = true;
      try {
        const data = await api('/questions?' + query, { signal: request.signal });
        if (request.signal.aborted) return;
        if (data.lab_counts) {
          for (const [key, item] of filterButtons) item.count.textContent = Number(data.lab_counts[key] || 0).toLocaleString('th-TH');
        }
        if (!before) { rows.clear(); list.replaceChildren(); }
        for (const q of data.items) list.append(makeRow(q));
        next = data.next_before;
        more.hidden = !next;
        status.textContent = rows.size ? rows.size.toLocaleString('th-TH') + ' ข้อที่แสดง' : 'ไม่พบโจทย์ที่ตรงกับตัวกรอง';
        if (!before) {
          let match = data.items.find(item => String(item.id) === String(prefer));
          if (!match && prefer) {
            const direct = new URLSearchParams({ question_id: prefer });
            if (verifiedOnly) {
              direct.set('has_lab', '1');
              direct.set('lab_filter', 'verified');
              direct.set('primary_lab_only', '1');
            }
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
