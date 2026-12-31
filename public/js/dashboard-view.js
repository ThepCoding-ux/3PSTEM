/* Full-Page Dashboard & Restored Neural Network / Obsidian Graph View (/dashboard) — Zero innerHTML */
(function (host) {
  'use strict';

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function isSafeExternalUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return false;
    try {
      const parsed = new URL(s);
      return ['https:', 'http:', 'obsidian:'].includes(parsed.protocol);
    } catch {
      return false;
    }
  }

  async function render(container, {
    api, requestOptions, message, taxonomy, activeTarget,
    onSelectChapter, onSelectCollection, onOpenTab, onOpenCopilot, onOpenCandidates,
    onTaxonomyUpdate, onStartPractice, onNavigate
  } = {}) {
    const shell = el('div', 'dash-shell');
    container.replaceChildren(shell);

    const head = el('header', 'dash-head');
    const headCopy = el('div', '');
    headCopy.append(
      el('span', 'bento-hero-kicker', 'Neural Knowledge Graph & Mastery'),
      el('h2', 'dash-title', 'แดชบอร์ดการเรียนรู้ & แผนที่ความรู้ Obsidian')
    );
    const headActions = el('div', 'tools');
    const openChatBtn = el('button', 'chip-btn', 'เปิดแชท AI วิเคราะห์จุดอ่อน');
    openChatBtn.type = 'button';
    openChatBtn.addEventListener('click', () => onNavigate?.('chat', {}, { prompt: 'สรุปจุดอ่อนและแผนอ่านหนังสือวันนี้' }));
    const openLabBtn = el('button', 'chip-btn', 'เปิด Lab Studio');
    openLabBtn.type = 'button';
    openLabBtn.addEventListener('click', () => onNavigate?.('lab', {}, { tab: 'studio' }));
    headActions.append(openChatBtn, openLabBtn);
    head.append(headCopy, headActions);

    // Primary Stage: Restored Interactive Neural Network & Obsidian Graph View (60fps Canvas)
    const graphCard = el('section', 'dash-graph-card');
    const graphHost = el('div', 'dash-graph-host');
    graphCard.append(graphHost);

    // Bottom 3 Summary Cards: Subject BKT Mastery, Today's Mission & Error Log, Ready Exam Packs
    const lowerGrid = el('div', 'dash-summary-grid');

    const bktCard = el('section', 'dash-panel');
    bktCard.append(el('h3', '', 'ความเชี่ยวชาญ BKT รายวิชา'));
    const bktList = el('div', 'dash-bkt-list');
    bktList.append(el('p', 'hint', 'กำลังโหลดข้อมูล BKT...'));
    bktCard.append(bktList);

    const missionCard = el('section', 'dash-panel');
    missionCard.append(el('h3', '', 'ภารกิจวันนี้ & ศูนย์ตกผลึก'));
    const missionBody = el('div', 'dash-mission-body');
    missionBody.append(el('p', 'hint', 'กำลังโหลดภารกิจล่าสุด...'));
    missionCard.append(missionBody);

    const packsCard = el('section', 'dash-panel');
    packsCard.append(el('h3', '', 'ชุดข้อสอบ 3PMock พร้อมฝึก'));
    const packsList = el('div', 'dash-packs-list');
    packsList.append(el('p', 'hint', 'กำลังโหลดชุดข้อสอบ...'));
    packsCard.append(packsList);

    lowerGrid.append(bktCard, missionCard, packsCard);
    shell.append(head, graphCard, lowerGrid);

    if (host.StemGalaxy?.mount) {
      host.StemGalaxy.mount(graphHost, {
        api,
        requestOptions,
        message,
        taxonomy,
        activeTarget,
        defaultMode: 'neural',
        onSelectChapter,
        onSelectCollection,
        onOpenTab,
        onOpenCopilot,
        onOpenCandidates,
        onTaxonomyUpdate,
        onStartPractice
      });
    } else {
      graphHost.append(el('p', 'hint', 'ไม่พบเอนจินกราฟความรู้ (StemGalaxy)'));
    }

    async function hydrateStats() {
      try {
        const [stats, rec, graphData] = await Promise.all([
          api('/overview-stats').catch(() => null),
          api('/sets/recommended?source_pool=curated').catch(() => null),
          api('/hub/graph?local=1&scope=stem&source_pool=curated').catch(() => null)
        ]);
        if (!shell.isConnected) return;

        // 1. BKT Mastery by Subject
        bktList.replaceChildren();
        const bktBySub = graphData?.bkt_by_subject || {};
        for (const sub of (stats?.by_subject || [])) {
          const row = el('div', 'dash-bkt-row');
          const topRow = el('div', 'dash-bkt-row-head');
          const pct = bktBySub[sub.id]?.pct ?? (sub.total > 0 ? Math.round((sub.solved / sub.total) * 100) : 0);
          topRow.append(el('strong', '', sub.name_th));
          const valEl = el('span', 'tabular-num', '');
          if (host.StemMotionUX?.animateDigitReel) {
            host.StemMotionUX.animateDigitReel(valEl, pct, { suffix: '%' });
          } else {
            valEl.textContent = pct + '%';
          }
          topRow.append(valEl);
          const bar = el('div', 'study-progress');
          const fill = el('div', '');
          fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
          bar.append(fill);
          const meta = el('small', 'hint', `ทำถูก ${Number(sub.solved || 0).toLocaleString('th-TH')} / ${Number(sub.total || 0).toLocaleString('th-TH')} ข้อ · มี Lab ${Number(sub.has_lab || 0).toLocaleString('th-TH')} ข้อ`);
          row.append(topRow, bar, meta);
          bktList.append(row);
        }

        // 2. Today's Mission & Error Log
        missionBody.replaceChildren();
        const errCount = Number(stats?.error_open_count || 0);
        const crystCount = Number(stats?.crystallization_open_count || 0);
        const readyLabs = Number(stats?.lab_queue_ready || 0);
        const mStats = el('div', 'dash-mission-kpis');
        for (const [lbl, val] of [
          ['ข้อผิดพลาดรอซ่อม', errCount],
          ['รายการศูนย์ตกผลึก', crystCount],
          ['โจทย์พร้อม Lab', readyLabs]
        ]) {
          const k = el('div', 'dash-mini-kpi');
          k.append(el('small', 'hint', lbl));
          const num = el('strong', 'tabular-num', '');
          if (host.StemMotionUX?.animateDigitReel) host.StemMotionUX.animateDigitReel(num, val);
          else num.textContent = val.toLocaleString('th-TH');
          k.append(num);
          mStats.append(k);
        }
        missionBody.append(mStats);
        const mBtns = el('div', 'tools');
        const drillBtn = el('button', 'primary', 'ซ่อมข้อผิดพลาดใน /practice');
        drillBtn.type = 'button';
        drillBtn.addEventListener('click', () => onStartPractice?.({ error_drill: true, title: 'ชุดซ่อมข้อผิดพลาดวันนี้', count: 10 }));
        const crystLink = el('a', 'button', 'เปิดศูนย์ตกผลึก');
        const crystHref = 'https://mock.tpwork.site/crystallization';
        if (isSafeExternalUrl(crystHref)) crystLink.href = crystHref;
        mBtns.append(drillBtn, crystLink);
        missionBody.append(mBtns);

        // 3. Ready Exam Packs
        packsList.replaceChildren();
        const cols = (rec?.collection_packs || []).filter(c => !c.is_bulk_archive && Number(c.total ?? c.question_count) > 0).slice(0, 4);
        if (!cols.length) {
          packsList.append(el('p', 'hint', 'ยังไม่มีชุดข้อสอบ 3PMock พร้อมฝึก'));
        } else {
          for (const pack of cols) {
            const parsed = host.StemStudyHome?.formatExamPackTitle
              ? host.StemStudyHome.formatExamPackTitle(pack.title)
              : { displayTitle: pack.title, tags: [] };
            const item = el('div', 'dash-pack-row');
            const copy = el('div', 'dash-pack-copy');
            copy.append(
              el('strong', '', parsed.displayTitle),
              el('small', 'hint tabular-num', `${Number(pack.total ?? pack.question_count).toLocaleString('th-TH')} ข้อ`)
            );
            const goBtn = el('button', 'chip-btn', 'เริ่มฝึก');
            goBtn.type = 'button';
            goBtn.addEventListener('click', () => onStartPractice?.({
              collection_id: pack.collection_id ?? pack.id,
              title: parsed.displayTitle,
              source_pool: 'curated'
            }));
            item.append(copy, goBtn);
            packsList.append(item);
          }
        }
      } catch {}
    }

    const onStatsChanged = () => {
      if (!shell.isConnected) {
        host.removeEventListener('3pstem:stats-changed', onStatsChanged);
        return;
      }
      hydrateStats();
    };
    host.addEventListener('3pstem:stats-changed', onStatsChanged);
    host.StemMotionUX?.bindTiltCards?.(shell, '.dash-panel');
    await hydrateStats();
  }

  host.StemDashboardView = { render, isSafeExternalUrl };
})(typeof globalThis !== 'undefined' ? globalThis : window);
