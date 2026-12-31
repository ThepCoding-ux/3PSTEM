(function (host) {
  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const FORMAT_CHOICES = [
    ['mcq', 'ปรนัย'],
    ['short', 'ตอบสั้น'],
    ['true_false', 'ถูก/ผิด'],
    ['matching', 'จับคู่'],
    ['freehand', 'แสดงวิธีทำ'],
    ['circuit_sim', 'วงจรไฟฟ้า'],
    ['geometry_board', 'เรขาคณิต']
  ];

  function create({ api, requestOptions, message, onExamCommitted, getTaxonomy }) {
    const drawer = document.getElementById('copilot-drawer');
    if (!drawer) return { open() {}, close() {}, toggle() {}, setContext() {} };

    const msgList = document.getElementById('copilot-messages');
    const threadSelect = document.getElementById('copilot-threads');
    const ctxPill = document.getElementById('copilot-context');
    const examOpts = document.getElementById('copilot-exam-options');
    const form = document.getElementById('copilot-form');
    const input = document.getElementById('copilot-input');
    const sendBtn = document.getElementById('copilot-send');
    const statusEl = document.getElementById('copilot-status');
    const countInput = document.getElementById('copilot-count');
    const formatsBox = document.getElementById('copilot-formats');

    let target = {};
    let labelText = 'ทุกบท';
    let intent = 'tutor';
    let threadId = '';
    let selectedFormats = new Set(['mcq', 'short', 'freehand']);

    // Format chips
    formatsBox.replaceChildren(...FORMAT_CHOICES.map(([id, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(selectedFormats.has(id)));
      btn.addEventListener('click', () => {
        if (selectedFormats.has(id)) {
          if (selectedFormats.size > 1) selectedFormats.delete(id);
        } else {
          selectedFormats.add(id);
        }
        btn.setAttribute('aria-pressed', String(selectedFormats.has(id)));
      });
      return btn;
    }));

    function setIntent(next) {
      intent = next === 'generate_exam' ? 'generate_exam' : 'tutor';
      drawer.querySelectorAll('[data-copilot-intent]').forEach(b => {
        b.setAttribute('aria-pressed', String(b.dataset.copilotIntent === intent));
      });
      examOpts.hidden = intent !== 'generate_exam';
      input.placeholder = intent === 'generate_exam'
        ? 'ระบุหัวข้อ แนวข้อสอบ หรือจุดที่อยากฝึก เช่น โจทย์วงจรไฟฟ้าและกราฟ...'
        : 'ถามแนวคิด พิสูจน์สูตร หรือให้ช่วยวิเคราะห์ข้อผิดพลาด...';
    }

    drawer.querySelectorAll('[data-copilot-intent]').forEach(btn => {
      btn.addEventListener('click', () => setIntent(btn.dataset.copilotIntent));
    });

    function renderMessageBubble(msg) {
      const article = document.createElement('article');
      article.className = 'copilot-msg ' + (msg.role === 'user' ? 'is-user' : 'is-assistant');

      const meta = document.createElement('div');
      meta.className = 'copilot-msg-meta';
      const who = document.createElement('span');
      who.textContent = msg.role === 'user' ? 'คุณ' : 'STEM Copilot';
      meta.append(who);
      if (msg.slot) {
        const slotTag = document.createElement('span');
        slotTag.className = 'pill-tag is-subtle tabular-num';
        slotTag.textContent = `Key ${msg.slot}${msg.model ? ' · ' + msg.model : ''}`;
        meta.append(slotTag);
      }

      const body = document.createElement('div');
      body.className = 'copilot-msg-body';
      body.innerHTML = StemMath.render(msg.content || '', part => part.replace(/\n/g, '<br>'));
      article.append(meta, body);

      // Follow-up chips
      if (msg.payload?.kind === 'followups' && Array.isArray(msg.payload.items)) {
        const row = document.createElement('div');
        row.className = 'chip-row';
        for (const promptText of msg.payload.items) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip-btn';
          b.textContent = promptText;
          b.addEventListener('click', () => submitText(promptText));
          row.append(b);
        }
        article.append(row);
      }

      // Generated exam draft set + 1-click Save as Mock Paper
      if (msg.payload?.kind === 'generated_exam_set' && Array.isArray(msg.payload.items)) {
        const items = msg.payload.items;
        const card = document.createElement('div');
        card.className = 'copilot-exam-card';
        const head = document.createElement('p');
        head.className = 'copilot-exam-title';
        head.textContent = `ร่างชุดข้อสอบ ${items.length} ข้อ (พร้อมบันทึกเข้าคลังและสร้าง Mock Paper)`;
        card.append(head);

        const ol = document.createElement('ol');
        ol.className = 'copilot-exam-list';
        items.forEach(item => {
          const li = document.createElement('li');
          li.innerHTML = `<strong>${StemMath.escape(item.mode)}</strong> · ${StemMath.render(item.title || '')}`;
          ol.append(li);
        });
        card.append(ol);

        if (items.length) {
          let chapterPicker = null;
          const resolvedChapter = msg.payload.chapter_id || target.chapter_id || '';
          const tax = getTaxonomy?.();
          if (!resolvedChapter && tax?.subjects) {
            chapterPicker = document.createElement('select');
            chapterPicker.setAttribute('aria-label', 'เลือกบทปลายทาง');
            for (const s of tax.subjects) {
              for (const c of s.chapters) chapterPicker.append(new Option(`${s.name_th} / ${c.name_th}`, c.id));
            }
            card.append(chapterPicker);
          }

          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'primary';
          saveBtn.innerHTML = `${icon('layers', 14)}<span>บันทึกเข้าคลัง & สร้าง Mock Paper</span>`;
          const saveStatus = document.createElement('p');
          saveStatus.className = 'hint';

          saveBtn.addEventListener('click', async () => {
            const chapterId = resolvedChapter || chapterPicker?.value;
            if (!chapterId) {
              saveStatus.textContent = 'กรุณาเลือกบทเรียนก่อนบันทึก';
              return;
            }
            saveBtn.disabled = true;
            saveStatus.textContent = 'กำลังบันทึกข้อสอบและสร้าง Mock Paper...';
            try {
              const reqId = crypto.randomUUID();
              const importPayload = JSON.stringify({
                schema_version: 1,
                kind: 'questions',
                model: msg.model || 'STEM Copilot',
                items
              });
              await api('/hub/import/preview', requestOptions('POST', {
                chapter_id: chapterId,
                source: importPayload,
                request_id: reqId
              }));
              const committed = await api('/hub/import/commit', requestOptions('POST', {
                chapter_id: chapterId,
                source: importPayload,
                request_id: reqId
              }));
              if (!committed.ids?.length) throw new Error('NO_VALID_QUESTIONS');

              const paperTitle = `Copilot Mock · ${new Date().toLocaleDateString('th-TH')} (${committed.ids.length} ข้อ)`;
              const paperRes = await api('/papers', requestOptions('POST', {
                title: paperTitle,
                chapter_id: chapterId,
                paper_layout: 'paper_sheet',
                duration_min: Math.max(15, committed.ids.length * 5),
                question_ids: committed.ids,
                source: 'chat_copilot'
              }));
              saveStatus.textContent = `สร้าง Mock Paper "${paperRes.paper.title}" เรียบร้อยแล้ว (${committed.ids.length} ข้อ)`;
              if (host.StemMockPaper) {
                const launchBtn = document.createElement('button');
                launchBtn.type = 'button';
                launchBtn.className = 'primary';
                launchBtn.textContent = 'เปิดทำ Mock Paper นี้ทันที';
                launchBtn.addEventListener('click', () => host.StemMockPaper.openRunner(paperRes.paper.id, { api, requestOptions, message }));
                card.append(launchBtn);
              }
              onExamCommitted?.(chapterId, paperRes.paper);
            } catch (error) {
              saveStatus.textContent = message(error);
              saveBtn.disabled = false;
            }
          });
          card.append(saveBtn, saveStatus);
        }
        article.append(card);
      }

      return article;
    }

    function paintEmptyState() {
      const box = document.createElement('div');
      box.className = 'copilot-empty';
      box.innerHTML = `<p>เชื่อมต่อกับ 4-Key AI Engine (Key 2 ติวและอธิบาย · Key 3 สร้างชุดข้อสอบ)</p>`;
      const starters = [
        ['อธิบายหลักสำคัญและจุดระวังของบทนี้', 'tutor'],
        ['สร้างข้อสอบผสม 5 ข้อพร้อมวิธีทำ', 'generate_exam']
      ];
      const row = document.createElement('div');
      row.className = 'chip-row';
      for (const [text, mode] of starters) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip-btn'; b.textContent = text;
        b.addEventListener('click', () => { setIntent(mode); submitText(text); });
        row.append(b);
      }
      box.append(row);
      msgList.replaceChildren(box);
    }

    async function loadThreads() {
      try {
        const data = await api('/chat/threads');
        threadSelect.replaceChildren(new Option('สนทนาใหม่', ''), ...data.items.map(t => new Option(t.title, t.id)));
        threadSelect.value = threadId;
      } catch {}
    }

    async function openThread(id) {
      threadId = id;
      if (!id) { paintEmptyState(); return; }
      statusEl.textContent = 'กำลังโหลดบทสนทนา...';
      try {
        const data = await api('/chat/threads/' + encodeURIComponent(id));
        msgList.replaceChildren(...data.messages.map(renderMessageBubble));
        msgList.scrollTop = msgList.scrollHeight;
        statusEl.textContent = '';
      } catch (err) {
        statusEl.textContent = message(err);
      }
    }

    async function submitText(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      if (msgList.querySelector('.copilot-empty')) msgList.replaceChildren();
      msgList.append(renderMessageBubble({ role: 'user', content: clean }));
      msgList.scrollTop = msgList.scrollHeight;

      sendBtn.disabled = true;
      statusEl.textContent = intent === 'generate_exam' ? 'Key 3 กำลังสร้างชุดข้อสอบ...' : 'Key 2 กำลังวิเคราะห์คำตอบ...';
      try {
        const body = {
          thread_id: threadId || undefined,
          chapter_id: target.chapter_id || undefined,
          intent,
          message: clean
        };
        if (intent === 'generate_exam') {
          body.count = Math.max(1, Math.min(15, Number(countInput.value) || 5));
          body.modes = [...selectedFormats];
        }
        const res = await api('/chat/message', requestOptions('POST', body));
        if (!threadId) {
          threadId = res.thread_id;
          loadThreads();
        }
        msgList.append(renderMessageBubble(res.message));
        msgList.scrollTop = msgList.scrollHeight;
        statusEl.textContent = '';
      } catch (err) {
        statusEl.textContent = message(err);
      } finally {
        sendBtn.disabled = false;
      }
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      const val = input.value;
      if (!val.trim()) return;
      input.value = '';
      submitText(val);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    document.getElementById('copilot-new')?.addEventListener('click', () => {
      threadId = '';
      threadSelect.value = '';
      paintEmptyState();
    });
    threadSelect?.addEventListener('change', () => openThread(threadSelect.value));
    document.getElementById('copilot-close')?.addEventListener('click', () => close());

    function open() {
      drawer.hidden = false;
      requestAnimationFrame(() => drawer.classList.add('is-open'));
      loadThreads();
      if (!msgList.children.length) paintEmptyState();
      input.focus();
    }
    function close() {
      drawer.classList.remove('is-open');
      drawer.hidden = true;
    }
    function toggle() {
      if (drawer.hidden) open();
      else close();
    }
    function setContext(nextTarget = {}, label = '') {
      target = { ...nextTarget };
      labelText = label || 'ทุกบท';
      if (ctxPill) ctxPill.textContent = labelText;
    }

    setIntent('tutor');
    return { open, close, toggle, setContext };
  }

  function mountDocked(container, store, opts = {}) {
    const deps = opts.deps || opts;
    const target = opts.target || opts.context?.target || {};
    let disposed = false;
    let handle;
    const task = host.StemChatStudio.render(container, {
      ...deps, compact: true, taxonomy: deps.taxonomy || deps.getTaxonomy?.() || store?.state?.taxonomy,
      initialChapterId: target.chapter_id || opts.chapter_id || '',
      questionId: opts.questionId || target.question_id,
      initialPrompt: opts.initialPrompt || opts.prefillPrompt || '',
      contextLabel: opts.label || opts.context?.label || '',
      onStartPractice: deps.onStartPractice || host.__startStemPractice,
      onNavigate: deps.onNavigate || ((...args) => host.StemStudyHome?.navigate?.(...args))
    }).then(result => { handle = result; if (disposed) result?.unmount?.(); });
    return { setPrompt: text => task.then(() => { if (!disposed) handle?.setPrompt?.(text); }),
      unmount() { disposed = true; container.replaceChildren(); handle?.unmount?.(); } };
  }

  function mountSlideOver(store, deps) {
    const legacy = create(deps);
    const drawer = document.getElementById('copilot-drawer');
    const legacyNodes = Array.from(drawer.children).slice(1);
    const mount = document.createElement('div');
    mount.className = 'copilot-orchestrator-host';
    drawer.append(mount);
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'btn-quiet';
    switchBtn.textContent = 'สร้างข้อสอบ (เดิม)';
    drawer.querySelector('.copilot-head-actions').prepend(switchBtn);
    let target = {}, label = '', current, legacyMode = false;
    function refresh() {
      if (legacyMode) return;
      current?.unmount();
      current = mountDocked(mount, store, { ...deps, target, label });
    }
    function syncMode() {
      for (const n of legacyNodes) n.style.display = legacyMode ? '' : 'none';
      mount.hidden = legacyMode;
      switchBtn.textContent = legacyMode ? '4-Key Copilot' : 'สร้างข้อสอบ (เดิม)';
      if (!legacyMode && !current) refresh();
    }
    switchBtn.addEventListener('click', () => { legacyMode = !legacyMode; syncMode(); });
    return {
      open() { legacy.open(); syncMode(); },
      close() { legacy.close(); },
      toggle() { drawer.hidden ? this.open() : this.close(); },
      setContext(next = {}, nextLabel = '') {
        const changed = JSON.stringify(target) !== JSON.stringify(next);
        target = { ...next }; label = nextLabel; legacy.setContext(target, label);
        if (changed && current) refresh();
      }
    };
  }
  host.StemCopilot = { create, mountDocked, mountSlideOver };
})(window);
