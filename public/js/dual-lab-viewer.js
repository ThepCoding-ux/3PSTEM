(function (host) {
  'use strict';
  // Dual-Mode Lab Viewer: Workbench Lab <-> Solution Lab (Strict Anti-Spoiler + Step Scrubber)

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = String(text);
    return node;
  }

  function isReducedMotion() {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  function createDualLabState(labItem = {}) {
    const unlocked = Boolean(labItem.solution_unlocked);
    const steps = Array.isArray(labItem.solution_spec?.steps) ? labItem.solution_spec.steps : [];
    let mode = 'workbench';
    let stepIndex = 0;

    return {
      getMode: () => mode,
      isUnlocked: () => unlocked,
      getSteps: () => steps,
      getStepIndex: () => stepIndex,
      getCurrentStep: () => steps[stepIndex] || null,
      setMode(next) {
        if (next === 'solution' && !unlocked) return false;
        if (next !== 'workbench' && next !== 'solution') return false;
        mode = next;
        return true;
      },
      goToStep(idx) {
        if (!steps.length) return 0;
        stepIndex = Math.max(0, Math.min(steps.length - 1, Math.round(Number(idx) || 0)));
        return stepIndex;
      },
      nextStep() {
        if (!steps.length) return 0;
        stepIndex = (stepIndex + 1) % steps.length;
        return stepIndex;
      },
      prevStep() {
        if (!steps.length) return 0;
        stepIndex = (stepIndex - 1 + steps.length) % steps.length;
        return stepIndex;
      }
    };
  }

  function mount(container, labItem = {}, options = {}) {
    if (!container) return null;
    const state = createDualLabState(labItem);
    let activeSandbox = null;
    let playTimer = null;

    const root = el('section', '', 'dual-lab-shell');
    const modeBar = el('div', '', 'dual-lab-tabs');
    const wbBtn = el('button', 'Workbench Lab (สนามทดลองคิดโจทย์)', 'chip-btn');
    wbBtn.type = 'button';
    const solLabel = state.isUnlocked()
      ? 'Solution Lab (แอนิเมชันเฉลยทีละขั้น)'
      : 'Solution Lab (ล็อกจนกว่าจะส่งคำตอบ)';
    const solBtn = el('button', solLabel, 'chip-btn');
    solBtn.type = 'button';
    solBtn.disabled = !state.isUnlocked();
    modeBar.append(wbBtn, solBtn);

    const stageHost = el('div', '', 'dual-lab-stage');
    const scrubberHost = el('div', '', 'dual-lab-scrubber');
    root.append(modeBar, stageHost, scrubberHost);
    container.replaceChildren(root);

    function stopPlay() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
    }

    function disposeStage() {
      stopPlay();
      activeSandbox?.dispose?.();
      activeSandbox = null;
      stageHost.replaceChildren();
    }

    function renderStepBar() {
      scrubberHost.replaceChildren();
      const steps = state.getSteps();
      if (state.getMode() !== 'solution' || !steps.length) {
        scrubberHost.hidden = true;
        return;
      }
      scrubberHost.hidden = false;
      const idx = state.getStepIndex();
      const cur = state.getCurrentStep();

      const nav = el('div', '', 'tools');
      const prevB = el('button', 'ก่อนหน้า', 'btn-quiet'); prevB.type = 'button';
      const playB = el('button', playTimer ? 'หยุด' : 'เล่นอัตโนมัติ', 'btn-quiet'); playB.type = 'button';
      const nextB = el('button', 'ถัดไป', 'btn-quiet'); nextB.type = 'button';
      const countTag = el('span', `ขั้นตอนที่ ${idx + 1} / ${steps.length}`, 'pill-tag');

      prevB.addEventListener('click', () => { stopPlay(); state.prevStep(); renderStepBar(); });
      nextB.addEventListener('click', () => { stopPlay(); state.nextStep(); renderStepBar(); });
      playB.addEventListener('click', () => {
        if (playTimer) {
          stopPlay();
          renderStepBar();
          return;
        }
        const delay = isReducedMotion() ? 2800 : 1800;
        playTimer = setInterval(() => {
          if (document.hidden) return;
          state.nextStep();
          renderStepBar();
        }, delay);
        renderStepBar();
      });

      nav.append(prevB, playB, nextB, countTag);
      const card = el('div', '', 'callout');
      if (cur?.title) card.append(el('h4', cur.title));
      if (cur?.explanation_th) card.append(el('p', cur.explanation_th));
      if (cur?.formula) {
        const f = el('code', cur.formula, 'mono-input');
        card.append(f);
      }
      scrubberHost.append(nav, card);
    }

    function renderActiveMode() {
      disposeStage();
      const mode = state.getMode();
      wbBtn.setAttribute('aria-pressed', String(mode === 'workbench'));
      solBtn.setAttribute('aria-pressed', String(mode === 'solution'));

      const spec = mode === 'solution' ? (labItem.solution_spec || {}) : (labItem.workbench_spec || {});
      if (spec.html && host.StemSandbox?.mount) {
        activeSandbox = host.StemSandbox.mount(stageHost, {
          title: spec.title || labItem.title || 'Dual Lab',
          html: spec.html,
          libs: Array.isArray(spec.libs) ? spec.libs : [],
          height: Number(spec.height) || 460
        }, { inline: true });
      } else if (mode === 'solution' && state.getSteps().length) {
        stageHost.append(el('p', 'ใช้แถบควบคุมด้านล่างเพื่อดูคำอธิบายเฉลยทีละขั้น', 'hint'));
      } else {
        stageHost.append(el('p', mode === 'solution'
          ? 'ยังไม่มีข้อมูล Solution Lab สำหรับข้อนี้'
          : 'ยังไม่มีข้อมูล Workbench Lab สำหรับข้อนี้', 'hint'));
      }

      if (!state.isUnlocked() && labItem.has_solution_lab && options.showLockBanner !== false) {
        stageHost.append(el('p', 'Solution Lab ถูกซ่อนไว้เพื่อป้องกันการสปอยล์คำตอบ — จะปลดล็อกทันทีเมื่อคุณส่งคำตอบ', 'hint'));
      }
      renderStepBar();
    }

    wbBtn.addEventListener('click', () => {
      if (state.setMode('workbench')) renderActiveMode();
    });
    solBtn.addEventListener('click', () => {
      if (state.setMode('solution')) renderActiveMode();
    });

    if (options.initialMode === 'solution' && state.isUnlocked()) {
      state.setMode('solution');
    }
    renderActiveMode();

    return {
      dispose: disposeStage,
      destroy: disposeStage,
      setMode(next) {
        if (state.setMode(next)) {
          renderActiveMode();
          return true;
        }
        return false;
      },
      getState: () => ({ mode: state.getMode(), stepIndex: state.getStepIndex(), unlocked: state.isUnlocked() })
    };
  }

  const api = { createDualLabState, mount };
  host.StemDualLabViewer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
