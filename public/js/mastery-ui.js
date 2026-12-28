(function (host) {
  'use strict';

  const MODE_META = {
    LOW_FLOOR_WORKED: { label_th: 'ฝึกพื้นฐาน', tone: 'is-low' },
    HIGH_CEILING_FADED_QPOCER: { label_th: 'เริ่มคล่อง', tone: 'is-mid' },
    WIDE_WALLS_PF_CER: { label_th: 'ประยุกต์ได้', tone: 'is-high' },
    MASTERED_TRANSFER_FSRS: { label_th: 'ชำนาญ', tone: 'is-mastered' }
  };

  function formatMasteryBadge(entry) {
    if (!entry || entry.p_know === undefined || entry.p_know === null) {
      return { pct: null, mode: 'UNKNOWN', label_th: 'ยังไม่เริ่มฝึก', tone: 'is-empty' };
    }
    const rawP = Number(entry.p_know);
    const p = Number.isFinite(rawP) ? Math.max(0, Math.min(1, rawP)) : 0;
    const pct = Math.round(p * 100);
    const mode = String(entry.scaffolding_mode || '');
    const meta = MODE_META[mode] || (pct < 40
      ? MODE_META.LOW_FLOOR_WORKED
      : (pct < 70
        ? MODE_META.HIGH_CEILING_FADED_QPOCER
        : (pct < 90 ? MODE_META.WIDE_WALLS_PF_CER : MODE_META.MASTERED_TRANSFER_FSRS)));
    const resolvedMode = MODE_META[mode] ? mode : (pct < 40
      ? 'LOW_FLOOR_WORKED'
      : (pct < 70
        ? 'HIGH_CEILING_FADED_QPOCER'
        : (pct < 90 ? 'WIDE_WALLS_PF_CER' : 'MASTERED_TRANSFER_FSRS')));
    return { pct, mode: resolvedMode, label_th: meta.label_th, tone: meta.tone };
  }

  function buildChapterMasteryMap(items = [], taxonomy = null) {
    const map = new Map();
    const byTopic = new Map();
    for (const it of (Array.isArray(items) ? items : [])) {
      if (!it || !it.topic_id) continue;
      byTopic.set(String(it.topic_id), it);
    }
    if (!byTopic.size) return map;

    const subjects = Array.isArray(taxonomy?.subjects) ? taxonomy.subjects : [];
    for (const subj of subjects) {
      for (const ch of (subj.chapters || [])) {
        const direct = byTopic.get(String(ch.id));
        if (direct) {
          map.set(String(ch.id), formatMasteryBadge(direct));
          continue;
        }
        const subEntries = (ch.subtopics || [])
          .map(st => byTopic.get(String(st.id)))
          .filter(Boolean);
        if (subEntries.length) {
          const avgP = subEntries.reduce((s, e) => s + Number(e.p_know || 0), 0) / subEntries.length;
          map.set(String(ch.id), formatMasteryBadge({ p_know: avgP }));
        }
      }
    }
    for (const [tid, entry] of byTopic.entries()) {
      if (!map.has(tid)) map.set(tid, formatMasteryBadge(entry));
    }
    return map;
  }

  function renderMasteryMeter(entry, opts = {}) {
    const badge = (entry && typeof entry.label_th === 'string' && 'tone' in entry)
      ? entry
      : formatMasteryBadge(entry);
    const compact = Boolean(opts.compact);
    const wrap = document.createElement('span');
    wrap.className = 'bkt-meter ' + badge.tone + (compact ? ' is-compact' : '');
    wrap.setAttribute('title', badge.pct === null
      ? 'BKT Mastery: ยังไม่มีข้อมูล'
      : 'BKT Mastery: ' + badge.pct + '% (' + badge.label_th + ')');

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'bkt-ring');
    svg.setAttribute('aria-hidden', 'true');
    const bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', '12');
    bg.setAttribute('cy', '12');
    bg.setAttribute('r', '9');
    bg.setAttribute('class', 'bkt-ring-track');
    svg.appendChild(bg);
    if (badge.pct !== null) {
      const circ = 2 * Math.PI * 9;
      const targetOffset = (circ * (1 - badge.pct / 100)).toFixed(2);
      const fg = document.createElementNS(ns, 'circle');
      fg.setAttribute('cx', '12');
      fg.setAttribute('cy', '12');
      fg.setAttribute('r', '9');
      fg.setAttribute('class', 'bkt-ring-fill');
      fg.setAttribute('stroke-dasharray', circ.toFixed(2));
      const reduced = Boolean(host.StemMotionUX?.isReducedMotion?.());
      if (reduced || opts.animate === false) {
        fg.setAttribute('stroke-dashoffset', targetOffset);
      } else {
        fg.setAttribute('stroke-dashoffset', circ.toFixed(2));
        const raf = host.window?.requestAnimationFrame;
        if (typeof raf === 'function') {
          raf(() => {
            fg.setAttribute('stroke-dashoffset', targetOffset);
          });
        } else {
          fg.setAttribute('stroke-dashoffset', targetOffset);
        }
      }
      svg.appendChild(fg);
    }
    wrap.appendChild(svg);

    const text = document.createElement('span');
    text.className = 'bkt-meter-text';
    text.textContent = badge.pct === null
      ? (compact ? '-' : badge.label_th)
      : (compact ? badge.pct + '%' : badge.pct + '% ' + badge.label_th);
    wrap.appendChild(text);
    return wrap;
  }

  function createMicroRestController(opts = {}) {
    const focusSec = Math.max(60, Number(opts.focusSec) || 2100);
    const breakSec = Math.max(30, Number(opts.breakSec) || 300);
    const snoozeSec = Math.max(60, Number(opts.snoozeSec) || 600);
    const enabled = opts.enabled !== false;

    let elapsedFocus = 0;
    let nextThreshold = focusSec;
    let promptVisible = false;
    let onBreak = false;
    let breakRemaining = 0;
    let dismissed = false;

    function getState() {
      return {
        enabled,
        elapsedFocus,
        nextThreshold,
        promptVisible: enabled && !dismissed && promptVisible,
        onBreak: enabled && onBreak,
        breakRemaining,
        dismissed
      };
    }

    function tick(sec = 1) {
      if (!enabled || dismissed || onBreak) return getState();
      elapsedFocus += Math.max(0, Number(sec) || 0);
      if (elapsedFocus >= nextThreshold) {
        promptVisible = true;
      }
      return getState();
    }

    function startBreak() {
      if (!enabled) return getState();
      promptVisible = false;
      onBreak = true;
      breakRemaining = breakSec;
      return getState();
    }

    function tickBreak(sec = 1) {
      if (!enabled || !onBreak) return getState();
      breakRemaining = Math.max(0, breakRemaining - Math.max(0, Number(sec) || 0));
      if (breakRemaining === 0) {
        onBreak = false;
        nextThreshold = elapsedFocus + focusSec;
      }
      return getState();
    }

    function skipBreak() {
      onBreak = false;
      breakRemaining = 0;
      nextThreshold = elapsedFocus + focusSec;
      return getState();
    }

    function snooze() {
      promptVisible = false;
      nextThreshold = elapsedFocus + snoozeSec;
      return getState();
    }

    function dismiss() {
      promptVisible = false;
      dismissed = true;
      return getState();
    }

    function reset() {
      elapsedFocus = 0;
      nextThreshold = focusSec;
      promptVisible = false;
      onBreak = false;
      breakRemaining = 0;
      dismissed = false;
      return getState();
    }

    return { tick, startBreak, tickBreak, skipBreak, snooze, dismiss, reset, getState };
  }

  const api = {
    MODE_META,
    formatMasteryBadge,
    buildChapterMasteryMap,
    renderMasteryMeter,
    createMicroRestController
  };
  host.StemMasteryUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
