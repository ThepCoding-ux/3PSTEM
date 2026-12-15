(() => {
  const subjects = ['math', 'physics', 'chemistry', 'biology'];
  const names = ['คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา'];
  const labNames = {
    'starter-calculus-3d': 'พื้นผิวและเส้นสัมผัสในสามมิติ',
    'starter-physics-projectile': 'การเคลื่อนที่แบบโพรเจกไทล์',
    'starter-chem-titration': 'กราฟไทเทรตกรดและเบส',
    'starter-bio-cell': 'การหายใจระดับเซลล์'
  };
  const modes = [['notes', 'ชีทสรุป'], ['lab', 'ห้องทดลอง (Lab)'], ['questions', 'ฝึกโจทย์พร้อม Lab']];
  const sections = ['chapters', 'notes', 'lab', 'questions'];
  let graph;
  let graphRequest;
  let graphFailed = false;
  let last;
  let profileReady;
  let storageKey;
  let badgeRequest;
  let toastTimer;
  let mapMode = false;
  let selectedChapter = '';

  const url = (view, target = {}, filters = {}) => {
    const search = new URLSearchParams();
    if (view !== 'overview') search.set('view', view);
    for (const key of ['subject_id', 'chapter_id', 'subtopic_id']) if (target[key]) search.set(key, target[key]);
    for (const key of ['q', 'subview', 'question_id', 'collection_id', 'lab_id', 'source', 'difficulty', 'diffMin', 'diffMax']) if (filters[key]) search.set(key, filters[key]);
    return search.size ? '/?' + search : '/';
  };

  function navigate(view, target = {}, filters = {}) {
    const href = url(view, target, filters);
    if (href !== location.pathname + location.search) history.pushState({}, '', href);
    showLocation();
  }

  function showLocation() {
    if (!state.taxonomy) return;
    const params = new URLSearchParams(location.search);
    const view = sections.includes(params.get('view')) ? params.get('view') : 'overview';
    const target = {};
    const subject = state.taxonomy.subjects.find(item => item.id === params.get('subject_id'));
    const chapter = subject?.chapters.find(item => item.id === params.get('chapter_id'));
    const topic = chapter?.subtopics.find(item => item.id === params.get('subtopic_id'));
    if (subject) target.subject_id = subject.id;
    if (chapter) target.chapter_id = chapter.id;
    if (topic) target.subtopic_id = topic.id;
    const filters = Object.fromEntries(['q', 'subview', 'question_id', 'collection_id', 'lab_id', 'source', 'difficulty', 'diffMin', 'diffMax']
      .map(key => [key, params.get(key) || '']));
    choose(target, filters, view, { fromLocation: true });
  }

  function bindLink(caption, view, target = {}, filters = {}, cls = '') {
    const link = node('a', caption, cls);
    link.href = url(view, target, filters);
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      navigate(view, target, filters);
    });
    return link;
  }

  function reconcile(item) {
    if (item && (!last || Number(item.updated_at) >= Number(last.updated_at))) last = item;
    if (last && storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(last)); } catch {}
    }
    if (state.tab === 'overview' && $('study-resume')) renderResume($('study-resume'));
  }

  function initProfile() {
    if (!profileReady) {
      profileReady = fetch('/api/study-profile').then(async response => {
        if (!response.ok) return;
        const { id } = await response.json();
        if (!id) return;
        storageKey = '3pstem-resume:' + id;
        try { reconcile(JSON.parse(localStorage.getItem(storageKey))); } catch {}
      }).catch(() => {});
      api('/resume').then(result => reconcile(result.resume)).catch(() => {});
    }
    return profileReady;
  }

  async function remember(item) {
    if (!item?.id) return;
    const stamped = { ...item, updated_at: Date.now() };
    reconcile(stamped);
    await initProfile();
    reconcile(stamped);
    api('/resume', requestOptions('POST', stamped)).then(result => reconcile(result.resume)).catch(() => {});
  }

  async function resume() {
    if (!last) return;
    const entry = last;
    if (entry.kind === 'question') {
      const result = await api('/questions?question_id=' + encodeURIComponent(entry.id));
      if (!result.items?.length) throw new Error('โจทย์ล่าสุดไม่มีอยู่ในคลังแล้ว');
      return launchSingleQuestion(result.items[0], { forceSplit: entry.split === true });
    }
    if (entry.kind === 'lab' && window.StemStarterLabs?.LABS.some(lab => lab.id === entry.id)) return openStarter(entry.id);
    navigate(entry.view || 'notes', entry, entry.kind === 'lab' ? { lab_id: entry.id } : {});
  }

  function renderResume(tile) {
    tile.replaceChildren(node('h2', 'ทำต่อจากล่าสุด'));
    if (last) {
      tile.append(node('p', last.label || 'เปิดกิจกรรมล่าสุด'));
      tile.append(button('ทำต่อ', async self => {
        self.disabled = true;
        try { await resume(); } catch (error) { toast(message(error)); }
        finally { self.disabled = false; }
      }, 'primary'));
    } else {
      tile.append(node('p', 'เริ่มจากบทเรียนหรือห้องทดลองที่สนใจ'));
      tile.append(bindLink('เลือกบทเรียน', 'chapters', {}, {}, 'button'));
    }
  }

  function loadGraph() {
    if (!graphRequest) {
      graphRequest = api('/hub/graph?local=1').then(value => {
        graph = value;
        graphFailed = false;
        return value;
      }).catch(() => { graphFailed = true; });
    }
    return graphRequest;
  }

  function renderSubjects(row) {
    const available = state.taxonomy?.subjects || [];
    const metrics = graph?.subjects || graph?.graph?.subjects || [];
    row.replaceChildren();
    subjects.forEach((id, i) => {
      const subject = available.find(item => item.id === id);
      const measure = metrics.find(item => item.id === id);
      const starterCount = window.StemStarterLabs?.forSubject(id).length || 0;
      const labs = starterCount + Number(measure?.ready_labs || 0);
      const total = (measure?.chapters || []).reduce((sum, item) => sum + Number(item.questions || 0), 0);
      const solved = Number(measure?.solved || 0);
      const card = bindLink('', 'chapters', { subject_id: id }, {}, 'study-subject');
      const progress = document.createElement('progress');
      progress.max = Math.max(1, total);
      progress.value = solved;
      progress.setAttribute('aria-label', 'จำนวนโจทย์ที่ตอบถูกแล้ว');
      card.append(node('h3', names[i]), node('p', (subject?.chapters?.length || 0) + ' บท · ' + labs + ' Lab', 'study-metrics'));
      if (measure) {
        card.append(progress, node('small', total ? 'ตอบถูก ' + solved + ' จาก ' + total + ' ข้อ' : 'ยังไม่มีโจทย์ประจำบท'));
      } else if (graph) {
        card.append(node('small', 'ยังไม่มีโจทย์ประจำบท'));
      } else if (graphFailed) {
        card.append(node('small', 'โหลดความคืบหน้าไม่ได้'));
      } else {
        card.append(node('span', '', 'study-loading'));
      }
      row.append(card);
    });
  }

  function openStarter(id) {
    const lab = window.StemStarterLabs?.LABS.find(item => item.id === id);
    if (!lab) return;
    remember({ kind: 'lab', id, label: labNames[id] || lab.spec.title, subject_id: lab.subject_id, chapter_id: lab.chapter_id, view: 'lab' });
    window.StemDiagrams.openFullscreenLab(lab.renderer, { ...lab.spec, title: labNames[id] || lab.spec.title });
  }

  function renderHome(container) {
    const top = node('div', '', 'study-home-top');
    const resumeTile = node('section', '', 'study-feature study-enter');
    resumeTile.id = 'study-resume';
    renderResume(resumeTile);
    const discovery = node('section', '', 'study-feature study-enter');
    discovery.append(node('h2', 'ค้นหาโจทย์ด่วน'));
    const form = document.createElement('form');
    form.className = 'study-search';
    const input = document.createElement('input');
    input.type = 'search';
    input.setAttribute('aria-label', 'คำค้นโจทย์');
    input.placeholder = 'เช่น สมการกำลังสอง หรือ triangle';
    const submit = node('button', 'ค้นหา', 'primary');
    form.append(input, submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      navigate('questions', {}, { q: input.value.trim() });
    });
    const picks = node('div', '', 'study-picks');
    for (const id of ['starter-physics-projectile', 'starter-calculus-3d']) {
      picks.append(button(labNames[id], () => openStarter(id), 'chip-btn'));
    }
    discovery.append(form, node('h3', 'Lab แนะนำ'), picks);
    top.append(resumeTile, discovery);
    const course = node('section', '', 'study-courses');
    const row = node('div', '', 'study-course-grid');
    course.append(node('h2', 'เลือกวิชาและบทเรียน'), row);
    renderSubjects(row);
    container.append(top, course);
    loadGraph().then(() => { if (row.isConnected) renderSubjects(row); });
    initProfile();
  }

  function renderChapters(container) {
    const subjectList = node('nav', '', 'study-subject-strip');
    subjectList.setAttribute('aria-label', 'เลือกวิชา');
    for (const subject of state.taxonomy.subjects) {
      const link = bindLink(subject.name_th, 'chapters', { subject_id: subject.id }, {}, 'button');
      if (subject.id === state.target.subject_id) link.setAttribute('aria-current', 'page');
      subjectList.append(link);
    }
    container.append(subjectList);
    const selected = state.taxonomy.subjects.find(item => item.id === state.target.subject_id);
    if (!selected) {
      const grid = node('div', '', 'study-course-grid');
      renderSubjects(grid);
      container.append(grid);
      loadGraph().then(() => { if (grid.isConnected) renderSubjects(grid); });
      return;
    }
    const toggle = button(mapMode ? 'ดูเป็นรายการ' : 'แผนผังบทเรียน', () => {
      mapMode = !mapMode;
      reload();
    });
    toggle.setAttribute('aria-pressed', String(mapMode));
    container.append(toggle);
    if (mapMode) {
      const map = node('div', '', 'study-map-wrap');
      const entry = node('p', selected.name_th, 'study-map-root');
      const list = node('div', '', 'study-map');
      const preview = node('section', '', 'study-feature study-map-preview');
      preview.setAttribute('aria-live', 'polite');
      const entries = selected.chapters;
      const selectChapter = chapter => {
        selectedChapter = chapter.id;
        const measured = graph?.subjects?.find(item => item.id === selected.id)?.chapters?.find(item => item.id === chapter.id);
        const count = measured?.questions ?? chapter.question_count ?? 0;
        const labs = (window.StemStarterLabs?.forChapter(chapter.id).length || 0) + (measured?.ready_labs || 0);
        const target = { subject_id: selected.id, chapter_id: chapter.id };
        preview.replaceChildren(node('h3', chapter.name_th), node('p', count + ' ข้อ · ' + labs + ' Lab'));
        const links = node('div', '', 'study-picks');
        for (const [view, label] of modes) links.append(bindLink(label, view, target, {}, 'button'));
        preview.append(links);
        for (const option of list.children) option.setAttribute('aria-pressed', String(option.dataset.chapter === chapter.id));
      };
      for (const chapter of entries) {
        const option = button(chapter.name_th, () => selectChapter(chapter), 'study-map-node');
        option.dataset.chapter = chapter.id;
        list.append(option);
      }
      const first = entries.find(chapter => chapter.id === selectedChapter) || entries[0];
      if (first) selectChapter(first);
      else preview.append(node('p', 'วิชานี้ยังไม่มีบทเรียน'));
      map.append(entry, list, preview);
      container.append(map);
      if (!graph) loadGraph().then(() => {
        if (graph && map.isConnected && selectedChapter === first?.id) selectChapter(first);
      });
      return;
    }
    const list = node('ol', '', 'study-chapter-list');
    for (const chapter of selected.chapters) {
      const item = node('li');
      const link = bindLink(chapter.name_th, 'notes', { subject_id: selected.id, chapter_id: chapter.id });
      const starterCount = window.StemStarterLabs?.forChapter(chapter.id).length || 0;
      item.append(link, node('small', (chapter.question_count || 0) + ' ข้อ · ' + starterCount + ' Lab พื้นฐาน'));
      list.append(item);
    }
    container.append(list);
  }

  function paintChapterNavigation() {
    const nav = $('study-chapter-nav');
    nav.replaceChildren();
    const onChapter = Boolean(state.target.chapter_id) && modes.some(([view]) => state.tab === view);
    nav.hidden = !onChapter;
    if (!onChapter) return;
    nav.append(bindLink('← เลือกบท', 'chapters', { subject_id: state.target.subject_id }, {}, 'button'));
    for (const [view, label] of modes) {
      const link = bindLink(label, view, state.target, {}, 'button');
      if (view === state.tab) link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
  }

  function refreshBadge() {
    if (badgeRequest) return badgeRequest;
    badgeRequest = api('/crystallization/hub?limit=1').then(result => {
      const count = Number(result.summary?.inbox || 0) + Number(result.summary?.reviewing || 0);
      const badge = $('crystallization-count');
      badge.textContent = count.toLocaleString('th-TH');
      badge.hidden = count === 0;
      $('crystallization-link').setAttribute('aria-label', 'ศูนย์ตกผลึก · รอจัดการ ' + count + ' รายการ');
    }).catch(() => {}).finally(() => { badgeRequest = null; });
    return badgeRequest;
  }

  function toast(text) {
    const item = $('study-toast');
    item.textContent = text;
    item.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { item.hidden = true; }, 3000);
  }

  window.addEventListener('popstate', showLocation);
  window.addEventListener('focus', refreshBadge);
  window.addEventListener('3pstem:data-changed', () => {
    graphRequest = null;
    if (state.tab === 'overview') {
      const row = document.querySelector('#content .study-course-grid');
      loadGraph().then(() => { if (row?.isConnected) renderSubjects(row); });
    }
  });
  window.setInterval(() => { if (!document.hidden) refreshBadge(); }, 45000);
  window.addEventListener('stem:crystallization-changed', () => {
    if (badgeRequest) badgeRequest.then(refreshBadge);
    else refreshBadge();
  });
  window.addEventListener('stem:resume', event => remember(event.detail));
  window.StemStudyHome = { url, navigate, showLocation, renderHome, renderChapters, paintChapterNavigation, refreshBadge, remember, toast };
})();
