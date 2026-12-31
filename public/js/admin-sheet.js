/* Full-page question and Lab management workspace. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.StemAdminSheet = factory(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (host) {
  const TABS = [
    { id: 'questions', label: 'จัดการโจทย์รายข้อ', adminOnly: false },
    { id: 'lab-queue', label: 'คิวสร้าง Lab (Potential)', adminOnly: true },
    { id: 'lab-manager', label: 'จัดการ Prebuild & Lab', adminOnly: true },
    { id: 'ai', label: 'ตั้งค่า 4-Key', adminOnly: false }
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
    const bar = makeEl('section', 'qw-restore');
    const row = makeEl('div', 'qw-restore-row');
    const info = makeEl('div', 'qw-restore-info');
    info.append(
      makeEl('h3', '', 'Prebuild Lab Library'),
      makeEl('p', 'hint', 'ตรวจสอบและกู้คืนห้องทดลองมาตรฐาน (Prebuild) ทั้งหมดกลับสู่สถานะพร้อมใช้งาน')
    );
    const restoreBtn = makeEl('button', 'primary');
    restoreBtn.type = 'button';
    restoreBtn.id = 'admin-restore-prebuild';
    restoreBtn.innerHTML = `${iconSvg('rotateCcw', 15)}<span>กู้คืน Prebuild</span>`;
    const status = makeEl('p', 'hint qw-restore-status');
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

  async function render(container, { tab, signal, questionId } = {}) {
    const root = makeEl('div', 'qw-manager');
    const tabs = makeEl('nav', 'qw-tabs');
    tabs.setAttribute('aria-label', 'หมวดหมู่การจัดการ');
    const body = makeEl('div', 'qw-manager-body');
    root.append(tabs, body);
    container.replaceChildren(root);

    const data = await callApi('/ai', { signal });
    if (signal?.aborted) return;
    const isAdmin = Boolean(data.is_admin);
    const activeTab = resolveTab(tab === 'import' ? 'questions' : tab, isAdmin);
    for (const item of getVisibleTabs(isAdmin)) {
      const link = makeEl('a', '', item.label);
      link.href = '/?workspace=manage&tab=' + item.id;
      if (item.id === activeTab) link.setAttribute('aria-current', 'page');
      link.addEventListener('click', event => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(item.id);
      });
      tabs.append(link);
    }
    if (activeTab === 'questions') {
      const utilities = makeEl('details', 'qw-utilities');
      utilities.open = tab === 'import';
      utilities.append(makeEl('summary', '', 'นำเข้าและเพิ่มโจทย์'));
      const tools = makeEl('div', 'tools');
      const actions = [
        ['อัปโหลดชีทเรียน', () => host.document.getElementById('add').click()],
        ['นำเข้าโจทย์จาก PDF', () => host.StemStudyHome.navigate('questions', {}, { subview: 'arena' })],
        ['นำเข้าข้อมูล', () => host.openImportCenter()],
        ...(isAdmin ? [['เพิ่มโจทย์', () => host.openCreate()]] : [])
      ];
      for (const [label, action] of actions) {
        const button = makeEl('button', '', label);
        button.type = 'button';
        button.addEventListener('click', action);
        tools.append(button);
      }
      utilities.append(tools);
      body.append(utilities);
      await host.StemQuestionWorkspaces.render(body, { signal, questionId, isAdmin });
    } else if (activeTab === 'lab-queue') {
      await host.StemLabQueue.render(body, {
        api: host.api, requestOptions: host.requestOptions, message: host.message,
        target: host.__stemTarget, taxonomy: host.StemStore.state.taxonomy,
        openImport: host.openImport, openPrompt: host.openPrompt,
        onLaunchQuestion: q => host.launchSingleQuestion(q, {
          fromLabQueue: true, forceSplit: true, returnTo: () => open('lab-queue')
        }),
        onRefresh: () => host.refreshDashboard().catch(() => {})
      });
    } else if (activeTab === 'lab-manager') {
      renderRestoreBar(body, true);
      const mount = makeEl('div', 'qw-manager-labs');
      body.append(mount);
      host.StemLabManager.render(mount, signal);
    } else {
      await host.openEngine(body, signal);
    }
  }

  function open(tab) {
    host.StemStore.actions.navigate('manage', { tab });
  }

  return { TABS, getVisibleTabs, resolveTab, computeRestoreCount, render, open };
});
