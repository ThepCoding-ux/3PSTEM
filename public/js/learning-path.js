(function (host) {
  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const SUBJECT_ACCENTS = {
    math: '#2563eb',
    physics: '#0d9488',
    chemistry: '#d97706',
    biology: '#059669'
  };

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '') node.textContent = text;
    return node;
  }

  function mount(container, {
    taxonomy,
    dashboard,
    activeTarget = {},
    onSelectChapter,
    onOpenArena,
    onOpenArchive
  }) {
    const subjects = taxonomy?.subjects || [];
    if (!subjects.length) {
      container.replaceChildren(el('p', 'hint', 'ยังไม่มีข้อมูลบทเรียนในระบบ'));
      return;
    }

    const dashChapters = new Map();
    for (const s of (dashboard?.subjects || [])) {
      for (const c of (s.chapters || [])) dashChapters.set(c.id, c);
    }

    const defaultSubj = activeTarget.subject_id || (subjects.some(s => s.id === 'math') ? 'math' : subjects[0].id);
    let currentSubjectId = defaultSubj;

    const shell = el('div', 'learning-path-shell');

    function renderView() {
      shell.replaceChildren();
      const visibleSubjects = currentSubjectId === 'all'
        ? subjects
        : subjects.filter(s => s.id === currentSubjectId);

      const allChapters = [];
      for (const s of visibleSubjects) {
        for (const c of (s.chapters || [])) {
          const dc = dashChapters.get(c.id) || {};
          allChapters.push({
            ...c,
            subject_id: s.id,
            subject_th: s.name_th,
            accent: SUBJECT_ACCENTS[s.id] || '#2563eb',
            notes: dc.notes ?? 0,
            questions: dc.questions ?? 0,
            errors: dc.errors ?? 0
          });
        }
      }

      const activeIdx = Math.max(0, allChapters.findIndex(c => c.id === activeTarget.chapter_id));
      const nextChapter = allChapters.find(c => c.id === activeTarget.chapter_id)
        || allChapters.find(c => c.questions > 0 || c.notes > 0)
        || allChapters[0];
      const covered = allChapters.filter(c => c.questions > 0 || c.notes > 0).length;
      const pct = allChapters.length ? Math.round((covered / allChapters.length) * 100) : 0;

      // 1. Subject Switcher Bar
      const subjBar = el('div', 'lp-subject-bar');
      for (const s of subjects) {
        const b = el('button', 'chip-btn', s.name_th);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(currentSubjectId === s.id));
        b.addEventListener('click', () => {
          currentSubjectId = s.id;
          renderView();
        });
        subjBar.append(b);
      }
      const allBtn = el('button', 'chip-btn', 'ทุกวิชา');
      allBtn.type = 'button';
      allBtn.setAttribute('aria-pressed', String(currentSubjectId === 'all'));
      allBtn.addEventListener('click', () => {
        currentSubjectId = 'all';
        renderView();
      });
      subjBar.append(allBtn);

      // 2. Hero Card + Primary CTA
      const hero = el('section', 'lp-hero');
      const heroCopy = el('div', 'lp-hero-copy');
      const eyebrow = el('span', 'pill-tag', 'เส้นทางการเรียนรู้ STEM แบบเป็นลำดับ');
      const title = el('h2', '', nextChapter ? `บทแนะนำถัดไป: ${nextChapter.name_th}` : 'เส้นทางบทเรียน STEM');
      const totalQ = allChapters.reduce((acc, c) => acc + c.questions, 0);
      const totalErr = allChapters.reduce((acc, c) => acc + c.errors, 0);
      const desc = el('p', 'hint',
        `ครอบคลุม ${allChapters.length} บท · คลังโจทย์ ${totalQ.toLocaleString('th-TH')} ข้อ · ข้อผิดพลาดค้างทบทวน ${totalErr.toLocaleString('th-TH')} จุด`);

      const progWrap = el('div', 'lp-progress-wrap');
      const progTrack = el('div', 'lp-progress');
      const progFill = el('div', 'lp-progress-fill');
      progFill.style.width = `${Math.max(6, pct)}%`;
      progTrack.append(progFill);
      const progText = el('span', 'tabular-num hint', `${covered}/${allChapters.length} บทที่มีสื่อการสอน (${pct}%)`);
      progWrap.append(progTrack, progText);

      heroCopy.append(eyebrow, title, desc, progWrap);

      const heroActions = el('div', 'lp-hero-actions');
      if (nextChapter) {
        const goBtn = el('button', 'primary');
        goBtn.type = 'button';
        goBtn.innerHTML = `${icon('arrowRight', 15)}<span>เรียนต่อ: ${host.StemMath ? host.StemMath.escape(nextChapter.name_th) : nextChapter.name_th}</span>`;
        goBtn.addEventListener('click', () => {
          onSelectChapter?.({ subject_id: nextChapter.subject_id, chapter_id: nextChapter.id }, 'questions');
        });
        heroActions.append(goBtn);
      }
      if (onOpenArena) {
        const arenaBtn = el('button', '');
        arenaBtn.type = 'button';
        arenaBtn.textContent = 'สนามสอบ PDF';
        arenaBtn.addEventListener('click', () => onOpenArena());
        heroActions.append(arenaBtn);
      }
      if (onOpenArchive) {
        const archBtn = el('button', '');
        archBtn.type = 'button';
        archBtn.textContent = 'คลัง 860K (NuminaMath)';
        archBtn.addEventListener('click', () => onOpenArchive());
        heroActions.append(archBtn);
      }

      hero.append(heroCopy, heroActions);

      // 3. Vertical Quest Nodes Track
      const track = el('div', 'lp-track');
      allChapters.forEach((ch, idx) => {
        const isCurrent = idx === activeIdx && activeTarget.chapter_id === ch.id;
        const row = el('article', `lp-node${isCurrent ? ' is-current' : ''}${ch.questions > 0 || ch.notes > 0 ? ' is-populated' : ''}`);
        const rail = el('div', 'lp-rail');
        const circle = el('div', 'lp-node-circle tabular-num', String(idx + 1).padStart(2, '0'));
        circle.style.setProperty('--node-accent', ch.accent);
        const stemLine = el('div', 'lp-connector');
        rail.append(circle);
        if (idx < allChapters.length - 1) rail.append(stemLine);

        const card = el('div', 'lp-node-card');
        const head = el('div', 'lp-node-head');
        const titleWrap = el('div', '');
        const subMeta = el('div', 'lp-node-meta');
        subMeta.append(el('span', 'pill-tag is-subtle', ch.subject_th));
        if (ch.errors > 0) subMeta.append(el('span', 'pill-tag is-warn tabular-num', `ค้างทบทวน ${ch.errors}`));
        const h3 = el('h3', '', ch.name_th);
        const en = ch.name_en ? el('small', 'hint', ch.name_en) : null;
        titleWrap.append(subMeta, h3);
        if (en) titleWrap.append(en);

        const stats = el('div', 'lp-node-stats tabular-num');
        stats.append(
          el('span', 'pill-tag is-subtle', `ตำรา ${ch.notes}`),
          el('span', 'pill-tag', `โจทย์ ${ch.questions.toLocaleString('th-TH')}`)
        );
        head.append(titleWrap, stats);

        const subtopics = ch.subtopics || [];
        const topicRow = el('div', 'chip-row');
        for (const sub of subtopics.slice(0, 6)) {
          const tBtn = el('button', 'chip-btn', sub.name_th);
          tBtn.type = 'button';
          tBtn.addEventListener('click', () => {
            onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id, subtopic_id: sub.id }, 'questions');
          });
          topicRow.append(tBtn);
        }

        const actions = el('div', 'lp-actions');
        const bNotes = el('button', '', 'อ่านตำรา');
        bNotes.type = 'button';
        bNotes.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'notes'));

        const bQ = el('button', 'primary', ch.questions > 0 ? `ฝึกโจทย์ (${ch.questions.toLocaleString('th-TH')})` : 'เปิดบทและสร้างโจทย์');
        bQ.type = 'button';
        bQ.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'questions'));

        const bLab = el('button', '', 'ห้องทดลอง Lab');
        bLab.type = 'button';
        bLab.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'lab'));

        actions.append(bNotes, bQ, bLab);
        card.append(head);
        if (topicRow.children.length) card.append(topicRow);
        card.append(actions);

        row.append(rail, card);
        track.append(row);
      });

      shell.append(subjBar, hero, track);
    }

    renderView();
    container.replaceChildren(shell);
  }

  host.StemLearningPath = { mount };
})(window);
