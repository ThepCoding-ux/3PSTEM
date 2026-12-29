(function (host) {
  'use strict';

  function el(tag, text = '', cls = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function buildCommands() {
    return [
      {
        id: 'go-home',
        title: 'หน้าหลัก',
        desc: 'ภาพรวมการเรียน ทำต่อจากล่าสุด และชุดข้อสอบแนะนำ',
        keywords: 'home overview หน้าหลัก',
        run: () => host.StemStudyHome?.navigate?.('overview')
      },
      {
        id: 'go-study',
        title: 'บทเรียนรายวิชา (/study)',
        desc: 'เลือกวิชา คณิต ฟิสิกส์ เคมี ชีววิทยา และชีทสรุป',
        keywords: 'study chapters บทเรียน วิชา',
        run: () => host.StemStudyHome?.navigate?.('chapters')
      },
      {
        id: 'go-lab',
        title: 'Lab Studio (/lab)',
        desc: 'คลัง 3D & เครื่องมือ, ตารางธาตุ 3D, คิวสร้าง Lab และจัดการ Prebuild',
        keywords: 'lab studio 3d periodic table คลัง lab ห้องทดลอง',
        run: () => host.StemStudyHome?.navigate?.('lab', {}, { tab: 'studio' })
      },
      {
        id: 'go-lab-queue',
        title: 'คิวสร้าง Lab เฉพาะข้อ',
        desc: 'คัดโจทย์ที่มีศักยภาพสร้าง Interactive Lab (37,421+ ข้อ)',
        keywords: 'queue lab คิวสร้าง lab',
        run: () => host.StemStudyHome?.navigate?.('lab', {}, { tab: 'queue' })
      },
      {
        id: 'go-bank',
        title: 'คลังโจทย์ (/bank)',
        desc: 'ชุดข้อสอบ 3PMock, สำรวจโจทย์รายข้อ, นำเข้า PDF และคลัง 816K',
        keywords: 'bank questions archive คลังโจทย์ ข้อสอบ',
        run: () => host.StemStudyHome?.navigate?.('questions', {}, { subview: 'sets' })
      },
      {
        id: 'act-sets',
        title: 'จัดชุดฝึกเอง',
        desc: 'กำหนดวิชา บท ระดับความยาก และจำนวนข้อฝึกทันที',
        keywords: 'practice sets จัดชุดฝึกเอง ฝึกโจทย์',
        run: () => document.getElementById('study-sets')?.click()
      },
      {
        id: 'act-scratch',
        title: 'กระดานทด',
        desc: 'เปิดกระดานวาดสูตรและทดเลขด่วน',
        keywords: 'sandbox canvas scratchpad กระดานทด',
        run: () => document.getElementById('hub-sandbox')?.click()
      },
      {
        id: 'act-copilot',
        title: 'ผู้ช่วย AI (STEM Copilot)',
        desc: 'เปิดแถบติว Socratic 2.0 และสร้างชุดข้อสอบ',
        keywords: 'ai copilot tutor ผู้ช่วย ai',
        run: () => document.getElementById('copilot-toggle')?.click()
      },
      {
        id: 'act-ai-lab',
        title: 'สร้าง Lab ด้วย AI (Hybrid Studio)',
        desc: 'เปิดเครื่องมือสร้าง Dual-Mode Lab ทั้ง Fast API และ Copy-Paste',
        keywords: 'create lab ai studio สร้าง lab',
        run: () => {
          if (host.StemAiLabStudio?.open) host.StemAiLabStudio.open({});
          else document.getElementById('hub-prompt')?.click();
        }
      },
      {
        id: 'act-papers',
        title: 'ชุดข้อสอบที่บันทึกไว้',
        desc: 'เปิดรายการ Mock Paper ที่บันทึกเก็บไว้',
        keywords: 'papers mock บันทึกไว้',
        run: () => document.getElementById('study-papers')?.click()
      }
    ];
  }

  let dialog = null;
  let searchInput = null;
  let listEl = null;
  let activeIdx = 0;
  let visibleCommands = [];

  function closePalette() {
    if (!dialog || !dialog.open) return;
    if (host.StemMotionUX?.closeModalMotion) {
      host.StemMotionUX.closeModalMotion(dialog, 'palette');
    } else {
      dialog.close();
      dialog.__klTrigger?.focus?.();
    }
  }

  function renderList(query = '') {
    const q = String(query || '').trim().toLowerCase();
    const base = buildCommands();
    const matched = q
      ? base.filter(c => `${c.title} ${c.desc} ${c.keywords}`.toLowerCase().includes(q))
      : base;

    visibleCommands = [...matched];
    if (q) {
      visibleCommands.push({
        id: 'search-bank-query',
        title: `ค้นหาโจทย์ "${query.trim()}" ในคลังโจทย์`,
        desc: 'เปิด /bank และกรองโจทย์ตามคำค้นนี้ทันที',
        run: () => host.StemStudyHome?.navigate?.('questions', {}, { subview: 'bank', q: query.trim() })
      });
    }

    if (activeIdx >= visibleCommands.length) activeIdx = 0;
    listEl.replaceChildren();
    visibleCommands.forEach((cmd, idx) => {
      const btn = el('button', '', 'kl-cmd-item');
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(idx === activeIdx));
      const copy = el('span', '', 'kl-cmd-item-copy');
      copy.append(el('strong', cmd.title), el('small', cmd.desc));
      btn.append(copy, el('span', '→', 'hint'));
      btn.addEventListener('click', () => {
        closePalette();
        cmd.run();
      });
      listEl.append(btn);
    });
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.id = 'kl-command-palette';
    dialog.className = 'kl-cmd-dialog';
    dialog.setAttribute('aria-label', 'Command Palette ค้นหาและเปิดคำสั่งด่วน');

    const head = el('div', '', 'kl-cmd-input-row');
    searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.placeholder = 'พิมพ์คำสั่ง เช่น Lab Studio, กระดานทด, หรือคำค้นโจทย์…';
    searchInput.setAttribute('aria-label', 'พิมพ์คำสั่งหรือคำค้นโจทย์');
    const escBtn = el('button', 'Esc', 'btn-quiet');
    escBtn.type = 'button';
    escBtn.addEventListener('click', closePalette);
    head.append(searchInput, escBtn);

    listEl = el('div', '', 'kl-cmd-list');
    listEl.setAttribute('role', 'listbox');

    const foot = el('div', '', 'kl-cmd-foot');
    foot.append(el('span', '↑↓ เลือก · Enter เปิด · Esc ปิด'), el('span', '3PSTEM Command'));

    dialog.append(head, listEl, foot);
    document.body.appendChild(dialog);

    searchInput.addEventListener('input', () => {
      activeIdx = 0;
      renderList(searchInput.value);
    });

    searchInput.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (visibleCommands.length) {
          activeIdx = (activeIdx + 1) % visibleCommands.length;
          renderList(searchInput.value);
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (visibleCommands.length) {
          activeIdx = (activeIdx - 1 + visibleCommands.length) % visibleCommands.length;
          renderList(searchInput.value);
        }
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        const cmd = visibleCommands[activeIdx];
        if (cmd) {
          closePalette();
          cmd.run();
        }
      }
    });

    dialog.addEventListener('cancel', ev => {
      ev.preventDefault();
      closePalette();
    });

    dialog.addEventListener('click', ev => {
      if (ev.target === dialog) closePalette();
    });

    return dialog;
  }

  function open(triggerEl = null) {
    const dlg = ensureDialog();
    activeIdx = 0;
    searchInput.value = '';
    renderList('');
    if (host.StemMotionUX?.openModalMotion) {
      host.StemMotionUX.openModalMotion(dlg, 'palette', triggerEl || document.activeElement);
    } else {
      dlg.__klTrigger = triggerEl || document.activeElement;
      if (!dlg.open) dlg.showModal();
    }
    searchInput.focus();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('cmd-palette-trigger');
    if (btn) btn.addEventListener('click', () => open(btn));
  }, { once: true });

  document.addEventListener('keydown', ev => {
    if (!ev || ev.defaultPrevented || ev.isComposing) return;
    const tag = String(ev.target?.tagName || '').toUpperCase();
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(ev.target?.isContentEditable);
    const isCmdK = (ev.metaKey || ev.ctrlKey) && String(ev.key || '').toLowerCase() === 'k';
    const isSlash = ev.key === '/' && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !inInput;
    if (!isCmdK && !isSlash) return;
    const openOtherDialog = document.querySelector('dialog[open]:not(#kl-command-palette)');
    if (openOtherDialog) return;
    if (isSlash && document.body?.classList?.contains('is-overview') && document.getElementById('bento-quick-search')) {
      return; // Home Bento quick search handles '/' on overview
    }
    ev.preventDefault();
    if (dialog?.open) closePalette();
    else open(document.activeElement);
  });

  const api = { open, close: closePalette };
  host.StemCommandPalette = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
