/* Full-Page 4-Key Orchestrator AI Study Copilot (/chat) — Zero innerHTML, Strict URL Guard */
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

  let promotion = null;
  function takePromotion() {
    const pending = promotion;
    promotion = null;
    return pending;
  }

  function renderConversation(container, {
    api, requestOptions, message, taxonomy, initialPrompt = '', initialChapterId = '',
    onStartPractice, onNavigate, questionId, compact = false, contextLabel = '',
    initialThreadId = '', initialDraft = ''
  } = {}) {
    const shell = el('div', compact ? 'compact-copilot' : 'chat-studio-shell');
    container.replaceChildren(shell);

    let activeThreadId = '';
    let activeMode = 'tutor';
    let sending = false;

    const sidebar = compact ? null : el('aside', 'chat-studio-sidebar');
    let newChatBtn, chapSel, threadList, keyPanel;
    if (sidebar) {
      const sideHead = el('div', 'chat-side-head');
      newChatBtn = el('button', 'primary', '+ แชทใหม่');
      newChatBtn.type = 'button';
      sideHead.append(newChatBtn);

      const ctxLabel = el('label', 'chat-side-field');
      ctxLabel.append(el('span', 'hint', 'บริบทบทเรียน'));
      chapSel = document.createElement('select');
      chapSel.setAttribute('aria-label', 'เลือกบทเรียนสำหรับแชท AI');
      chapSel.add(new Option('ทุกบทเรียน STEM', ''));
      for (const s of (taxonomy?.subjects || [])) {
        for (const c of (s.chapters || [])) {
          chapSel.add(new Option(`${s.name_th} · ${c.name_th}`, c.id));
        }
      }
      chapSel.value = initialChapterId || '';
      ctxLabel.append(chapSel);

      const threadSection = el('section', 'chat-thread-section');
      threadSection.append(el('h3', '', 'ประวัติการสนทนา'));
      threadList = el('div', 'chat-thread-list');
      threadSection.append(threadList);

      keyPanel = el('section', 'chat-key-panel');
      const historyToggle = el('button', 'chat-history-toggle', 'ประวัติและบริบท');
      historyToggle.type = 'button';
      historyToggle.setAttribute('aria-expanded', 'false');
      historyToggle.addEventListener('click', () => {
        historyToggle.setAttribute('aria-expanded', String(sidebar.classList.toggle('is-expanded')));
      });
      sidebar.append(historyToggle, sideHead, ctxLabel, threadSection, keyPanel);

    }

    // Main Conversation Pane
    const main = el('section', compact ? 'compact-copilot-main' : 'chat-studio-main');
    const mainHead = el('header', 'chat-main-head');
    const examOptions = compact ? null : el('div', 'chat-exam-options');
    let examCount;
    const examModes = new Set(['mcq', 'short', 'freehand']);
    if (examOptions) {
      examOptions.hidden = true;
      const label = el('label', '', 'จำนวนข้อ');
      examCount = document.createElement('input');
      examCount.type = 'number';
      examCount.min = '1';
      examCount.max = '15';
      examCount.value = '5';
      label.append(examCount);
      const formats = el('div', 'tools');
      for (const [value, text] of [
        ['mcq', 'ปรนัย'], ['short', 'ตอบสั้น'], ['true_false', 'ถูก/ผิด'],
        ['matching', 'จับคู่'], ['freehand', 'แสดงวิธีทำ'],
        ['circuit_sim', 'วงจรไฟฟ้า'], ['geometry_board', 'เรขาคณิต']
      ]) {
        const format = el('button', 'chip-btn', text);
        format.type = 'button';
        format.setAttribute('aria-pressed', String(examModes.has(value)));
        format.addEventListener('click', () => {
          if (!examModes.has(value)) examModes.add(value);
          else if (examModes.size > 1) examModes.delete(value);
          format.setAttribute('aria-pressed', String(examModes.has(value)));
        });
        formats.append(format);
      }
      examOptions.append(label, formats);
    }
    const modeRail = el('div', 'tools chat-mode-rail');
    for (const [mId, mLbl] of [
      ['tutor', 'ติวแนวคิด / Socratic'],
      ['find_questions', 'จัดชุดฝึกจากคลัง'],
      ['obsidian_search', 'ค้นโน้ต Obsidian + โจทย์'],
      ['generate_exam', 'สร้างข้อสอบ']
    ]) {
      const b = el('button', 'chip-btn', mLbl);
      b.type = 'button';
      b.dataset.mode = mId;
      b.setAttribute('aria-pressed', String(mId === activeMode));
      b.addEventListener('click', () => {
        activeMode = mId;
        if (examOptions) examOptions.hidden = activeMode !== 'generate_exam';
        modeRail.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === activeMode)));
      });
      modeRail.append(b);
    }
    const statusPill = el('span', 'pill-tag is-subtle', '4-Key');
    let expand;
    if (compact) {
      expand = el('button', 'btn-quiet', 'เปิดเต็มจอใน แชท AI');
      expand.type = 'button';
      expand.addEventListener('click', () => {
        promotion = { threadId: activeThreadId, draft: promptInput.value, target: { chapter_id: initialChapterId, question_id: questionId }, label: contextLabel };
        host.StemStore.actions.navigate('chat');
      });
      mainHead.append(expand);
    } else {
      const title = el('h1', 'chat-workspace-title', 'แชท AI');
      const titleRow = el('div', 'chat-title-row');
      titleRow.append(title, statusPill);
      mainHead.append(titleRow, modeRail);
    }
    if (contextLabel || compact) { const pill = el('span', 'pill-tag copilot-context-pill', contextLabel || 'ทุกบทเรียน STEM'); pill.title = contextLabel; mainHead.append(pill); }

    const stream = el('div', 'chat-stream');
    stream.setAttribute('role', 'log');
    stream.setAttribute('aria-live', 'polite');

    const composer = el('form', 'chat-composer');
    const promptInput = document.createElement('textarea');
    promptInput.rows = 2;
    promptInput.className = 'chat-composer-input';
    promptInput.setAttribute('aria-label', 'พิมพ์คำถามหรือคำสั่งให้ AI Study Copilot');
    promptInput.placeholder = 'พิมพ์คำถาม STEM…';
    const sendBtn = el('button', 'primary', 'ส่งคำสั่ง');
    sendBtn.type = 'submit';
    composer.append(promptInput, sendBtn);

    const statusLine = el('p', 'hint chat-status-line', '');
    statusLine.setAttribute('role', 'status');

    main.append(mainHead);
    if (examOptions) main.append(examOptions);
    main.append(stream, statusLine, composer);
    if (sidebar) shell.append(sidebar);
    shell.append(main);

    function renderActionCard(card) {
      if (!card || typeof card !== 'object') return null;
      const box = el('article', 'chat-action-card is-' + (card.type || 'info'));

      if (card.type === 'practice_set') {
        box.append(
          el('strong', '', card.title || 'ชุดฝึกแนะนำ'),
          el('p', 'hint', `พร้อมฝึก ${Number(card.count || card.question_ids?.length || 0)} ข้อ ในโหมดเต็มจอ /practice`)
        );
        const btn = el('button', 'primary', card.cta_label || 'เริ่มทำใน /practice');
        btn.type = 'button';
        btn.addEventListener('click', () => {
          onStartPractice?.({
            subject_id: card.subject_id || '',
            chapter_id: card.chapter_id || '',
            title: card.title || 'ชุดฝึกจาก AI Study Copilot',
            count: Math.min(20, Math.max(1, Number(card.count || 10)))
          });
        });
        box.append(btn);
        return box;
      }

      if (card.type === 'lab_card') {
        box.append(
          el('strong', '', card.title || 'Lab แนะนำ'),
          el('p', 'hint', 'เปิดทดลองและจำลองแนวคิดแบบ Interactive ใน Lab Studio')
        );
        const btn = el('button', 'chip-btn', card.cta_label || 'เปิดใน Lab Studio');
        btn.type = 'button';
        btn.addEventListener('click', () => onNavigate?.('lab', card.chapter_id ? { chapter_id: card.chapter_id } : {}, { tab: 'studio' }));
        box.append(btn);
        return box;
      }

      if (card.type === 'socratic_card') {
        box.append(
          el('span', 'pill-tag is-subtle', `Socratic · ${card.depth_level || 'L2_HS'}`),
          el('strong', '', card.concept || 'แนวคิดหลัก'),
          el('p', '', card.step || '')
        );
        if (card.guiding_question) {
          box.append(el('p', 'soc-prompt-q', card.guiding_question));
        }
        return box;
      }

      if (card.type === 'obsidian_notes' || card.type === 'external_links') {
        box.append(el('strong', '', card.title || (card.type === 'obsidian_notes' ? 'โน้ต Obsidian' : 'ลิงก์อ้างอิง')));
        const list = el('ul', 'chat-link-list');
        for (const it of (card.items || [])) {
          const li = el('li', '');
          const href = card.type === 'obsidian_notes' ? it.deep_link : it.url;
          if (isSafeExternalUrl(href)) {
            const a = el('a', '', it.title || href);
            a.href = href;
            if (!href.startsWith('obsidian:')) {
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
            }
            li.append(a);
          } else {
            li.append(el('span', '', it.title || 'รายการอ้างอิง'));
          }
          if (it.excerpt) li.append(el('small', 'hint', ' — ' + it.excerpt));
          list.append(li);
        }
        box.append(list);
        return box;
      }
      return null;
    }

    function renderExamDraft(payload, model) {
      const items = payload.items || [];
      const card = el('section', 'chat-action-card');
      const preview = el('ol', 'copilot-exam-list');
      card.append(el('strong', '', `ร่างชุดข้อสอบ ${items.length} ข้อ`), preview);
      for (const item of items) {
        const li = el('li');
        host.StemMath.renderInto(li, item.title);
        preview.append(li);
      }
      if (!items.length) return card;
      const chapter = chapSel.cloneNode(true);
      chapter.value = payload.chapter_id || chapSel.value;
      chapter.setAttribute('aria-label', 'เลือกบทปลายทางสำหรับชุดข้อสอบ');
      const status = el('p', 'hint');
      status.setAttribute('role', 'status');
      const save = el('button', 'primary', 'บันทึกเข้าคลังและสร้าง Mock Paper');
      save.type = 'button';
      let committedIds;
      let committedChapter;
      save.addEventListener('click', async () => {
        if (!chapter.value) {
          status.textContent = 'เลือกบทเรียนปลายทางก่อนบันทึก';
          return;
        }
        save.disabled = true;
        try {
          if (!committedIds) {
            const source = JSON.stringify({ schema_version: 1, kind: 'questions', model: model || 'STEM Copilot', items });
            const draft = { chapter_id: chapter.value, source, request_id: crypto.randomUUID() };
            await api('/hub/import/preview', requestOptions('POST', draft));
            const committed = await api('/hub/import/commit', requestOptions('POST', draft));
            if (!committed.ids?.length) throw new Error('NO_VALID_QUESTIONS');
            committedIds = committed.ids;
            committedChapter = chapter.value;
            chapter.disabled = true;
          }
          const data = await api('/papers', requestOptions('POST', {
            title: `Copilot Mock · ${new Date().toLocaleDateString('th-TH')} (${committedIds.length} ข้อ)`,
            chapter_id: committedChapter, question_ids: committedIds, paper_layout: 'paper_sheet',
            duration_min: Math.max(15, committedIds.length * 5), source: 'chat_copilot'
          }));
          status.textContent = 'สร้าง ' + data.paper.title + ' แล้ว';
          const open = el('button', '', 'เปิดทำ Mock Paper');
          open.type = 'button';
          open.addEventListener('click', () => host.StemMockPaper?.openRunner(data.paper.id, { api, requestOptions, message }));
          card.append(open);
          host.refreshDashboard?.().catch(() => {});
        } catch (error) {
          status.textContent = message(error);
          save.disabled = false;
        }
      });
      card.append(chapter, save, status);
      return card;
    }

    function appendMessage(msg) {
      const article = el('article', 'chat-bubble ' + (msg.role === 'user' ? 'is-user' : 'is-assistant'));
      const meta = el('div', 'chat-bubble-meta');
      meta.append(el('strong', '', msg.role === 'user' ? 'คุณ' : '3PSTEM AI Copilot'));
      if (msg.model) meta.append(el('span', 'pill-tag is-subtle tabular-num', msg.model));
      article.append(meta);

      const body = el('div', 'chat-bubble-body');
      host.StemMath.renderInto(body, msg.content);
      article.append(body);
      if (!compact && msg.payload?.kind === 'generated_exam_set') article.append(renderExamDraft(msg.payload, msg.model));

      const cards = msg.action_cards || msg.payload?.action_cards || [];
      if (Array.isArray(cards) && cards.length) {
        const cardWrap = el('div', 'chat-cards-grid');
        for (const c of cards) {
          const node = renderActionCard(c);
          if (node) cardWrap.append(node);
        }
        if (cardWrap.children.length) article.append(cardWrap);
      }

      const followups = msg.followups || msg.payload?.followups || [];
      if (Array.isArray(followups) && followups.length) {
        const fRow = el('div', 'chip-row');
        for (const fp of followups) {
          const b = el('button', 'chip-btn', fp);
          b.type = 'button';
          b.addEventListener('click', () => sendMessage(fp));
          fRow.append(b);
        }
        article.append(fRow);
      }

      const tel = msg.telemetry || msg.payload?.telemetry;
      if (tel && Array.isArray(tel.stages)) {
        const telRow = el('div', 'chat-telemetry-pill tabular-num');
        const activeRoles = tel.stages
          .filter(s => s.status === 'succeeded' || s.status === 'skipped_fast_path')
          .map(s => `${ROLE_LABELS_TH[s.role] || s.role}${s.status === 'skipped_fast_path' ? ' (Fast)' : ''}${s.fallback_from ? ' [FB]' : ''}`);
        const summary = [
          tel.offline_fallback ? 'Offline Grounded Mode' : (tel.path === 'fast' ? 'Fast Path' : 'Deep Path'),
          activeRoles.join(' · '),
          Number.isFinite(Number(tel.total_ms)) ? `${tel.total_ms}ms` : ''
        ].filter(Boolean).join(' · ');
        telRow.textContent = summary;
        article.append(telRow);
      }

      stream.append(article);
      stream.scrollTop = stream.scrollHeight;
    }

    function renderWelcome() {
      stream.replaceChildren();
      const empty = el('section', 'chat-welcome');
      empty.append(el('h3', '', compact ? 'อยากให้ช่วยอธิบายส่วนไหน?' : 'อยากเรียนเรื่องอะไรวันนี้?'));
      if (compact) {
        stream.append(empty);
        return;
      }
      const chips = el('div', 'chip-row');
      for (const q of [
        'สรุปจุดอ่อนและแผนอ่านหนังสือวันนี้',
        'จัดชุดฝึก 10 ข้อวิชาฟิสิกส์กลศาสตร์',
        'ค้นหาโน้ต Obsidian ที่เกี่ยวกับคลื่นและแสง',
        'อธิบายกฎข้อที่ 2 ของนิวตันแบบทีละขั้น'
      ]) {
        const b = el('button', 'chip-btn', q);
        b.type = 'button';
        b.addEventListener('click', () => sendMessage(q));
        chips.append(b);
      }
      empty.append(chips);
      stream.append(empty);
    }

    function paintKeyStatus(storeState, meta) {
      if (!statusPill.isConnected) return;
      statusPill.textContent = meta.readyKeys == null ? '4-Key' : `4-Key (${meta.readyKeys}/${meta.totalKeys})`;
      const roles = storeState.chatStatus?.roles || [];
      keyPanel.replaceChildren();
      if (roles.length) {
        keyPanel.append(el('h3', '', 'สถานะ 4-Key'));
        for (const role of roles) {
          const row = el('div', 'chat-key-row');
          row.append(el('span', 'chat-key-name', role.label),
            el('span', 'hint', role.own_key_configured ? 'พร้อม' : role.configured ? 'สำรอง' : 'ออฟไลน์'));
          keyPanel.append(row);
        }
      }
    }

    async function openThread(id) {
      activeThreadId = id;
      try {
        const detail = await api('/chat/threads/' + encodeURIComponent(id));
        if (activeThreadId !== id || !shell.isConnected) return;
        stream.replaceChildren();
        for (const item of detail.messages || []) appendMessage(item);
        loadThreads();
      } catch (err) {
        statusLine.textContent = message ? message(err) : err.message;
      }
    }

    async function loadThreads() {
      if (compact) return;
      try {
        const data = await api('/chat/threads');
        if (!threadList.isConnected) return;
        threadList.replaceChildren();
        const items = data.items || [];
        if (!items.length) {
          threadList.append(el('p', 'hint', 'ยังไม่มีประวัติการสนทนา'));
          return;
        }
        for (const th of items) {
          const titleTxt = th.title || 'แชท STEM';
          const b = el('button', 'chat-thread-btn', titleTxt);
          b.type = 'button';
          b.title = titleTxt;
          b.setAttribute('aria-pressed', String(th.id === activeThreadId));
          b.addEventListener('click', () => { if (!sending) openThread(th.id); });
          threadList.append(b);
        }
      } catch {}
    }

    async function sendMessage(rawText) {
      const text = String(rawText || '').trim();
      if (!text || sending) return;
      sending = true;
      sendBtn.disabled = true;
      if (expand) expand.disabled = true;
      promptInput.value = '';
      if (stream.querySelector('.chat-welcome')) stream.replaceChildren();
      appendMessage({ role: 'user', content: text });
      const generateExam = !compact && activeMode === 'generate_exam';
      statusLine.textContent = generateExam ? 'กำลังสร้างชุดข้อสอบ…' : 'กำลังวิเคราะห์ผ่าน 4-Key Orchestrator…';
      try {
        const res = await api(generateExam ? '/chat/message' : '/chat', requestOptions('POST', {
          message: text,
          thread_id: activeThreadId || undefined,
          chapter_id: (compact ? initialChapterId : chapSel.value) || undefined,
          question_id: questionId || undefined,
          intent: activeMode === 'tutor' ? undefined : activeMode,
          ...(generateExam ? { count: Number(examCount.value), modes: [...examModes] } : {})
        }));
        if (!shell.isConnected) return;
        if (res.thread_id) activeThreadId = res.thread_id;
        appendMessage({
          ...(res.message || {}),
          action_cards: res.action_cards || [],
          followups: res.followups || [],
          telemetry: res.telemetry || null
        });
        statusLine.textContent = res.anti_spoiler_active ? 'โหมด Anti-Spoiler ทำงาน (ยังไม่เปิดเฉลยจนกว่าจะส่งคำตอบ)' : '';
        loadThreads();
      } catch (err) {
        statusLine.textContent = message ? message(err) : String(err?.message || err);
      } finally {
        sending = false;
        sendBtn.disabled = false;
        if (expand) expand.disabled = false;
      }
    }

    newChatBtn?.addEventListener('click', () => {
      if (sending) return;
      activeThreadId = '';
      renderWelcome();
      loadThreads();
      promptInput.focus();
    });

    composer.addEventListener('submit', ev => {
      ev.preventDefault();
      sendMessage(promptInput.value);
    });
    promptInput.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        sendMessage(promptInput.value);
      }
    });

    renderWelcome();
    let unsubscribe;
    if (!compact) {
      const store = host.StemStore;
      if (store) {
        paintKeyStatus(store.state, store.meta);
        unsubscribe = store.subscribe(paintKeyStatus);
        store.actions.refreshChatStatus().catch(() => {});
      }
      loadThreads();
      if (initialThreadId) openThread(initialThreadId);
      if (initialPrompt) sendMessage(initialPrompt);
    }
    if (initialDraft || (compact && initialPrompt)) promptInput.value = initialDraft || initialPrompt;
    return { setPrompt: text => { promptInput.value = text; }, unmount() { unsubscribe?.(); shell.remove(); } };
  }

  host.StemChatStudio = {
    render: (container, opts) => renderConversation(container, { ...opts, compact: false }),
    mountCompact: (container, opts) => renderConversation(container, { ...opts, compact: true }),
    takePromotion, isSafeExternalUrl
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
