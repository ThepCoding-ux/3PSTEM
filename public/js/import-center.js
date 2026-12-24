(function (host) {
  function parseCsvRfc4180(raw) {
    const text = String(raw || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cur);
        cur = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur);
        if (row.some(cell => cell.trim() !== '')) rows.push(row);
        row = [];
        cur = '';
      } else {
        cur += ch;
      }
    }
    row.push(cur);
    if (row.some(cell => cell.trim() !== '')) rows.push(row);
    if (!rows.length) return [];
    const headers = rows[0].map(h => h.trim());
    return rows.slice(1).map(vals => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = vals[idx] ?? '';
      });
      return obj;
    });
  }

  function parseBulkInput(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    }
    if (trimmed.startsWith('{')) {
      const single = (() => {
        try { return JSON.parse(trimmed); } catch { return null; }
      })();
      if (single && Array.isArray(single.items)) return single.items;
      // JSONL lines
      return trimmed.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => JSON.parse(l));
    }
    return parseCsvRfc4180(trimmed);
  }

  function buildSampleCsv() {
    const header = 'title,content,stem_format,choice_a,choice_b,choice_c,choice_d,answer,subject,chapter,difficulty';
    const lines = [header];
    const chapters = [
      ['ฟิสิกส์', 'ไฟฟ้าและวงจร'],
      ['คณิตศาสตร์', 'แคลคูลัสขั้นสูง'],
      ['คณิตศาสตร์', 'เรขาคณิตวิเคราะห์'],
      ['เคมี', 'ปริมาณสารสัมพันธ์'],
      ['ชีววิทยา', 'เมแทบอลิซึมของเซลล์']
    ];
    for (let i = 1; i <= 100; i++) {
      const [sub, chap] = chapters[(i - 1) % chapters.length];
      if (i % 5 === 0) {
        lines.push(`"Circuit Drill ${i}","หาค่ากระแสไฟฟ้ารวมในวงจรอนุกรมที่ V = ${10 + (i % 5)} V, R = 2 โอห์ม","circuit_sim","","","","","${(10 + (i % 5)) / 2} A","${sub}","${chap}","standard"`);
      } else if (i % 4 === 0) {
        lines.push(`"Short Math ${i}","จงหาค่าของ $\\\\int_0^1 ${i}x\\\\,dx$","short","","","","","${i / 2}","${sub}","${chap}","foundational"`);
      } else {
        lines.push(`"STEM Item ${i}","คำนวณค่า $2 \\\\times ${i} + 1$ เท่ากับข้อใด","mcq","${2 * i + 1}","${2 * i}","${2 * i + 2}","${2 * i - 1}","1","${sub}","${chap}","standard"`);
      }
    }
    return lines.join('\n');
  }

  function open(opts = {}) {
    const api = opts.api || host.api;
    const requestOptions = opts.requestOptions || host.requestOptions;
    const message = opts.message || (e => e.message);
    const getTaxonomy = opts.getTaxonomy || (() => opts.taxonomy || { subjects: [], difficulties: [] });
    const onImported = opts.onImported || (() => {});

    const dialog = document.createElement('dialog');
    dialog.className = 'hub-dialog is-wide';
    const header = document.createElement('div');
    header.className = 'dialog-title';
    const h2 = document.createElement('h2');
    h2.textContent = 'ศูนย์นำเข้าข้อสอบและข้อมูล STEM (10,000+ พร้อมใช้งาน)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'ปิด';
    closeBtn.addEventListener('click', () => dialog.close());
    header.append(h2, closeBtn);

    const tabsBar = document.createElement('div');
    tabsBar.className = 'ic-tabs';
    const stage = document.createElement('div');
    dialog.append(header, tabsBar, stage);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), { once: true });

    let activeTab = opts.initialTab || 'bulk';
    let parsedRows = [];
    let cancelRequested = false;

    const tabs = [
      ['bulk', 'นำเข้า CSV / JSON / JSONL (10,000+)'],
      ['sync', 'ดึงจากคลัง 3PMock & Sync อัตโนมัติ'],
      ['manual', 'สร้างโจทย์ทีละข้อ (12 รูปแบบ)'],
      ['pdf', 'อัปโหลด PDF / ภาพลายมือ'],
      ['ai_widget', 'นำเข้า AI JSON / HTML Widget']
    ];

    function renderTabs() {
      tabsBar.replaceChildren();
      for (const [id, label] of tabs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.setAttribute('aria-pressed', String(activeTab === id));
        btn.textContent = label;
        btn.addEventListener('click', () => {
          activeTab = id;
          renderTabs();
          renderBody();
        });
        tabsBar.append(btn);
      }
    }

    function renderBulkTab() {
      stage.replaceChildren();
      const tax = getTaxonomy();
      const drop = document.createElement('div');
      drop.className = 'ic-dropzone';

      const fileRow = document.createElement('div');
      fileRow.className = 'tools';
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = '.csv,.json,.jsonl,.txt,text/csv,application/json';
      const sampleBtn = document.createElement('button');
      sampleBtn.type = 'button';
      sampleBtn.textContent = 'โหลดตัวอย่าง CSV (100 ข้อ คละวิชา)';
      fileRow.append(fileInput, sampleBtn);

      const pasteArea = document.createElement('textarea');
      pasteArea.rows = 6;
      pasteArea.placeholder = 'วาง CSV (หัวคอลัมน์ title,content,stem_format,choice_a..d,answer,subject,chapter,difficulty) หรือ JSON array / JSONL...';
      drop.append(fileRow, pasteArea);

      const optRow = document.createElement('div');
      optRow.className = 'upload-controls';
      const subSel = document.createElement('select');
      subSel.append(new Option('ใช้ตามไฟล์ / สร้างอัตโนมัติ', ''));
      for (const s of tax.subjects || []) subSel.append(new Option(s.name_th, s.id));
      const colInput = document.createElement('input');
      colInput.type = 'text';
      colInput.placeholder = 'ชื่อชุดข้อสอบใหม่ (ไม่บังคับ)';
      const subWrap = document.createElement('label'); subWrap.textContent = 'วิชาเริ่มต้น'; subWrap.append(subSel);
      const colWrap = document.createElement('label'); colWrap.textContent = 'จัดเก็บในชุดข้อสอบ'; colWrap.append(colInput);
      optRow.append(subWrap, colWrap);

      const autoTaxCheck = document.createElement('label');
      autoTaxCheck.className = 'inline-check';
      const autoBox = document.createElement('input');
      autoBox.type = 'checkbox';
      autoBox.checked = true;
      autoTaxCheck.append(autoBox, document.createTextNode('สร้างวิชาและบทใหม่ให้อัตโนมัติเมื่อยังไม่มีในสารบัญ'));

      const previewBox = document.createElement('div');
      const progressRow = document.createElement('div');
      progressRow.className = 'ic-progress-row';
      const prog = document.createElement('progress');
      prog.max = 100;
      prog.value = 0;
      const statusText = document.createElement('p');
      statusText.className = 'hint tabular-num';
      progressRow.append(prog, statusText);
      progressRow.hidden = true;

      const btnRow = document.createElement('div');
      btnRow.className = 'tools';
      const runBtn = document.createElement('button');
      runBtn.type = 'button';
      runBtn.className = 'primary';
      runBtn.disabled = true;
      runBtn.textContent = 'เริ่มนำเข้าข้อมูล (0 ข้อ)';
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.hidden = true;
      cancelBtn.textContent = 'หยุดนำเข้า';
      cancelBtn.addEventListener('click', () => { cancelRequested = true; cancelBtn.disabled = true; });
      btnRow.append(runBtn, cancelBtn);

      function updatePreview() {
        previewBox.replaceChildren();
        try {
          parsedRows = parseBulkInput(pasteArea.value);
        } catch (err) {
          parsedRows = [];
          previewBox.append(Object.assign(document.createElement('p'), { className: 'field-error', textContent: 'อ่านข้อมูลไม่สำเร็จ: ' + err.message }));
        }
        runBtn.disabled = !parsedRows.length;
        runBtn.textContent = `เริ่มนำเข้าข้อมูล (${parsedRows.length.toLocaleString('th-TH')} ข้อ)`;
        if (!parsedRows.length) return;

        const wrap = document.createElement('div');
        wrap.className = 'ic-preview-wrap';
        const tbl = document.createElement('table');
        tbl.className = 'ic-preview-table';
        const thead = document.createElement('thead');
        thead.innerHTML = '<tr><th>#</th><th>รูปแบบ</th><th>วิชา / บท</th><th>หัวข้อ / โจทย์</th></tr>';
        const tbody = document.createElement('tbody');
        parsedRows.slice(0, 10).forEach((item, idx) => {
          const tr = document.createElement('tr');
          const fmt = String(item.stem_format || item.mode || item.question_type || 'mcq');
          const pathTxt = [item.subject || item.subject_id || 'อัตโนมัติ', item.chapter || item.chapter_id || 'ทั่วไป'].join(' / ');
          const textSnippet = String(item.title || item.content || '').slice(0, 72);
          [String(idx + 1), fmt, pathTxt, textSnippet].forEach(val => {
            const td = document.createElement('td');
            td.textContent = val;
            tr.append(td);
          });
          tbody.append(tr);
        });
        tbl.append(thead, tbody);
        wrap.append(tbl);
        const note = document.createElement('p');
        note.className = 'hint';
        note.textContent = `แสดงตัวอย่าง ${Math.min(10, parsedRows.length)} แถวแรกจากทั้งหมด ${parsedRows.length.toLocaleString('th-TH')} ข้อ (แบ่งส่งอัตโนมัติครั้งละ 200 ข้อ)`;
        previewBox.append(note, wrap);
      }

      fileInput.addEventListener('change', async () => {
        const f = fileInput.files?.[0];
        if (!f) return;
        pasteArea.value = await f.text();
        updatePreview();
      });
      sampleBtn.addEventListener('click', () => {
        pasteArea.value = buildSampleCsv();
        updatePreview();
      });
      pasteArea.addEventListener('input', updatePreview);

      runBtn.addEventListener('click', async () => {
        if (!parsedRows.length) return;
        cancelRequested = false;
        runBtn.disabled = true;
        cancelBtn.hidden = false;
        cancelBtn.disabled = false;
        progressRow.hidden = false;
        const CHUNK = 200;
        const totalChunks = Math.ceil(parsedRows.length / CHUNK);
        let inserted = 0, duplicates = 0, failed = 0, createdChapters = 0, latestTax = null;

        try {
          for (let i = 0; i < totalChunks; i++) {
            if (cancelRequested) break;
            const slice = parsedRows.slice(i * CHUNK, (i + 1) * CHUNK);
            const res = await api('/bulk-import', requestOptions('POST', {
              items: slice,
              default_subject_id: subSel.value,
              collection_title: colInput.value.trim(),
              auto_create_taxonomy: autoBox.checked
            }));
            inserted += res.inserted || 0;
            duplicates += res.duplicates || 0;
            failed += res.failed || 0;
            createdChapters += res.created_chapters || 0;
            if (res.taxonomy) latestTax = res.taxonomy;
            prog.value = Math.round(((i + 1) / totalChunks) * 100);
            statusText.textContent = `ชุด ${i + 1}/${totalChunks} · เพิ่มแล้ว ${inserted.toLocaleString('th-TH')} · ซ้ำ ${duplicates} · ข้าม/ผิด ${failed} · สร้างบทใหม่ ${createdChapters}`;
          }
          if (latestTax) onImported(latestTax);
        } catch (err) {
          statusText.textContent = message(err);
        } finally {
          cancelBtn.hidden = true;
          runBtn.disabled = !parsedRows.length;
        }
      });

      stage.append(drop, optRow, autoTaxCheck, btnRow, progressRow, previewBox);
    }

    async function renderSyncTab() {
      stage.replaceChildren(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'กำลังโหลดรายการชุดข้อสอบจากคลัง 3PMock…' }));
      try {
        const res = await api('/collections');
        const listWrap = document.createElement('div');
        listWrap.className = 'ic-preview-wrap';
        const checks = [];
        const items = res.items || [];
        if (!items.length && !(res.standalone?.uncategorized_questions > 0)) {
          stage.replaceChildren(Object.assign(document.createElement('p'), { className: 'hint', textContent: 'ยังไม่มีชุดข้อสอบในคลัง 3PMock สามารถใช้แท็บนำเข้า CSV/JSON ด้านซ้ายได้ทันที' }));
          return;
        }
        for (const c of items) {
          const row = document.createElement('label');
          row.className = 'inline-check';
          row.style.display = 'flex';
          row.style.padding = '8px 10px';
          row.style.borderBottom = '1px solid var(--border)';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.value = String(c.id);
          cb.checked = Number(c.uncategorized_questions || 0) > 0;
          checks.push(cb);
          const span = document.createElement('span');
          span.textContent = `${c.title} (${c.subject || 'ไม่ระบุวิชา'}) · ${c.total_questions} ข้อ · ยังไม่จัดบท ${c.uncategorized_questions || 0}`;
          row.append(cb, span);
          listWrap.append(row);
        }

        const standaloneInfo = document.createElement('p');
        standaloneInfo.className = 'hint';
        standaloneInfo.textContent = `โจทย์เดี่ยวยังไม่เข้าบททั้งหมด: ${(res.standalone?.uncategorized_questions || 0).toLocaleString('th-TH')} ข้อ`;

        const outStatus = document.createElement('p');
        outStatus.className = 'hint';
        const actions = document.createElement('div');
        actions.className = 'tools';
        const syncSelected = document.createElement('button');
        syncSelected.type = 'button';
        syncSelected.className = 'primary';
        syncSelected.textContent = 'Sync ชุดที่เลือกเข้าสารบัญ';
        const syncAllBtn = document.createElement('button');
        syncAllBtn.type = 'button';
        syncAllBtn.textContent = 'Sync โจทย์ทั้งหมดที่ยังไม่จัดบทอัตโนมัติ';

        const runSync = async ids => {
          syncSelected.disabled = true;
          syncAllBtn.disabled = true;
          outStatus.textContent = 'กำลังจัดหมวดหมู่และสร้างบทอัตโนมัติ…';
          try {
            const out = await api('/taxonomy/auto-sync', requestOptions('POST', { collection_ids: ids, create_missing: true, prefer_canonical: true }));
            outStatus.textContent = `ซิงก์สำเร็จ ${out.synced} ข้อ · สร้างวิชาใหม่ ${out.created_subjects} · สร้างบทใหม่ ${out.created_chapters}`;
            if (out.taxonomy) onImported(out.taxonomy);
          } catch (err) {
            outStatus.textContent = message(err);
          } finally {
            syncSelected.disabled = false;
            syncAllBtn.disabled = false;
          }
        };

        syncSelected.addEventListener('click', () => {
          const ids = checks.filter(c => c.checked).map(c => Number(c.value));
          if (!ids.length) { outStatus.textContent = 'กรุณาเลือกอย่างน้อย 1 ชุด หรือกด Sync ทั้งหมด'; return; }
          runSync(ids);
        });
        syncAllBtn.addEventListener('click', () => runSync([]));

        actions.append(syncSelected, syncAllBtn);
        stage.replaceChildren(standaloneInfo, listWrap, actions, outStatus);
      } catch (err) {
        stage.replaceChildren(Object.assign(document.createElement('p'), { className: 'field-error', textContent: message(err) }));
      }
    }

    function renderBody() {
      if (activeTab === 'bulk') renderBulkTab();
      else if (activeTab === 'sync') renderSyncTab();
      else if (activeTab === 'manual') {
        dialog.close();
        opts.onOpenManual?.();
      } else if (activeTab === 'pdf') {
        dialog.close();
        opts.onOpenPdf?.();
      } else if (activeTab === 'ai_widget') {
        dialog.close();
        opts.onOpenAiImport?.();
      }
    }

    renderTabs();
    renderBody();
    dialog.showModal();
  }

  host.StemImportCenter = { open, parseCsvRfc4180, parseBulkInput };
})(window);
