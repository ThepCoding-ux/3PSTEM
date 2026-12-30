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

  function renderRichMathNodes(target, rawText) {
    target.replaceChildren();
    const text = String(rawText || '');
    const lines = text.split('\n');
    const mathRx = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
    lines.forEach((line, lineIdx) => {
      if (lineIdx > 0) target.append(document.createElement('br'));
      let lastIdx = 0;
      let match;
      mathRx.lastIndex = 0;
      while ((match = mathRx.exec(line)) !== null) {
        if (match.index > lastIdx) {
          target.append(document.createTextNode(line.slice(lastIdx, match.index)));
        }
        const tex = match[1] || match[2] || '';
        const displayMode = Boolean(match[1]);
        const span = document.createElement(displayMode ? 'div' : 'span');
        span.className = displayMode ? 'chat-math-block' : 'chat-math-inline';
        if (host.katex && typeof host.katex.render === 'function') {
          try {
            host.katex.render(tex, span, { displayMode, throwOnError: false, trust: false });
          } catch {
            span.textContent = match[0];
          }
        } else {
          span.textContent = match[0];
        }
        target.append(span);
        lastIdx = mathRx.lastIndex;
      }
      if (lastIdx < line.length) {
        target.append(document.createTextNode(line.slice(lastIdx)));
      }
    });
  }

  const ROLE_LABELS_TH = {
    orchestrator: 'Key 1 Router',
    sorter: 'Key 2 Grounding',
    analytics: 'Key 3 Deep Reasoning',
    responder: 'Key 4 Action Cards'
  };

  async function render(container, {
    api, requestOptions, message, taxonomy, initialPrompt = '', initialChapterId = '',
    onStartPractice, onNavigate
  } = {}) {
    const shell = el('div', 'chat-studio-shell');
    container.replaceChildren(shell);

    let activeThreadId = '';
    let activeMode = 'tutor';
    let sending = false;

    // Left Sidebar: Threads + Context + 4-Key Status Panel
    const sidebar = el('aside', 'chat-studio-sidebar');
    const sideHead = el('div', 'chat-side-head');
    sideHead.append(el('h2', '', 'AI Study Copilot'));
    const newChatBtn = el('button', 'primary', '+ แชทใหม่');
    newChatBtn.type = 'button';
    sideHead.append(newChatBtn);

    const ctxLabel = el('label', 'chat-side-field');
    ctxLabel.append(el('span', 'hint', 'บริบทบทเรียน'));
    const chapSel = document.createElement('select');
    chapSel.setAttribute('aria-label', 'เลือกบทเรียนสำหรับแชท AI');
    chapSel.add(new Option('ทุกบทเรียน STEM', ''));
    for (const s of (taxonomy?.subjects || [])) {
      for (const c of (s.chapters || [])) {
        chapSel.add(new Option(`${s.name_th} · ${c.name_th}`, c.id));
      }
    }
    chapSel.value = initialChapterId || '';
    ctxLabel.append(chapSel);

    const keyStatusCard = el('section', 'chat-key-panel');
    keyStatusCard.append(el('h3', '', 'สถานะ 4-Key Orchestrator'));
    const keyList = el('div', 'chat-key-list');
    keyList.append(el('p', 'hint', 'กำลังตรวจสอบสถานะคีย์...'));
    keyStatusCard.append(keyList);

    const threadSection = el('section', 'chat-thread-section');
    threadSection.append(el('h3', '', 'ประวัติการสนทนา'));
    const threadList = el('div', 'chat-thread-list');
    threadSection.append(threadList);

    sidebar.append(sideHead, ctxLabel, keyStatusCard, threadSection);

    // Main Conversation Pane
    const main = el('section', 'chat-studio-main');
    const mainHead = el('header', 'chat-main-head');
    const modeRail = el('div', 'tools chat-mode-rail');
    for (const [mId, mLbl] of [
      ['tutor', 'ติวแนวคิด / Socratic'],
      ['find_questions', 'จัดชุดฝึกจากคลัง'],
      ['obsidian_search', 'ค้นโน้ต Obsidian + โจทย์']
    ]) {
      const b = el('button', 'chip-btn', mLbl);
      b.type = 'button';
      b.dataset.mode = mId;
      b.setAttribute('aria-pressed', String(mId === activeMode));
      b.addEventListener('click', () => {
        activeMode = mId;
        modeRail.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === activeMode)));
      });
      modeRail.append(b);
    }
    const statusPill = el('span', 'pill-tag is-subtle', '4-Key Ready');
    mainHead.append(modeRail, statusPill);

    const stream = el('div', 'chat-stream');
    stream.setAttribute('role', 'log');
    stream.setAttribute('aria-live', 'polite');

    const composer = el('form', 'chat-composer');
    const promptInput = document.createElement('textarea');
    promptInput.rows = 2;
    promptInput.className = 'chat-composer-input';
    promptInput.setAttribute('aria-label', 'พิมพ์คำถามหรือคำสั่งให้ AI Study Copilot');
    promptInput.placeholder = 'พิมพ์คำถาม STEM, ขอจัดชุดฝึก 10 ข้อ, ค้นโน้ต Obsidian, หรือถามโจทย์ข้อ Q#...';
    const sendBtn = el('button', 'primary', 'ส่งคำสั่ง');
    sendBtn.type = 'submit';
    composer.append(promptInput, sendBtn);

    const statusLine = el('p', 'hint chat-status-line', '');
    statusLine.setAttribute('role', 'status');

    main.append(mainHead, stream, statusLine, composer);
    shell.append(sidebar, main);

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

    function appendMessage(msg) {
      const article = el('article', 'chat-bubble ' + (msg.role === 'user' ? 'is-user' : 'is-assistant'));
      const meta = el('div', 'chat-bubble-meta');
      meta.append(el('strong', '', msg.role === 'user' ? 'คุณ' : '3PSTEM AI Copilot'));
      if (msg.model) meta.append(el('span', 'pill-tag is-subtle tabular-num', msg.model));
      article.append(meta);

      const body = el('div', 'chat-bubble-body');
      renderRichMathNodes(body, msg.content || '');
      article.append(body);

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
      empty.append(
        el('h3', '', 'พร้อมช่วยวางแผนเรียน ติวทีละขั้น และค้นคลังโจทย์ + โน้ต Obsidian'),
        el('p', 'hint', 'ขับเคลื่อนด้วย 4-Key Orchestrator (Router → Vault Grounding → Deep Reasoning → Action Cards) พร้อมระบบ Anti-Spoiler')
      );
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

    async function loadKeyStatus() {
      try {
        const st = await api('/chat/status');
        if (!keyList.isConnected) return;
        keyList.replaceChildren();
        statusPill.textContent = st.any_key_configured
          ? `4-Key Active (${st.own_keys_count}/4)`
          : 'Offline Grounded Mode';
        for (const r of (st.roles || [])) {
          const row = el('div', 'chat-key-row');
          row.append(
            el('span', 'chat-key-dot ' + (r.configured ? (r.fallback_from ? 'is-fallback' : 'is-ready') : 'is-off')),
            el('span', 'chat-key-name', ROLE_LABELS_TH[r.id] || r.id),
            el('small', 'hint', r.configured ? (r.fallback_from ? 'Fallback' : 'พร้อมใช้') : 'ปิด')
          );
          keyList.append(row);
        }
      } catch {
        if (keyList.isConnected) keyList.replaceChildren(el('p', 'hint', 'ตรวจสอบสถานะคีย์ไม่สำเร็จ'));
      }
    }

    async function loadThreads() {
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
          b.addEventListener('click', async () => {
            activeThreadId = th.id;
            const detail = await api('/chat/threads/' + encodeURIComponent(th.id));
            stream.replaceChildren();
            for (const m of (detail.messages || [])) appendMessage(m);
            loadThreads();
          });
          threadList.append(b);
        }
      } catch {}
    }

    async function sendMessage(rawText) {
      const text = String(rawText || '').trim();
      if (!text || sending) return;
      sending = true;
      sendBtn.disabled = true;
      promptInput.value = '';
      if (stream.querySelector('.chat-welcome')) stream.replaceChildren();
      appendMessage({ role: 'user', content: text });
      statusLine.textContent = 'กำลังวิเคราะห์ผ่าน 4-Key Orchestrator...';
      try {
        const res = await api('/chat', requestOptions('POST', {
          message: text,
          thread_id: activeThreadId || undefined,
          chapter_id: chapSel.value || undefined,
          intent: activeMode === 'tutor' ? undefined : activeMode
        }));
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
      }
    }

    newChatBtn.addEventListener('click', () => {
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
    loadKeyStatus();
    loadThreads();
    if (initialPrompt) {
      sendMessage(initialPrompt);
    }
  }

  host.StemChatStudio = { render, isSafeExternalUrl };
})(typeof globalThis !== 'undefined' ? globalThis : window);
