/* Live-Synced Question Bank Header & Clean Zone Tabs (/bank) — Zero innerHTML, Zero Hardcoded Counts */
(function (host) {
  'use strict';

  function el(tag, cls = '', text = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function mountShell(container, { activeSubView = 'sets', api, onSelectSubView } = {}) {
    const header = el('section', 'bank-live-header');
    const kpiGrid = el('div', 'bank-kpi-strip bank-kpi-grid');

    const kpiDefs = [
      ['bank_total', 'คลังโจทย์ฝึก (Promoted)'],
      ['archive_total', 'คลังโจทย์กลาง EN'],
      ['exam_sets_count', 'ชุดข้อสอบ 3PMock'],
      ['lab_queue_ready', 'โจทย์พร้อม Lab']
    ];
    const kpiNodes = {};
    for (const [key, label] of kpiDefs) {
      const card = el('article', 'bank-kpi bank-kpi-card');
      card.append(el('span', 'bank-kpi-label', label));
      // Guardrail (d): wait for live API count, NEVER flash hardcoded placeholder numbers
      const val = el('strong', 'bank-kpi-value tabular-num', '—');
      val.dataset.bankKpi = key;
      card.append(val);
      kpiGrid.append(card);
      kpiNodes[key] = val;
    }

    const tabs = el('nav', 'lab-switcher-bar bank-zone-tabs');
    tabs.setAttribute('aria-label', 'มุมมองคลังโจทย์');
    const tabDefs = [
      ['sets', 'ชุดข้อสอบ 3PMock'],
      ['bank', 'คลังโจทย์ฝึก'],
      ['archive', 'คลังโจทย์กลาง EN'],
      ['freehand', 'โจทย์แสดงวิธีทำ'],
      ['errors', 'ซ่อมข้อผิดพลาด']
    ];
    const tabBtns = {};
    for (const [view, label] of tabDefs) {
      const b = el('button', 'chip-btn', label);
      b.type = 'button';
      b.dataset.bankZone = view;
      b.setAttribute('aria-pressed', String(activeSubView === view));
      b.addEventListener('click', () => onSelectSubView?.(view));
      tabs.append(b);
      tabBtns[view] = b;
    }

    header.append(kpiGrid, tabs);
    const subHost = el('div', 'bank-sub-host');
    container.append(header, subHost);
    host.StemMotionUX?.bindSlidingIndicator?.(tabs, 'button');

    async function refreshStats() {
      if (!header.isConnected || typeof api !== 'function') return;
      try {
        const stats = await api('/overview-stats');
        if (!header.isConnected || !stats?.ok) return;
        for (const [key] of kpiDefs) {
          const targetEl = kpiNodes[key];
          const num = Number(stats[key] || 0);
          if (host.StemMotionUX?.animateDigitReel) {
            host.StemMotionUX.animateDigitReel(targetEl, num);
          } else {
            targetEl.textContent = num.toLocaleString('th-TH');
          }
        }
        if (tabBtns.archive && Number(stats.archive_total) > 0) {
          tabBtns.archive.textContent = `คลังโจทย์กลาง EN (${Number(stats.archive_total).toLocaleString('th-TH')})`;
        }
        if (tabBtns.errors && Number(stats.error_open_count) > 0) {
          tabBtns.errors.textContent = `ซ่อมข้อผิดพลาด (${Number(stats.error_open_count).toLocaleString('th-TH')})`;
        }
      } catch {}
    }

    const onChange = () => {
      if (!header.isConnected) {
        host.removeEventListener('3pstem:stats-changed', onChange);
        host.removeEventListener('3pstem:lab-queue-changed', onChange);
        return;
      }
      refreshStats();
    };
    host.addEventListener('3pstem:stats-changed', onChange);
    host.addEventListener('3pstem:lab-queue-changed', onChange);
    refreshStats();

    return { header, subHost, refreshStats };
  }

  host.StemBankView = { mountShell };
})(typeof globalThis !== 'undefined' ? globalThis : window);
