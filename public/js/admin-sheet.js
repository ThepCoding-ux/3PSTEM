/* vNext Slide-over Admin & Tools Sheet (Role-gated, zero-build Vanilla JS) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.StemAdminSheet = factory(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (host) {
  const TABS = [
    { id: 'lab-queue', label: 'คิวสร้าง Lab', icon: 'layers', adminOnly: true },
    { id: 'lab-manager', label: 'จัดการ Lab & กู้คืน Prebuild', icon: 'sliders', adminOnly: true },
    { id: 'import', label: 'นำเข้า & ชีทเรียน', icon: 'upload', adminOnly: false },
    { id: 'ai', label: 'AI Engine (4-Key)', icon: 'cpu', adminOnly: false }
  ];

  function getVisibleTabs(isAdmin) {
    const allowedAdmin = Boolean(isAdmin);
    return TABS.filter(tab => !tab.adminOnly || allowedAdmin);
  }

  function resolveTab(requestedId, isAdmin) {
    const visible = getVisibleTabs(isAdmin);
    const match = visible.find(t => t.id === requestedId);
    return (match || visible[0] || { id: 'import' }).id;
  }

  function computeRestoreCount(res) {
    const explicit = res?.verified ?? res?.restored ?? res?.count ?? res?.total;
    if (explicit !== null && explicit !== undefined && Number.isFinite(Number(explicit))) {
      return Number(explicit);
    }
    return (Number(res?.builtin_count) || 0) +
      (Number(res?.flagship_count) || 0) +
      (Number(res?.db_total) || 0);
  }

  function iconSvg(name, size = 15) {
    return host.StemIcons ? host.StemIcons.svg(name, size) : '';
  }

  function makeEl(tag, cls = '', text = '') {
    const el = host.document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== '') el.textContent = text;
    return el;
  }

  function getIsAdmin() {
    if (host.StemStore?.meta) return Boolean(host.StemStore.meta.isAdmin);
    if (host.engineInfo) return Boolean(host.engineInfo.is_admin);
    return false;
  }

  let activeTab = 'import';
  let activeAbort = null;
  let lastTrigger = null;
  let isOpen = false;
  let escapeBound = false;

  function ensureShell() {
    const doc = host.document;
    let scrim = doc.getElementById('admin-sheet-scrim');
    if (!scrim) {
      scrim = makeEl('div', 'admin-sheet-scrim');
      scrim.id = 'admin-sheet-scrim';
      scrim.hidden = true;
      doc.body.append(scrim);
    }
    let sheet = doc.getElementById('admin-sheet');
    if (!sheet) {
      sheet = makeEl('aside', 'admin-sheet');
      sheet.id = 'admin-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'false');
      sheet.setAttribute('aria-label', 'ศูนย์จัดการระบบและสื่อ');
      sheet.hidden = true;
      doc.body.append(sheet);
    }
    if (!sheet.dataset.wired) {
      sheet.dataset.wired = '1';
      scrim.addEventListener('click', () => close());
    }
    if (!escapeBound) {
      escapeBound = true;
      doc.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isOpen) {
          event.stopPropagation();
          close();
        }
      });
    }
    return { sheet, scrim };
  }

  function callApi(route, options) {
    if (typeof host.api === 'function') return host.api(route, options);
    return host.fetch('/bff' + route, options).then(async res => {
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, data });
      }
      return res.json();
    });
  }

  function getMsg(err) {
    if (typeof host.message === 'function') return host.message(err);
    return err?.message || 'เกิดข้อผิดพลาด';
  }

  function renderRestoreBar(body, isAdmin) {
    if (!isAdmin) return;
    const bar = makeEl('section', 'admin-sheet-card');
    const row = makeEl('div', 'admin-sheet-card-row');
    const info = makeEl('div', 'admin-sheet-card-info');
    info.append(
      makeEl('h3', '', 'Prebuild Lab Library'),
      makeEl('p', 'hint', 'ตรวจสอบและกู้คืนห้องทดลองมาตรฐาน (Prebuild) ทั้งหมดกลับสู่สถานะพร้อมใช้งาน')
    );
    const restoreBtn = makeEl('button', 'primary');
    restoreBtn.type = 'button';
    restoreBtn.id = 'admin-restore-prebuild';
    restoreBtn.innerHTML = `${iconSvg('rotateCcw', 15)}<span>กู้คืน Prebuild</span>`;
    const status = makeEl('p', 'hint admin-sheet-status');
    status.setAttribute('role', 'status');

    restoreBtn.addEventListener('click', async () => {
      restoreBtn.disabled = true;
      status.textContent = 'กำลังตรวจสอบและกู้คืน Prebuild...';
      try {
        const reqOpts = typeof host.requestOptions === 'function'
          ? host.requestOptions('POST', {})
          : { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' };
        const res = await callApi('/labs/restore-prebuild', reqOpts);
        const count = computeRestoreCount(res);
        const hasBreakdown = res && (res.builtin_count != null || res.flagship_count != null || res.db_total != null);
        const detail = hasBreakdown
          ? ` (Builtin ${Number(res.builtin_count || 0)} + Flagship ${Number(res.flagship_count || 0)} + DB ${Number(res.db_total || 0)})`
          : '';
        status.textContent = `กู้คืนและยืนยัน Prebuild สำเร็จ (${count.toLocaleString('th-TH')} รายการ)${detail}`;
        host.window?.dispatchEvent?.(new Event('3pstem:data-changed'));
        host.StemStudyHome?.toast?.(status.textContent);
      } catch (err) {
        status.textContent = getMsg(err);
      } finally {
        restoreBtn.disabled = false;
      }
    });

    row.append(info, restoreBtn);
    bar.append(row, status);
    body.append(bar);
  }

  function actionCard({ title, description, icon, buttonLabel, onClick, primary = false, id = '' }) {
    const card = makeEl('div', 'admin-sheet-action');
    const text = makeEl('div', 'admin-sheet-action-text');
    text.append(makeEl('strong', '', title), makeEl('p', 'hint', description));
    const btn = makeEl('button', primary ? 'primary' : '');
    btn.type = 'button';
    if (id) btn.id = id;
    btn.innerHTML = `${iconSvg(icon, 15)}<span>${buttonLabel}</span>`;
    btn.addEventListener('click', () => {
      close();
      onClick();
    });
    card.append(text, btn);
    return card;
  }

  function renderImportTab(body, isAdmin) {
    const group = makeEl('div', 'admin-sheet-stack');
    const doc = host.document;

    group.append(makeEl('h3', 'admin-sheet-section-title', 'ชีทเรียนและโจทย์ของคุณ'));
    group.append(actionCard({
      title: 'อัปโหลดชีทเรียน / PDF',
      description: 'สกัดตำรา โน้ตลายมือ หรือสไลด์เป็น MathLaTeX พร้อมตรวจสอบต้นฉบับ',
      icon: 'upload',
      buttonLabel: 'อัปโหลดไฟล์',
      primary: true,
      id: 'admin-action-upload',
      onClick: () => doc.getElementById('add')?.click()
    }));
    group.append(actionCard({
      title: 'PDF Exam Arena',
      description: 'นำเข้าข้อสอบจากไฟล์ PDF พร้อมแยกข้อย่อยอัตโนมัติ',
      icon: 'book',
      buttonLabel: 'เปิด Arena',
      id: 'admin-action-arena',
      onClick: () => {
        if (host.StemStudyHome?.navigate) host.StemStudyHome.navigate('questions', {}, { subview: 'arena' });
        else if (host.StemStore?.actions) host.StemStore.actions.navigate('practice', { subview: 'arena' });
      }
    }));
    group.append(actionCard({
      title: 'สร้างและจัดการโจทย์',
      description: 'เปิดคลังโจทย์รายข้อเพื่อแก้ไข จัดหมวด หรือเพิ่มข้อใหม่',
      icon: 'pen',
      buttonLabel: 'จัดการโจทย์',
      id: 'admin-action-bank',
      onClick: () => {
        if (host.StemStudyHome?.navigate) host.StemStudyHome.navigate('questions', {}, { subview: 'bank' });
        else if (host.StemStore?.actions) host.StemStore.actions.navigate('practice', { subview: 'bank' });
      }
    }));
    group.append(actionCard({
      title: 'ศูนย์นำเข้าข้อมูล (CSV / JSONL / Bulk)',
      description: 'นำเข้าโจทย์หรือแผนภาพหลายรายการพร้อมตรวจสอบ LaTeX',
      icon: 'layers',
      buttonLabel: 'เปิดศูนย์นำเข้า',
      id: 'admin-action-import',
      onClick: () => {
        if (typeof host.openImportCenter === 'function') host.openImportCenter();
        else doc.getElementById('hub-import')?.click();
      }
    }));

    if (isAdmin) {
      group.append(makeEl('h3', 'admin-sheet-section-title', 'เครื่องมือผู้ดูแลระบบ'));
      group.append(actionCard({
        title: 'สร้าง Lab ด้วย External AI',
        description: 'สร้างพรอมต์สำหรับโมเดลภายนอกเพื่อออกแบบแผนภาพและ Sandbox Lab',
        icon: 'code',
        buttonLabel: 'เปิด Prompt Builder',
        id: 'admin-action-prompt',
        onClick: () => {
          if (typeof host.openPrompt === 'function') host.openPrompt();
          else doc.getElementById('hub-prompt')?.click();
        }
      }));
      group.append(actionCard({
        title: 'ซิงก์ Obsidian (iCloud 2-Way)',
        description: 'ตั้งค่า Problems Vault, Token และปลั๊กอินบน Mac',
        icon: 'externalLink',
        buttonLabel: 'ตั้งค่าซิงก์',
        id: 'admin-action-obsidian',
        onClick: () => {
          if (host.StemProblemsSync?.open) host.StemProblemsSync.open();
          else doc.getElementById('problems-sync-settings')?.click();
        }
      }));
    }

    body.append(group);
  }

  async function renderAiTab(body, isAdmin, signal) {
    const card = makeEl('section', 'admin-sheet-card');
    const summaryWrap = makeEl('div', 'admin-sheet-stack');
    summaryWrap.append(makeEl('p', 'hint', 'กำลังตรวจสอบสถานะ 4-Key AI Engine...'));
    card.append(summaryWrap);
    body.append(card);

    try {
      const data = await callApi('/ai', signal ? { signal } : undefined);
      if (signal?.aborted) return;
      const used = Number(data?.budget?.used || 0);
      const cap = Number(data?.budget?.monthly_cap || 0);
      const reserved = Number(data?.budget?.reserved || 0);
      const meta = host.StemStore?.meta || { readyKeys: null, totalKeys: 4 };
      const readyLabel = meta.readyKeys === null || meta.readyKeys === undefined ? '—' : String(meta.readyKeys);
      const fmt = n => new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

      summaryWrap.replaceChildren();
      const kpiGrid = makeEl('div', 'admin-sheet-kpis');
      const kpi1 = makeEl('div', 'admin-sheet-kpi');
      kpi1.append(makeEl('span', 'hint', 'สถานะคีย์'), makeEl('strong', 'tabular-num', `${readyLabel}/${meta.totalKeys} พร้อมใช้`));
      const kpi2 = makeEl('div', 'admin-sheet-kpi');
      kpi2.append(makeEl('span', 'hint', 'งบเดือนนี้'), makeEl('strong', 'tabular-num', `฿${fmt(used)} / ฿${fmt(cap)}`));
      kpiGrid.append(kpi1, kpi2);
      summaryWrap.append(kpiGrid);

      if (reserved > 0) {
        summaryWrap.append(makeEl('p', 'hint tabular-num', `กันวงเงินไว้ ฿${fmt(reserved)} สำหรับคำขอที่รอสรุปยอด`));
      }

      if (isAdmin && data?.is_admin) {
        const btn = makeEl('button', 'primary');
        btn.type = 'button';
        btn.id = 'admin-open-engine-config';
        btn.innerHTML = `${iconSvg('cpu', 15)}<span>ตั้งค่าคีย์, โมเดล และทดสอบ Ping</span>`;
        btn.addEventListener('click', () => {
          close();
          if (typeof host.openEngine === 'function') host.openEngine();
          else host.document.getElementById('ai-settings')?.click();
        });
        summaryWrap.append(btn);
      } else {
        summaryWrap.append(makeEl('p', 'hint', 'มุมมองอ่านอย่างเดียวสำหรับผู้เรียน การตั้งค่า API Key สงวนไว้สำหรับผู้ดูแลระบบ'));
      }
    } catch (err) {
      if (signal?.aborted) return;
      summaryWrap.replaceChildren(makeEl('p', 'hint', getMsg(err)));
    }
  }

  function renderBody(body, isAdmin) {
    activeAbort?.abort?.();
    activeAbort = typeof AbortController === 'function' ? new AbortController() : null;
    const signal = activeAbort?.signal;
    body.replaceChildren();

    if (activeTab === 'lab-queue' && isAdmin) {
      const mount = makeEl('div', 'admin-sheet-mount');
      body.append(mount);
      if (host.StemLabQueue?.render) {
        host.StemLabQueue.render(mount, {
          target: host.__stemTarget || host.state?.target || {},
          api: host.api,
          requestOptions: host.requestOptions,
          message: host.message,
          taxonomy: host.StemStore?.state?.taxonomy || host.state?.taxonomy,
          openImport: typeof host.openImport === 'function' ? host.openImport : undefined,
          openPrompt: typeof host.openPrompt === 'function' ? host.openPrompt : undefined,
          onLaunchQuestion: q => {
            close();
            if (typeof host.launchSingleQuestion === 'function') host.launchSingleQuestion(q, { fromLabQueue: true, forceSplit: true });
          },
          onRefresh: () => {
            if (typeof host.refreshDashboard === 'function') host.refreshDashboard().catch(() => {});
          }
        }).catch(err => {
          mount.replaceChildren(makeEl('p', 'hint', getMsg(err)));
        });
      } else {
        mount.append(makeEl('p', 'hint', 'ไม่พบโมดูลคิวสร้าง Lab'));
      }
      return;
    }

    if (activeTab === 'lab-manager' && isAdmin) {
      renderRestoreBar(body, true);
      const mount = makeEl('div', 'admin-sheet-mount');
      body.append(mount);
      if (host.StemLabManager?.render) {
        host.StemLabManager.render(mount, signal);
      } else {
        mount.append(makeEl('p', 'hint', 'ไม่พบโมดูลจัดการ Lab'));
      }
      return;
    }

    if (activeTab === 'ai') {
      renderAiTab(body, isAdmin, signal);
      return;
    }

    renderImportTab(body, isAdmin);
  }

  function paint() {
    const { sheet } = ensureShell();
    const isAdmin = getIsAdmin();
    activeTab = resolveTab(activeTab, isAdmin);
    const visibleTabs = getVisibleTabs(isAdmin);

    const header = makeEl('header', 'admin-sheet-head');
    const titleWrap = makeEl('div', 'admin-sheet-title-wrap');
    titleWrap.append(
      makeEl('h2', '', isAdmin ? 'ศูนย์จัดการระบบและสื่อ' : 'เครื่องมือและชีทเรียน'),
      makeEl('p', 'hint', isAdmin ? 'สิทธิ์ผู้ดูแลระบบ (Admin)' : 'โหมดผู้เรียน (Learner-safe)')
    );
    const closeBtn = makeEl('button', 'icon-btn');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'ปิดหน้าต่างจัดการ');
    closeBtn.innerHTML = iconSvg('x', 18);
    closeBtn.addEventListener('click', () => close());
    header.append(titleWrap, closeBtn);

    const tabBar = makeEl('nav', 'admin-sheet-tabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', 'หมวดหมู่การจัดการ');
    const body = makeEl('div', 'admin-sheet-body');

    for (const tab of visibleTabs) {
      const btn = makeEl('button', 'admin-sheet-tab');
      btn.type = 'button';
      btn.dataset.adminTab = tab.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(tab.id === activeTab));
      btn.innerHTML = `${iconSvg(tab.icon, 14)}<span>${tab.label}</span>`;
      btn.addEventListener('click', () => {
        activeTab = tab.id;
        for (const el of tabBar.querySelectorAll('[data-admin-tab]')) {
          el.setAttribute('aria-selected', String(el.dataset.adminTab === activeTab));
        }
        renderBody(body, isAdmin);
      });
      tabBar.append(btn);
    }

    sheet.replaceChildren(header, tabBar, body);
    renderBody(body, isAdmin);
  }

  function open(tab) {
    const { sheet, scrim } = ensureShell();
    const isAdmin = getIsAdmin();
    activeTab = resolveTab(tab || activeTab, isAdmin);
    if (!isOpen) lastTrigger = host.document.activeElement;
    isOpen = true;
    if (host.StemStore?.state) {
      host.StemStore.state.adminSheetOpen = true;
      host.StemStore.state.adminSheetTab = activeTab;
    }
    scrim.hidden = false;
    sheet.hidden = false;
    paint();
    const initialFocusTarget = sheet.querySelector?.('.admin-sheet-head button') || sheet.querySelector?.('[data-admin-tab]');
    if (initialFocusTarget?.focus) {
      try { initialFocusTarget.focus(); } catch {}
    }
    host.requestAnimationFrame?.(() => {
      scrim.classList.add('is-open');
      sheet.classList.add('is-open');
    });
    const utilBtn = host.document.getElementById('study-utility');
    utilBtn?.setAttribute('aria-expanded', 'true');
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    activeAbort?.abort?.();
    const doc = host.document;
    const sheet = doc.getElementById('admin-sheet');
    const scrim = doc.getElementById('admin-sheet-scrim');
    sheet?.classList.remove('is-open');
    scrim?.classList.remove('is-open');
    if (sheet) sheet.hidden = true;
    if (scrim) scrim.hidden = true;
    const utilBtn = doc.getElementById('study-utility');
    utilBtn?.setAttribute('aria-expanded', 'false');
    if (lastTrigger?.focus) {
      try { lastTrigger.focus(); } catch {}
    }
    if (host.StemStore?.state) {
      host.StemStore.state.adminSheetOpen = false;
    }
  }

  function toggle(tab) {
    if (isOpen && (!tab || tab === activeTab)) close();
    else open(tab);
  }

  return {
    TABS,
    getVisibleTabs,
    resolveTab,
    computeRestoreCount,
    open,
    close,
    toggle,
    isOpen: () => isOpen
  };
});
