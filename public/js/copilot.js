(function (host) {
  function mountDocked(container, store, opts = {}) {
    const deps = opts.deps || opts;
    const target = opts.target || opts.context?.target || {};
    return host.StemChatStudio.mountCompact(container, {
      ...deps,
      initialChapterId: target.chapter_id || opts.chapter_id || '',
      questionId: opts.questionId || target.question_id,
      initialPrompt: opts.initialPrompt || opts.prefillPrompt || '',
      contextLabel: opts.label || opts.context?.label || '',
      onStartPractice: deps.onStartPractice || host.__startStemPractice,
      onNavigate: deps.onNavigate || ((...args) => host.StemStudyHome?.navigate?.(...args))
    });
  }

  function mountSlideOver(store, deps) {
    const drawer = document.getElementById('copilot-drawer');
    const mount = drawer.querySelector('.copilot-orchestrator-host');
    let target = {}, label = '', current, trigger;
    function close() {
      if (drawer.hidden) return;
      drawer.classList.remove('is-open');
      drawer.hidden = true;
      current?.unmount();
      current = null;
      trigger?.focus();
    }
    drawer.querySelector('#copilot-close').addEventListener('click', close);
    drawer.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    return {
      open() {
        if (!drawer.hidden) return;
        trigger = document.activeElement;
        drawer.hidden = false;
        drawer.classList.add('is-open');
        current = mountDocked(mount, store, { ...deps, target, label });
        mount.querySelector('textarea')?.focus();
      },
      close,
      toggle() { drawer.hidden ? this.open() : close(); },
      setContext(next = {}, nextLabel = '') {
        const changed = label !== nextLabel || JSON.stringify(target) !== JSON.stringify(next);
        target = { ...next };
        label = nextLabel;
        if (changed && !drawer.hidden) {
          current?.unmount();
          current = mountDocked(mount, store, { ...deps, target, label });
        }
      }
    };
  }
  host.StemCopilot = { mountDocked, mountSlideOver };
})(window);
