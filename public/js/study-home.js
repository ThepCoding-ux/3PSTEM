(() => {
  const subjects = ['math', 'physics', 'chemistry', 'biology'];
  const names = ['คณิตศาสตร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา'];
  const showcase = [
    ['showcase-vectors','เวกเตอร์ในสามมิติ','ปรับเวกเตอร์สองตัว แล้วดูมุมกับเส้นฉายเปลี่ยนตาม','3D'],
    ['builtin-3d-physics-projectile','โปรเจกไทล์ 3 มิติ & เวกเตอร์','ปรับความเร็วต้น มุมเงย แรงลม และดูเวกเตอร์ความเร็ว/ความเร่ง','3D'],
    ['showcase-molecules','รูปร่างโมเลกุล VSEPR','หมุนโมเลกุลเพื่อสังเกตมุมพันธะและคู่โดดเดี่ยว','3D'],
    ['builtin-3d-geometry-slicer','ระนาบตัดเรขาคณิต 3 มิติ','เลื่อนและเอียงระนาบตัดทรงลูกบาศก์ พีระมิด กระบอก กรวย','3D']
  ];
  const labNames=Object.fromEntries(showcase.map(([id,title])=>[id,title]));
  const icons=[
    '<path d="m4 18 7-13 9 13zM11 5v13M7 13h9"/>',
    '<path d="M2 12h3c2 0 2-6 5-6s3 12 6 12 3-6 6-6"/>',
    '<path d="M9 3h6m-5 0v6L4 19c-.5 1 .2 2 1.3 2h13.4c1 0 1.8-1 1.3-2L14 9V3M7 15h10"/>',
    '<path d="M6 3c0 7 12 11 12 18M18 3c0 7-12 11-12 18M8 5h8M9 9h6M9 15h6M8 19h8"/>'
  ];
  const previews = [
    '<g opacity=".21"><path d="M39 140l120 27 126-50-117-27z" fill="#707cf7"/><path d="m39 140 129-50 117 27-126 50zM72 148l132-50m-102 58 133-51m-101 60 131-52M78 125l121 25M114 111l120 25M145 99l119 25" stroke="currentColor" fill="none"/></g><path d="M158 139V32m0 107 116-8m-116 8L74 164" stroke="#667da5" opacity=".7"/><path d="m158 139 78-82m-9 1 9-1-1 10" stroke="#9a95ff" stroke-width="4" fill="none"/><path d="m158 139-61-56m1 11-1-11 11 1" stroke="#5bd8fb" stroke-width="4" fill="none"/><path d="m236 56-20 92m-58-8 58 8" stroke="#f4c881" stroke-width="2" stroke-dasharray="5 5"/>',
    '<path d="M44 43v115h238M44 128h238M44 98h238M44 68h238" fill="none" stroke="currentColor" opacity=".26"/><path d="M48 145Q156-29 269 145" fill="none" stroke="#49e3ed" stroke-width="3"/><path d="M48 145Q146 54 245 145" fill="none" stroke="currentColor" stroke-dasharray="5 6" opacity=".5"/><path d="M144 55v102" stroke="#79cbed" stroke-dasharray="3 5"/><circle cx="144" cy="59" r="8" fill="#98f4ec"/><path d="m143 59 42-7" stroke="#ffd799" stroke-width="2"/>',
    '<g stroke="#a8eacb" stroke-width="7" stroke-linecap="round"><path d="m159 88-69-32m69 32 75-35m-75 35 0 63"/></g><circle cx="159" cy="88" r="29" fill="#76e4b6"/><g fill="#c6ebdf"><circle cx="90" cy="56" r="16"/><circle cx="234" cy="53" r="18"/><circle cx="159" cy="151" r="16"/></g><ellipse cx="156" cy="38" rx="20" ry="9" fill="#d6a9ff" opacity=".75"/><path d="M113 83a53 53 0 0 1 90 2" stroke="#ffc785" stroke-dasharray="4 5" fill="none"/>',
    '<g stroke="#667da5" fill="none" opacity=".7"><path d="M90 60l70-30 70 30v75l-70 30-70-30z"/><path d="M90 60l70 30 70-30M160 90v75"/></g><polygon points="52,102 160,64 268,102 160,140" fill="#38bdf8" fill-opacity=".24" stroke="#38bdf8" stroke-width="2"/><polygon points="90,97 160,72 230,97 160,122" fill="#2dd4bf" fill-opacity=".38" stroke="#2dd4bf" stroke-width="2.5"/>'
  ];
  const modes = [['questions', 'ฝึกโจทย์คู่กับ Lab'], ['lab', 'ห้องทดลอง (Lab)'], ['notes', 'ชีทสรุป & PDF']];
  const quickTileSpecs = [
    ['study-sets', 'จัดชุดฝึกเอง', 'เลือกบท & ระดับความยาก', '<path d="M4 6h16M4 12h10M4 18h14"/><circle cx="18" cy="12" r="2"/>'],
    ['hub-sandbox', 'กระดานทด', 'วาดสูตรและทดเลขเร็ว', '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'],
    ['study-quick-copilot', 'ผู้ช่วย AI', 'Socratic 2.0 & สรุปบท', '<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9Z"/>'],
    ['study-papers', 'ชุดที่บันทึกไว้', 'คลังข้อสอบที่จัดเก็บ', '<path d="M5 4h14v17l-7-4-7 4Z"/>']
  ];
  const KNOWN_PACK_TAGS = new Set([
    'POSN', 'PAT1', 'PAT2', 'PAT3', 'TGAT', 'TPAT', 'TPAT3', 'ALEVEL', 'A-LEVEL',
    'NETSAT', 'IJSO', 'IMO', 'IPHO', 'ICHO', 'IBO', 'MWIT', 'TU', 'STEM', 'MOCK', 'OLY', 'OLYMPIAD'
  ]);
  function formatExamPackTitle(rawTitle) {
    const raw = String(rawTitle || '').trim();
    if (!raw) return { tags: [], displayTitle: 'ชุดข้อสอบพร้อมฝึก', rawTitle: '' };
    if (!raw.includes('_')) {
      return { tags: [], displayTitle: raw, rawTitle: raw };
    }
    const tokens = raw.split(/[_\s]+/).filter(Boolean);
    const tags = [];
    const body = [];
    let dateLabel = '';
    for (const tok of tokens) {
      const upper = tok.toUpperCase();
      if (/^\d{8}$/.test(tok)) {
        const isYmd = Number(tok.slice(0, 4)) >= 1990 && Number(tok.slice(0, 4)) <= 2099;
        dateLabel = isYmd
          ? `${tok.slice(6, 8)}/${tok.slice(4, 6)}/${tok.slice(0, 4)}`
          : `${tok.slice(0, 2)}/${tok.slice(2, 4)}/${tok.slice(4, 8)}`;
        continue;
      }
      if ((KNOWN_PACK_TAGS.has(upper) || /^[MPS][1-6]$/i.test(tok)) && tags.length < 3 && !tags.includes(upper)) {
        tags.push(upper);
        continue;
      }
      const partMatch = /^(PART|SET|DAY|ROUND|BOOK|VOL|CH|UNIT)(\d+)$/i.exec(tok);
      if (partMatch) {
        const prefix = partMatch[1][0].toUpperCase() + partMatch[1].slice(1).toLowerCase();
        body.push(`${prefix} ${partMatch[2]}`);
        continue;
      }
      if (/^[A-Z]{2,}$/.test(tok) && tok.length > 2) {
        body.push(tok[0] + tok.slice(1).toLowerCase());
      } else {
        body.push(tok);
      }
    }
    let displayTitle = body.join(' ').trim();
    if (!displayTitle) displayTitle = tags.join(' · ') || raw.replace(/_/g, ' ');
    if (dateLabel) displayTitle = `${displayTitle} (${dateLabel})`;
    return { tags, displayTitle: displayTitle.replace(/_/g, ' '), rawTitle: raw };
  }
  function graphic(path, box='0 0 24 24', cls='') {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',box);
    svg.setAttribute('aria-hidden','true');
    if (cls) svg.setAttribute('class', cls);
    svg.innerHTML=path;
    return svg;
  }
  const icon = (i, cls='') => graphic('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+icons[i]+'</g>', '0 0 24 24', cls);
  const quickIcon = path => graphic('<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+path+'</g>');
  const sections = ['lab-questions', 'manage', 'chat', 'dashboard', 'practice', 'chapter', 'chapters', 'notes', 'lab', 'questions', 'lab-manager'];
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

  const HERO_SQUIRCLES = [
    { tone: 'math', pos: 'sq-tl', label: 'คณิตศาสตร์', path: '<path d="m4 18 7-13 9 13zM11 5v13M7 13h9"/>' },
    { tone: 'physics', pos: 'sq-tr', label: 'ฟิสิกส์', path: '<path d="M2 12h3c2 0 2-6 5-6s3 12 6 12 3-6 6-6"/>' },
    { tone: 'chemistry', pos: 'sq-ml', label: 'เคมี', path: '<path d="M9 3h6m-5 0v6L4 19c-.5 1 .2 2 1.3 2h13.4c1 0 1.8-1 1.3-2L14 9V3M7 15h10"/>' },
    { tone: 'biology', pos: 'sq-mr', label: 'ชีววิทยา', path: '<path d="M6 3c0 7 12 11 12 18M18 3c0 7-12 11-12 18M8 5h8M9 9h6M9 15h6M8 19h8"/>' },
    { tone: 'lab', pos: 'sq-bl', label: 'Lab 3D', path: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zm0 9 8-4.5M12 12v9M12 12 4 7.5"/>' },
    { tone: 'graph', pos: 'sq-br', label: 'Neural Graph', path: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.2 8.2 11 15.6m4.8-7.4L13 15.6M8.5 7h7"/>' }
  ];

  const HERO_MISSIONS = [
    { label: 'วิเคราะห์จุดอ่อนจาก Error Log', action: 'chat', prompt: 'ช่วยวิเคราะห์จุดอ่อนจาก Error Log และจัดแผนทบทวนสำหรับวันนี้ให้หน่อย' },
    { label: 'จัดชุดฝึก 10 ข้อตาม BKT', action: 'practice', opts: { count: 10, title: 'ชุดฝึกอัจฉริยะตาม BKT' } },
    { label: 'ติวโจทย์แบบ Socratic 2.0', action: 'chat', prompt: 'ช่วยติวแนวคิดโจทย์คณิตศาสตร์และฟิสิกส์แบบถามนำ Socratic 2.0 ทีละขั้น' },
    { label: 'เปิดตารางธาตุ 3D & Lab Studio', action: 'lab', tab: 'studio' },
    { label: 'สำรวจ Neural & Obsidian Graph', action: 'dashboard' }
  ];

  const url = (view, target = {}, filters = {}) => {
    const search = new URLSearchParams();
    let basePath = '/';
    if (view === 'manage' || view === 'lab-manager' || (view === 'lab' && (filters.subview === 'queue' || ['queue', 'manage'].includes(filters.tab)))) {
      search.set('workspace', 'manage');
      search.set('tab', view === 'manage' ? (filters.tab || 'questions') : (filters.tab === 'manage' || view === 'lab-manager' ? 'lab-manager' : 'lab-queue'));
    } else if (view === 'lab-questions') {
      search.set('workspace', 'lab-questions');
    } else if (view === 'chat') {
      basePath = '/chat';
    } else if (view === 'dashboard') {
      basePath = '/dashboard';
    } else if (view === 'practice') {
      basePath = '/practice';
    } else if (view === 'chapters' || view === 'chapter' || view === 'notes') {
      basePath = '/study';
      if (view === 'notes') search.set('view', 'notes');
    } else if (view === 'lab' && !target?.chapter_id) {
      basePath = '/lab';
      if (filters.tab && filters.tab !== 'studio') search.set('tab', filters.tab);
      else if (filters.subview === 'queue') search.set('tab', 'queue');
    } else if (view === 'lab' && target?.chapter_id) {
      basePath = '/study';
      search.set('view', 'lab');
    } else if (view === 'questions' && !target?.chapter_id) {
      basePath = '/bank';
    } else if (view !== 'overview') {
      search.set('view', view);
    }
    for (const key of ['subject_id', 'chapter_id', 'subtopic_id']) if (target[key]) search.set(key, target[key]);
    for (const key of ['prompt', 'mode', 'q', 'subview', 'question_id', 'collection_id', 'lab_id', 'has_lab', 'source', 'difficulty', 'diffMin', 'diffMax']) {
      if (filters[key] && !(basePath === '/lab' && key === 'subview' && filters[key] === 'queue')) search.set(key, filters[key]);
    }
    return search.size ? basePath + '?' + search : basePath;
  };

  function navigate(view, target = {}, filters = {}) {
    const href = url(view, target, filters);
    if (href !== location.pathname + location.search) history.pushState({}, '', href);
    showLocation();
  }

  async function showLocation() {
    if (!state.taxonomy) return;
    const params = new URLSearchParams(location.search);
    const cleanPath = String(location.pathname || '/').replace(/\/+$/, '') || '/';
    const requestedWorkspace = params.get('workspace') || '';
    let defaultView = 'overview';
    if (window.StemStore.WORKSPACE_TO_TAB[requestedWorkspace]) defaultView = window.StemStore.WORKSPACE_TO_TAB[requestedWorkspace];
    else if (cleanPath === '/chat') defaultView = 'chat';
    else if (cleanPath === '/dashboard') defaultView = 'dashboard';
    else if (cleanPath === '/practice') defaultView = 'practice';
    else if (cleanPath === '/study') defaultView = 'chapters';
    else if (cleanPath === '/lab') defaultView = 'lab';
    else if (cleanPath === '/bank') defaultView = 'questions';

    let view = sections.includes(params.get('view')) ? params.get('view') : defaultView;
    const target = {};
    const subject = state.taxonomy.subjects.find(item => item.id === params.get('subject_id'));
    const chapter = subject?.chapters.find(item => item.id === params.get('chapter_id'));
    const topic = chapter?.subtopics.find(item => item.id === params.get('subtopic_id'));
    if (subject) target.subject_id = subject.id;
    if (chapter) target.chapter_id = chapter.id;
    if (topic) target.subtopic_id = topic.id;
    const filters = Object.fromEntries(['tab', 'prompt', 'mode', 'q', 'subview', 'question_id', 'collection_id', 'lab_id', 'has_lab', 'source', 'difficulty', 'diffMin', 'diffMax']
      .map(key => [key, params.get(key) || '']));
    const openAdminTab = params.get('open_admin');
    if (view === 'lab-manager' || openAdminTab || (view === 'lab' && ['queue', 'manage'].includes(filters.tab))) {
      filters.tab = openAdminTab || (view === 'lab-manager' || filters.tab === 'manage' ? 'lab-manager' : 'lab-queue');
      view = 'manage';
    }
    if (view === 'chapter' || (chapter && (view === 'chapters' || (!params.has('view') && !params.has('workspace') && !['/lab', '/chat', '/dashboard', '/practice'].includes(cleanPath))))) {
      const href=location.href;
      if (topic?.question_count ?? chapter?.question_count) view='questions';
      else if (window.StemStarterLabs?.forChapter(chapter?.id).length) view='lab';
      else if (chapter) {
        const hub=await api('/chapters/'+encodeURIComponent(chapter.id)+'/hub').catch(()=>null);
        if (location.href!==href) return;
        view=hub?.diagrams?.length ? 'lab' : 'notes';
      } else view='chapters';
    }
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

  const BIO_RESUME_FIX_RX = /(?:photosynth|สังเคราะห์ด้วยแสง|chloroplast|คลอโรพลาสต์|chlorophyll|คลอโรฟิลล์|thylakoid|calvin\s+cycle)/i;
  function normalizeResumeItem(item) {
    if (!item || typeof item !== 'object') return item;
    if (BIO_RESUME_FIX_RX.test(String(item.label || '')) && (item.chapter_id === 'physics.waves' || item.subject_id === 'physics')) {
      return { ...item, subject_id: 'biology', chapter_id: 'biology.cell' };
    }
    return item;
  }

  function reconcile(item, { fromServer = false } = {}) {
    const clean = normalizeResumeItem(item);
    const sameIdOverride = fromServer && clean && last && String(clean.id) === String(last.id) &&
      (clean.subject_id !== last.subject_id || clean.chapter_id !== last.chapter_id);
    if (clean && (!last || sameIdOverride || Number(clean.updated_at) >= Number(last.updated_at))) {
      last = clean;
    }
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
      api('/resume').then(result => reconcile(result.resume, { fromServer: true })).catch(() => {});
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
    const subjectId=last?.subject_id || String(last?.chapter_id||'').split('.')[0];
    const subject=state.taxonomy?.subjects.find(item=>item.id===subjectId);
    const chapter=subject?.chapters.find(item=>item.id===last?.chapter_id||item.id===last?.id);
    const headline=last?.label || 'เลือกบทเรียนที่อยากเริ่มวันนี้';
    const eyebrow = node('div', '', 'bento-hero-eyebrow');
    eyebrow.append(node('span', 'ทำต่อจากล่าสุด', 'bento-hero-kicker'));
    const bktBadge = chapter?.id ? state.masteryByChapter?.get?.(String(chapter.id)) : null;
    if (bktBadge && window.StemMasteryUI?.renderMasteryMeter) {
      eyebrow.append(window.StemMasteryUI.renderMasteryMeter(bktBadge));
    } else if (subject?.name_th) {
      eyebrow.append(node('span', subject.name_th, 'pill-tag is-subtle'));
    }
    const copy = node('div', '', 'bento-hero-copy');
    copy.append(node('p', headline, 'bento-hero-title study-resume-title'));
    const label=[subject?.name_th,chapter?.name_th && chapter.name_th!==headline?chapter.name_th:null,
      last ? ({question:'โจทย์',lab:'ห้องทดลอง',chapter:'บทเรียน'})[last.kind] : 'เลือกอ่านชีท ทดลอง Lab 3D หรือฝึกโจทย์ได้จากบทเดียวกัน'];
    copy.append(node('p',label.filter(Boolean).join(' · '),'bento-hero-detail study-resume-detail'));
    const actions = node('div', '', 'bento-hero-actions');
    if(last){
      const cta = button('',async self=>{
        self.disabled=true;
        try{await resume();}catch(error){toast(message(error));}finally{self.disabled=false;}
      },'primary bento-hero-cta');
      cta.append(node('span','ทำต่อ'), node('span','→','bento-arrow'));
      actions.append(cta, bindLink('เลือกบทเรียนอื่น','chapters',{},{},'button'));
    }else {
      const cta = bindLink('','chapters',{},{},'button primary bento-hero-cta');
      cta.append(node('span','เลือกบทเรียน'), node('span','→','bento-arrow'));
      actions.append(cta, bindLink('ดูคลังข้อสอบ','questions',{},{subview:'sets'},'button'));
    }
    tile.replaceChildren(eyebrow, copy, actions);
  }

  function loadGraph() {
    if (!graphRequest) {
      graphRequest = api('/hub/graph?local=1&scope=stem&source_pool=curated').then(value => {
        graph = value;
        graphFailed = false;
        return value;
      }).catch(() => { graphFailed = true; });
    }
    return graphRequest;
  }

  function subjectCounts(id, taxonomy, hub) {
    const key = item => item.canonical_subject || item.id || item.subject_id;
    const graphData = hub?.graph || hub;
    const measured = (graphData?.subjects || []).find(item => key(item) === id);
    const tax = (taxonomy?.subjects || []).find(item => key(item) === id);
    const count = item => item?.question_count ?? item?.total_questions ?? item?.questions ?? item?.total ?? item?.count;
    const number = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined;
    const chapterCount = item => item?.chapters?.length && item.chapters.some(c => number(count(c)) !== undefined)
      ? item.chapters.reduce((sum, c) => sum + (number(count(c)) || 0), 0) : undefined;
    const total = number(count(measured)) ?? number(count(tax)) ?? chapterCount(measured) ?? chapterCount(tax);
    const solved = number(graphData?.solvedBySub?.[id] ?? hub?.solvedBySub?.[id]) ?? number(taxonomy?.solvedBySub?.[id]) ??
      number(measured?.solved) ?? number(tax?.solved) ?? 0;
    return { total: total ?? 0, solved, known: total !== undefined };
  }

  function renderSubjects(row) {
    const available = state.taxonomy?.subjects || [];
    const metrics = graph?.subjects || graph?.graph?.subjects || [];
    row.replaceChildren();
    subjects.forEach((id, i) => {
      const subject = available.find(item => item.id === id);
      const measure = metrics.find(item => (item.canonical_subject || item.id || item.subject_id) === id);
      const starterCount = window.StemStarterLabs?.forSubject(id).length || 0;
      const labs = starterCount + Number(measure?.diagrams ?? subject?.diagram_count ?? 0);
      const { total, solved, known } = subjectCounts(id, state.taxonomy, graph);
      const card = bindLink('', 'chapters', { subject_id: id }, {}, 'study-subject');
      card.classList.add('tone-'+id);
      const progress=node('div','','study-progress');
      const percent=total ? Math.max(0,Math.min(100,solved/total*100)) : 0;
      progress.setAttribute('role','progressbar');
      progress.setAttribute('aria-label','สัดส่วนโจทย์ที่ตอบถูก');
      progress.setAttribute('aria-valuenow',String(Math.round(percent)));
      const fill=node('div');fill.style.width=percent+'%';progress.append(fill);
      const mark=node('span','','study-icon');mark.append(icon(i));
      const watermark=icon(i, 'bento-watermark');
      card.append(watermark, mark, node('h3',names[i]), node('p',(subject?.chapters?.length||0)+' บท · '+labs+' Lab','study-metrics'));
      if (known) {
        if (total) {
          const statEl = node('div', '', 'study-subject-stat');
          if (window.StemMotionUX?.animateDigitReel) {
            window.StemMotionUX.animateDigitReel(statEl, Math.round(percent), { suffix: '%' });
          } else {
            statEl.textContent = Math.round(percent) + '%';
          }
          card.append(statEl);
        }
        card.append(progress, node('small', total ? 'ตอบถูก ' + solved.toLocaleString('th-TH') + ' จาก ' + total.toLocaleString('th-TH') + ' ข้อ' : 'ยังไม่มีโจทย์ในคลัง 3PMock'));
      } else if (graph) {
        card.append(node('small', 'ยังไม่ได้รับจำนวนโจทย์จากคลัง'));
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
    window.StemDiagrams.openFullscreenLab(lab.renderer, { ...lab.spec, title: labNames[id] || lab.spec.title }, labContext(lab,lab));
  }

  function renderHome(container) {
    // Phase 6: ScreensDesign Flagship Study Portal Hero + Live Overview Stats + 3 Quick Cards
    const hero = node('section', '', 'hero-portal study-enter');

    // Floating Inline SVG Squircles (GPU translate3d float, Zero-Emoji)
    const squircleLayer = node('div', '', 'hero-squircles');
    squircleLayer.setAttribute('aria-hidden', 'true');
    for (const sq of HERO_SQUIRCLES) {
      const tile = node('div', '', `hero-squircle ${sq.pos} tone-${sq.tone}`);
      tile.append(quickIcon(sq.path));
      squircleLayer.append(tile);
    }

    // Top Mission Strip (Live Crystallization + Live Lab Readiness)
    const missionStrip = node('div', '', 'hero-mission-strip');
    const liveVaultPill = node('span', 'กำลังซิงก์ยอดคลังสด…', 'pill-tag is-subtle tabular-num');
    const crystPill = node('span', 'ศูนย์ตกผลึก: กำลังตรวจ…', 'pill-tag is-subtle tabular-num');
    missionStrip.append(liveVaultPill, crystPill);

    // Centerpiece Headline (Digit Reel waiting on /overview-stats — ZERO hardcoded numbers)
    const headlineWrap = node('div', '', 'hero-headline-wrap');
    const headline = node('h2', '', 'hero-headline');
    const reelHost = node('span', '—', 'hero-headline-num tabular-num');
    headline.append(
      node('span', 'คลังฝึกและห้องทดลอง STEM · '),
      reelHost,
      node('span', ' ข้อพร้อมเรียนรู้')
    );
    const subtitle = node('p', 'ถามผู้ช่วย AI แบบ 4-Key, สำรวจแผนผัง Neural & Obsidian Graph หรือเปิด Lab 3D คู่กับโจทย์จริงได้ทันที', 'hero-subtitle');
    headlineWrap.append(headline, subtitle);

    // Central AI Prompt Box -> submits straight into Full-Page /chat
    const promptForm = document.createElement('form');
    promptForm.className = 'hero-prompt-box';
    const promptInput = document.createElement('input');
    promptInput.id = 'hero-ai-prompt';
    promptInput.type = 'search';
    promptInput.setAttribute('aria-label', 'พิมพ์คำถามหรือสั่งงาน AI Study Copilot');
    promptInput.placeholder = 'ถามโจทย์, ขอชุดฝึก 10 ข้อ, สรุปบทเรียน หรือหา Lab 3D… (กด / เพื่อเริ่มพิมพ์)';
    const promptBtn = node('button', '', 'primary hero-prompt-submit');
    promptBtn.type = 'submit';
    promptBtn.append(node('span', 'เริ่มแชท AI'), node('span', '→', 'bento-arrow'));
    promptForm.append(promptInput, promptBtn);
    promptForm.addEventListener('submit', event => {
      event.preventDefault();
      const text = promptInput.value.trim();
      navigate('chat', {}, text ? { prompt: text } : {});
    });

    // 5 Mission Pills
    const missionRow = node('div', '', 'hero-mission-pills');
    for (const m of HERO_MISSIONS) {
      const pill = button(m.label, () => {
        if (m.action === 'chat') navigate('chat', {}, { prompt: m.prompt });
        else if (m.action === 'practice') window.__startStemPractice?.(m.opts || { count: 10 });
        else if (m.action === 'lab') navigate('lab', {}, { tab: m.tab || 'studio' });
        else if (m.action === 'dashboard') navigate('dashboard');
      }, 'chip-btn hero-mission-pill');
      missionRow.append(pill);
    }

    // 3 Quick Launch Cards (Dashboard & Neural Graph, Full-Page Chat Studio, Lab Studio)
    const quickCards = node('div', '', 'hero-quick-cards');
    const quickSpecs = [
      {
        title: 'เปิดแดชบอร์ด & Neural Graph',
        desc: 'ดูแผนผังความรู้ 4 วิชา, วงแหวน BKT Mastery, โน้ต Obsidian และลิงก์อ้างอิง',
        view: 'dashboard',
        filters: {},
        tag: '/dashboard'
      },
      {
        title: 'เข้าแชท AI Study Copilot',
        desc: 'ผู้ช่วย 4-Key เต็มจอ ค้นโจทย์ ติว Socratic 2.0 และสร้างการ์ดฝึกทันที',
        view: 'chat',
        filters: {},
        tag: '/chat'
      },
      {
        title: 'เปิด Lab Studio',
        desc: 'ตารางธาตุ 3D, Geo Earth 3D, Dual-Mode Lab และคิวสร้าง Lab สด',
        view: 'lab',
        filters: { tab: 'studio' },
        tag: '/lab'
      }
    ];
    for (const spec of quickSpecs) {
      const card = bindLink('', spec.view, {}, spec.filters, 'hero-quick-card');
      card.append(
        node('span', spec.tag, 'pill-tag is-subtle'),
        node('h3', spec.title),
        node('p', spec.desc, 'hint')
      );
      quickCards.append(card);
    }

    hero.append(squircleLayer, missionStrip, headlineWrap, promptForm, missionRow, quickCards);

    // Compact Resume Strip (keeps #study-resume contract + Border Beam)
    const resumeTile = node('section', '', 'bento-hero hero-resume-strip study-feature study-enter');
    resumeTile.id = 'study-resume';
    renderResume(resumeTile);

    // Live Subject Progress Row (4 Subject Domain Bento Cards)
    const course = node('section', '', 'study-courses');
    const row = node('div', '', 'study-course-grid');
    course.append(node('h2', 'เลือกวิชาและบทเรียน'), row);
    renderSubjects(row);

    container.append(hero, resumeTile, course);

    // Fetch live stats from /overview-stats (Digit Reel only after real backend data arrives)
    const paintOverviewStats = async () => {
      try {
        const stats = await api('/overview-stats');
        if (!hero.isConnected || !stats) return;
        const total = Number(stats.combined_total || stats.archive_total || stats.bank_total || 0);
        if (window.StemMotionUX?.animateDigitReel) {
          window.StemMotionUX.animateDigitReel(reelHost, total);
        } else {
          reelHost.textContent = total.toLocaleString('th-TH');
        }
        const readyLabs = Number(stats.lab_queue_ready || 0);
        const bankCurated = Number(stats.bank_total || 0);
        liveVaultPill.textContent = `คลังพร้อมฝึก ${bankCurated.toLocaleString('th-TH')} ข้อ · Lab พร้อมใช้ ${readyLabs.toLocaleString('th-TH')}`;
      } catch {
        if (hero.isConnected) {
          reelHost.textContent = 'คลังสด';
          liveVaultPill.textContent = 'คลัง 3PSTEM พร้อมใช้งาน';
        }
      }
      try {
        const cryst = await api('/crystallization/hub?limit=1');
        if (!hero.isConnected || !cryst) return;
        const pending = Number(cryst.summary?.inbox || 0) + Number(cryst.summary?.reviewing || 0);
        crystPill.textContent = pending > 0
          ? `ศูนย์ตกผลึก: รอทบทวน ${pending.toLocaleString('th-TH')} รายการ`
          : 'ศูนย์ตกผลึก: เคลียร์ครบแล้ว';
      } catch {
        if (crystPill.isConnected) crystPill.textContent = 'ศูนย์ตกผลึกพร้อมเชื่อม';
      }
    };
    paintOverviewStats();

    window.StemMotionUX?.applyStaggerReveal?.(container, '.hero-quick-card, .bento-hero, .study-subject');
    window.StemMotionUX?.bindTiltCards?.(container, '.hero-quick-card, .bento-hero, .study-subject');
    loadGraph().then(() => {
      if (row.isConnected) {
        renderSubjects(row);
        window.StemMotionUX?.bindTiltCards?.(row, '.study-subject');
      }
    });
    initProfile();
  }

  function renderChapters(container) {
    const selected = state.taxonomy.subjects.find(item => item.id === state.target.subject_id);
    if (!selected) {
      const grid = node('div', '', 'study-course-grid');
      renderSubjects(grid);
      const labBanner = node('section', '', 'study-lab-banner');
      const copy = node('div', '');
      copy.append(
        node('strong', 'ต้องการใช้งานเครื่องมือ 3D, ตารางธาตุ หรือคิวสร้าง Lab?'),
        node('p', 'สื่อจำลองทั้งหมดและคลัง Resource 3D รวมไว้ที่ Lab Studio (/lab) แล้ว', 'hint')
      );
      labBanner.append(copy, bindLink('เปิด Lab Studio →', 'lab', {}, { tab: 'studio' }, 'button primary'));
      container.append(grid, labBanner);
      loadGraph().then(() => { if (grid.isConnected) renderSubjects(grid); });
      return;
    }
    const subTools = node('div', '', 'tools study-chapters-toolbar');
    subTools.append(bindLink('ทุกวิชา','chapters',{}, {},'button'));
    subTools.append(bindLink('Lab Studio วิชานี้', 'lab', { subject_id: selected.id }, { tab: 'studio' }, 'button'));
    const toggle = button(mapMode ? 'ดูเป็นรายการ' : 'แผนผังบทเรียน', () => {
      mapMode = !mapMode;
      reload();
    });
    toggle.setAttribute('aria-pressed', String(mapMode));
    subTools.append(toggle);
    container.append(subTools);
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
        const labs = (window.StemStarterLabs?.forChapter(chapter.id).length || 0) + (measured?.diagrams ?? chapter.diagram_count ?? 0);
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
    const list=node('div','','study-chapter-list');
    container.append(list);
    function paint(meta=[]){
      const metrics=graph?.subjects?.find(item=>item.id===selected.id);
      list.replaceChildren(...selected.chapters.map(chapter=>{
        const detail=metrics?.chapters?.find(item=>item.id===chapter.id);
        const counts=meta.find(item=>item.id===chapter.id);
        const target={subject_id:selected.id,chapter_id:chapter.id};
        const local=window.StemStarterLabs?.forChapter(chapter.id).length||0;
        const labels=[
          ['questions','ฝึกโจทย์',(detail?.lab_questions||0)+' ข้อมี Lab · '+(detail?.questions??chapter.question_count??0)+' ข้อ'],
          ['lab','เปิด Lab ('+(local+Number(detail?.diagrams ?? chapter.diagram_count ?? 0))+')','ทดลองในบทนี้'],
          ['notes','ชีทสรุป',counts?.notes==null?'เปิดรายการชีท':counts.notes+' โน้ต · '+counts.pdfs+' PDF']
        ];
        const card=node('article','','study-chapter-card tone-'+selected.id);
        const heading=node('h2');
        heading.append(bindLink(chapter.name_th,'chapter',target));
        card.append(heading);
        const bktBadge = state.masteryByChapter?.get?.(String(chapter.id));
        if (bktBadge && window.StemMasteryUI?.renderMasteryMeter) {
          card.append(window.StemMasteryUI.renderMasteryMeter(bktBadge));
        }
        const actions=node('div','','study-chapter-actions');
        for (const [view,label,metric] of labels) {
          const link=bindLink('',view,target,{},'study-chapter-action');
          link.append(node('strong',label),node('small',metric));
          actions.append(link);
        }
        card.append(actions);return card;
      }));
    }
    paint();
    Promise.all([loadGraph(),api('/overview').catch(()=>null)]).then(([,result])=>{if(list.isConnected)paint(result?.items||[]);});
  }

  function paintChapterNavigation() {
    const nav = $('study-chapter-nav');
    nav.replaceChildren();
    const onChapter = Boolean(state.target.chapter_id) && modes.some(([view]) => state.tab === view);
    nav.hidden = !onChapter;
    if (!onChapter) return;
    const {subject,chapter,topic}=selectedPath();
    const crumbs=$('breadcrumb');
    crumbs.replaceChildren(bindLink('← บทเรียน & Lab','chapters'),node('span','/'),
      bindLink(subject.name_th,'chapters',{subject_id:subject.id}),node('span','/'));
    const current=node('strong',topic?.name_th||chapter.name_th);
    current.setAttribute('aria-current','page');
    crumbs.append(current);
    const measured = (graph?.subjects || graph?.graph?.subjects)?.find(entry => (entry.canonical_subject || entry.id) === subject.id)?.chapters?.find(entry => entry.id === chapter.id);
    const labCount = (window.StemStarterLabs?.forChapter(chapter.id).length || 0) +
      Number(measured?.diagrams ?? chapter.diagram_count ?? 0);
    const number = value => Number(value||0).toLocaleString('th-TH');

    for (const [view, label] of modes) {
      const count=view==='questions' ? number(topic?.question_count ?? chapter.question_count) : number(labCount);
      const link = bindLink(label, view, state.target, {}, 'button');
      if(view!=='notes') link.append(node('span',' ('+count+')','study-tab-count'));
      if (view === state.tab) link.setAttribute('aria-current', 'page');
      nav.append(link);
    }
    window.StemMotionUX?.bindSlidingIndicator?.(nav, 'a');
  }

  function refreshBadge() {
    if (badgeRequest) return badgeRequest;
    badgeRequest = api('/crystallization/hub?limit=1').then(result => {
      const count = Number(result.summary?.inbox || 0) + Number(result.summary?.reviewing || 0);
      const badge = $('crystallization-count');
      if (badge) {
        badge.textContent = count.toLocaleString('th-TH');
        badge.hidden = count === 0;
      }
      const link = $('crystallization-link');
      if (link) link.setAttribute('aria-label', 'ศูนย์ตกผลึก · รอจัดการ ' + count + ' รายการ');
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
  document.addEventListener('keydown', event => {
    if (!event || event.defaultPrevented || event.isComposing) return;
    const tag = String(event.target?.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
    if (document.querySelector?.('dialog[open]')) return;
    const isCmdK = (event.metaKey || event.ctrlKey) && String(event.key || '').toLowerCase() === 'k';
    const isOverviewSlash = event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey &&
      Boolean(document.body?.classList?.contains('is-overview'));
    if (!isCmdK && !isOverviewSlash) return;
    const targetInput = document.getElementById?.('hero-ai-prompt') || document.getElementById?.('bento-quick-search') || document.getElementById?.('tax-search');
    if (targetInput && typeof targetInput.focus === 'function') {
      event.preventDefault();
      targetInput.focus();
      targetInput.select?.();
    }
  });
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelectorAll('#study-manage-panel button').forEach((item,i)=>item.prepend(icon(i%4)));
    const mainNav = $('sections');
    if (mainNav) window.StemMotionUX?.bindSlidingIndicator?.(mainNav, 'a');
  },{once:true});
  window.StemStudyHome = { subjectCounts, formatExamPackTitle, focusedLabContext: (item,question,runner) => {
    if(!question?.stem_chapter_id || item.visibility==='solution_only') return null;
    const context=labContext(item,{chapter_id:question.stem_chapter_id},question);
    if(!context)return null;
    return {...context, practice:async()=>()=>{}, back:()=>{runner.close();context.back();}};
  }, url, navigate, showLocation, renderHome, renderChapters, paintChapterNavigation, refreshBadge, remember, toast };
})();
