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
    onStartPractice,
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

    const hasPopulated = subjects.some(s => (s.chapters || []).some(c => {
      const dc = dashChapters.get(c.id) || {};
      return (dc.questions ?? c.question_count ?? 0) > 0 || (dc.notes ?? 0) > 0 || (c.diagram_count ?? 0) > 0;
    }));

    const populatedSubjects = subjects.filter(s => (s.chapters || []).some(c => {
      const dc = dashChapters.get(c.id) || {};
      return (dc.questions ?? c.question_count ?? 0) > 0 || (dc.notes ?? 0) > 0 || (c.diagram_count ?? 0) > 0;
    }));

    const defaultSubj = activeTarget.subject_id || (populatedSubjects[0]?.id || (subjects.some(s => s.id === 'math') ? 'math' : subjects[0].id));
    let currentSubjectId = defaultSubj;
    let showEmpty = !hasPopulated;

    const shell = el('div', 'learning-path-shell');

    function renderView() {
      shell.replaceChildren();
      const subjList = showEmpty ? subjects : (populatedSubjects.length ? populatedSubjects : subjects);
      const visibleSubjects = currentSubjectId === 'all'
        ? subjList
        : subjList.filter(s => s.id === currentSubjectId);

      const allChapters = [];
      let hiddenCount = 0;
      for (const s of (visibleSubjects.length ? visibleSubjects : subjList)) {
        for (const c of (s.chapters || [])) {
          const dc = dashChapters.get(c.id) || {};
          const qCnt = dc.questions ?? c.question_count ?? 0;
          const nCnt = dc.notes ?? 0;
          const dCnt = c.diagram_count ?? 0;
          if (!showEmpty && qCnt === 0 && nCnt === 0 && dCnt === 0 && activeTarget.chapter_id !== c.id) {
            hiddenCount++;
            continue;
          }
          allChapters.push({
            ...c,
            subject_id: s.id,
            subject_th: s.name_th,
            accent: SUBJECT_ACCENTS[s.id] || '#2563eb',
            notes: nCnt,
            questions: qCnt,
            diagrams: dCnt,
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
      for (const s of subjList) {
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

      if (hasPopulated) {
        const empBtn = el('button', 'btn-quiet', showEmpty ? 'ซ่อนบทว่าง' : `แสดงบทว่างเพิ่ม${hiddenCount ? ` (+${hiddenCount})` : ''}`);
        empBtn.type = 'button';
        empBtn.setAttribute('aria-pressed', String(showEmpty));
        empBtn.addEventListener('click', () => {
          showEmpty = !showEmpty;
          renderView();
        });
        subjBar.append(empBtn);
      }

      // 2. Hero Card + Primary CTA
      const hero = el('section', 'lp-hero');
      const heroCopy = el('div', 'lp-hero-copy');
      const eyebrow = el('span', 'pill-tag', 'เส้นทางการเรียนรู้ STEM ตามคลังข้อมูลจริง');
      const title = el('h2', '', nextChapter ? `บทพร้อมเรียนถัดไป: ${nextChapter.name_th}` : 'เส้นทางบทเรียน STEM');
      const totalQ = allChapters.reduce((acc, c) => acc + c.questions, 0);
      const totalErr = allChapters.reduce((acc, c) => acc + c.errors, 0);
      const desc = el('p', 'hint',
        `แสดง ${allChapters.length} บทที่มีข้อมูล · คลังโจทย์ ${totalQ.toLocaleString('th-TH')} ข้อ · ข้อผิดพลาดค้างทบทวน ${totalErr.toLocaleString('th-TH')} จุด`);

      const progWrap = el('div', 'lp-progress-wrap');
      const progTrack = el('div', 'lp-progress');
      const progFill = el('div', 'lp-progress-fill');
      progFill.style.width = `${Math.max(6, pct)}%`;
      progTrack.append(progFill);
      const progText = el('span', 'tabular-num hint', `${covered}/${allChapters.length || 1} บทที่มีสื่อและโจทย์ (${pct}%)`);
      progWrap.append(progTrack, progText);

      heroCopy.append(eyebrow, title, desc, progWrap);

      const heroActions = el('div', 'lp-hero-actions');
      if (nextChapter && onStartPractice && nextChapter.questions > 0) {
        const goBtn = el('button', 'primary');
        goBtn.type = 'button';
        goBtn.innerHTML = `${icon('play', 15)}<span>เลือกชุดฝึกทำ: ${host.StemMath ? host.StemMath.escape(nextChapter.name_th) : nextChapter.name_th}</span>`;
        goBtn.addEventListener('click', () => {
          onStartPractice({ subject_id: nextChapter.subject_id, chapter_id: nextChapter.id, title: `ฝึกทำ · ${nextChapter.name_th}` });
        });
        heroActions.append(goBtn);
      } else if (nextChapter) {
        const goBtn = el('button', 'primary');
        goBtn.type = 'button';
        goBtn.innerHTML = `${icon('arrowRight', 15)}<span>เปิดบท: ${host.StemMath ? host.StemMath.escape(nextChapter.name_th) : nextChapter.name_th}</span>`;
        goBtn.addEventListener('click', () => {
          onSelectChapter?.({ subject_id: nextChapter.subject_id, chapter_id: nextChapter.id }, 'questions');
        });
        heroActions.append(goBtn);
      }
      if (onOpenArena) {
        const arenaBtn = el('button', '');
        arenaBtn.type = 'button';
        arenaBtn.textContent = 'นำเข้าโจทย์จาก PDF (สอวน./TMO)';
        arenaBtn.addEventListener('click', () => onOpenArena());
        heroActions.append(arenaBtn);
      }
      if (onOpenArchive) {
        const archBtn = el('button', '');
        archBtn.type = 'button';
        archBtn.textContent = 'คลังข้อสอบกลาง (800K+)';
        archBtn.addEventListener('click', () => onOpenArchive());
        heroActions.append(archBtn);
      }

      hero.append(heroCopy, heroActions);

      // 3. Vertical Quest Nodes Track (Progressive Chunk Rendering)
      const track = el('div', 'lp-track');
      const renderChapterNode = (ch, idx) => {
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
          if (!showEmpty && (sub.question_count ?? 0) === 0) continue;
          const cntLbl = (sub.question_count ?? 0) > 0 ? ` (${Number(sub.question_count).toLocaleString('th-TH')})` : '';
          const tBtn = el('button', 'chip-btn', `${sub.name_th}${cntLbl}`);
          tBtn.type = 'button';
          tBtn.addEventListener('click', () => {
            if (onStartPractice && (sub.question_count ?? 0) > 0) {
              onStartPractice({ subject_id: ch.subject_id, chapter_id: ch.id, subtopic_id: sub.id, title: `ฝึก · ${sub.name_th}` });
            } else {
              onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id, subtopic_id: sub.id }, 'questions');
            }
          });
          topicRow.append(tBtn);
        }

        const actions = el('div', 'lp-actions');
        if (onStartPractice && ch.questions > 0) {
          const fastBtn = el('button', 'primary', 'เลือกชุดฝึกทำ');
          fastBtn.type = 'button';
          fastBtn.addEventListener('click', () => onStartPractice({ subject_id: ch.subject_id, chapter_id: ch.id, title: `ฝึกทำ · ${ch.name_th}` }));
          actions.append(fastBtn);
        }

        const bQ = el('button', onStartPractice && ch.questions > 0 ? '' : 'primary', ch.questions > 0 ? `หน้าชุดข้อสอบ (${ch.questions.toLocaleString('th-TH')})` : 'เปิดบทและสร้างโจทย์');
        bQ.type = 'button';
        bQ.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'questions'));

        const bNotes = el('button', '', 'อ่านตำรา');
        bNotes.type = 'button';
        bNotes.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'notes'));

        const bLab = el('button', '', 'ห้องทดลอง Lab');
        bLab.type = 'button';
        bLab.addEventListener('click', () => onSelectChapter?.({ subject_id: ch.subject_id, chapter_id: ch.id }, 'lab'));

        actions.append(bQ, bNotes, bLab);
        card.append(head);
        if (topicRow.children.length) card.append(topicRow);
        card.append(actions);

        row.append(rail, card);
        return row;
      };

      if (host.StemLoader?.mountChunkedList) {
        host.StemLoader.mountChunkedList(track, allChapters, renderChapterNode, {
          initial: 12,
          step: 12,
          autoLoad: true,
          emptyText: 'ไม่พบบทเรียนที่แสดงในกลุ่มนี้ ลองกดปุ่ม "บทว่าง" ด้านบน'
        });
      } else {
        allChapters.forEach((ch, idx) => track.append(renderChapterNode(ch, idx)));
      }

      shell.append(subjBar, hero, track);
    }

    renderView();
    container.replaceChildren(shell);
  }

  host.StemLearningPath = { mount };
})(window);
