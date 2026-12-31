/* vNext Lifted State Store: StemStore (zero-build Vanilla JS) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.StemStore = factory(root);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (host) {
  const WORKSPACES = ['learn', 'lab-questions', 'practice', 'labs', 'chat', 'graph', 'manage'];
  const WORKSPACE_TO_TAB = {
    learn: 'overview',
    'lab-questions': 'lab-questions',
    chat: 'chat',
    manage: 'manage',
    practice: 'questions',
    labs: 'lab',
    graph: 'chapters'
  };
  const THEME_KEY = '3pstem-theme';
  const SUMMARY_CACHE_PREFIX = '3pstem:summary:vnext:';
  const SUMMARY_CACHE_TTL_MS = 5 * 60 * 1000;

  function normalizeTheme(value) {
    if (value === 'cream' || value === 'oneclick' || value === 'light') return 'cream';
    return 'dark';
  }

  function normalizeWorkspace(value) {
    return WORKSPACES.includes(value) ? value : 'learn';
  }

  function parseSearchToObject(search) {
    if (search instanceof URLSearchParams) {
      const obj = {};
      for (const [k, v] of search.entries()) obj[k] = v;
      return obj;
    }
    const raw = typeof search === 'string' ? search : (host.location?.search || '');
    const cleaned = raw.startsWith('?') ? raw.slice(1) : raw;
    const sp = new URLSearchParams(cleaned);
    const obj = {};
    for (const [k, v] of sp.entries()) obj[k] = v;
    return obj;
  }

  function resolveLegacyUrl(search) {
    const raw = parseSearchToObject(search);
    const params = { ...raw };
    const directWorkspace = params.workspace;
    const legacyView = params.view;
    delete params.workspace;
    delete params.view;

    if (directWorkspace && WORKSPACES.includes(directWorkspace)) {
      return { workspace: directWorkspace, params };
    }

    switch (legacyView) {
      case 'overview':
      case '':
      case undefined: {
        if (/^\d+$/.test(params.question_id || '') && Number.isSafeInteger(Number(params.question_id)) && Number(params.question_id) > 0) {
          return { workspace: 'practice', params };
        }
        return { workspace: 'learn', params };
      }
      case 'chapters':
        return {
          workspace: 'graph',
          params: { ...params, expand_subject: params.subject_id || '' }
        };
      case 'chapter':
        return { workspace: 'learn', params };
      case 'notes':
        return {
          workspace: 'learn',
          params: { ...params, open_notes: '1' }
        };
      case 'questions':
        return { workspace: 'practice', params };
      case 'lab':
        return { workspace: 'labs', params };
      case 'lab-manager':
        return {
          workspace: 'manage',
          params: { ...params, tab: 'lab-manager' }
        };
      default:
        return { workspace: 'learn', params };
    }
  }

  function parseOptionalCount(value, max) {
    if (value === null || value === undefined || value === '') return null;
    const num = Number(value);
    if (!Number.isFinite(num)) return null;
    return Math.max(0, Math.min(max, Math.floor(num)));
  }

  function deriveMeta(summary) {
    const ai = summary?.ai_engine || null;
    const totalKeys = Math.max(1, Number(ai?.total_keys ?? ai?.totalKeys ?? 4) || 4);
    let readyKeys = null;

    if (ai) {
      const explicit = parseOptionalCount(ai.ready_keys ?? ai.readyKeys, totalKeys);
      if (explicit !== null) {
        readyKeys = explicit;
      } else if (Array.isArray(ai.health)) {
        readyKeys = Math.max(0, Math.min(totalKeys, ai.health.filter(item => Boolean(item?.configured)).length));
      } else if (Array.isArray(ai.slots)) {
        readyKeys = Math.max(0, Math.min(totalKeys, ai.slots.filter(item => Boolean(item?.configured || item?.ready)).length));
      } else {
        const cfg = parseOptionalCount(ai.configured_slots, totalKeys);
        if (cfg !== null) readyKeys = cfg;
      }
    }

    return {
      isAdmin: Boolean(ai?.is_admin),
      readyKeys,
      totalKeys,
      version: String(summary?.version || '3.6.0')
    };
  }

  function readStorage(storage, key) {
    try { return storage?.getItem?.(key) ?? null; } catch { return null; }
  }
  function writeStorage(storage, key, value) {
    try { storage?.setItem?.(key, value); } catch {}
  }

  function readSummaryCache(scope) {
    const raw = readStorage(host.sessionStorage, SUMMARY_CACHE_PREFIX + scope);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed?.summary || !Number.isFinite(parsed.ts)) return null;
      if (Date.now() - parsed.ts > SUMMARY_CACHE_TTL_MS) return null;
      return parsed.summary;
    } catch {
      return null;
    }
  }

  function writeSummaryCache(scope, summary) {
    if (!summary) return;
    try {
      writeStorage(host.sessionStorage, SUMMARY_CACHE_PREFIX + scope, JSON.stringify({ ts: Date.now(), summary }));
    } catch {}
  }

  const state = {
    summary: null,
    chatStatus: null,
    taxonomy: null,
    route: { workspace: 'learn', params: {} },
    scope: 'stem',
    copilot: { open: false, fullscreen: false, context: {} },
    theme: 'dark',
    loading: false,
    error: ''
  };

  let meta = deriveMeta(null);
  const listeners = new Set();
  let inflightSummary = null;
  let initialized = false;
  let statusRequest = null;

  function notify() {
    const summaryMeta = deriveMeta(state.summary);
    meta = {
      ...summaryMeta,
      readyKeys: parseOptionalCount(state.chatStatus?.own_keys_count, 4) ?? summaryMeta.readyKeys
    };
    for (const fn of [...listeners]) {
      try { fn(state, meta); } catch {}
    }
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  async function fetchJson(route, opts) {
    const fetchFn = host.fetch;
    if (typeof fetchFn !== 'function') throw new Error('FETCH_UNAVAILABLE');
    const res = await fetchFn('/bff' + route, opts);
    if (res.status === 401) {
      if (host.location?.assign) host.location.assign('/auth/login');
      throw new Error('LOGIN_REQUIRED');
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw Object.assign(new Error(data.error || 'HTTP_' + res.status), { httpStatus: res.status, data });
    }
    return res.json();
  }

  async function synthesizeSummary(scope) {
    const [overviewStats, taxonomy, graph, recommended, aiInfo] = await Promise.all([
      fetchJson('/overview-stats').catch(() => null),
      fetchJson(`/taxonomy?source_pool=curated&scope=${encodeURIComponent(scope)}`).catch(() => null),
      fetchJson(`/hub/graph?local=1&scope=${encodeURIComponent(scope)}&source_pool=curated`).catch(() => null),
      fetchJson('/sets/recommended?source_pool=curated').catch(() => null),
      fetchJson('/ai').catch(() => null)
    ]);

    const subjects = (taxonomy?.subjects || []).map(sub => {
      const graphSub = (graph?.subjects || graph?.graph?.subjects || []).find(g => (g.canonical_subject || g.id) === sub.id);
      return {
        id: sub.id,
        name_th: sub.name_th,
        name_en: sub.name_en,
        color: sub.color,
        chapter_count: (sub.chapters || []).length,
        question_count: Number(graphSub?.question_count ?? graphSub?.questions ?? sub.question_count ?? 0),
        diagram_count: Number(graphSub?.diagrams ?? sub.diagram_count ?? 0),
        solved: Number(graph?.solvedBySub?.[sub.id] ?? graphSub?.solved ?? 0)
      };
    });

    const parsedReady = parseOptionalCount(aiInfo?.ready_keys ?? aiInfo?.readyKeys, 4);
    const aiEngine = {
      is_admin: Boolean(aiInfo?.is_admin),
      budget: aiInfo?.budget || null,
      ready_keys: parsedReady,
      total_keys: 4
    };

    if (aiInfo?.is_admin && parsedReady === null) {
      const fullAi = await fetchJson('/ai?health=1').catch(() => null);
      if (Array.isArray(fullAi?.health)) {
        aiEngine.health = fullAi.health;
        aiEngine.ready_keys = fullAi.health.filter(h => Boolean(h?.configured)).length;
      }
    }

    if (taxonomy) state.taxonomy = taxonomy;

    return {
      version: '3.6.0',
      scope,
      synthesized: true,
      overview_stats: overviewStats,
      subjects,
      recommended_sets: recommended?.collection_packs || [],
      ai_engine: aiEngine
    };
  }

  function applyThemeDom(theme) {
    const next = normalizeTheme(theme);
    state.theme = next;
    if (host.document?.documentElement) {
      host.document.documentElement.dataset.theme = next;
    }
    writeStorage(host.localStorage, THEME_KEY, next);
    if (typeof host.dispatchEvent === 'function' && typeof host.CustomEvent === 'function') {
      host.dispatchEvent(new host.CustomEvent('3pstem:theme-change', { detail: { theme: next } }));
    }
  }

  const actions = {
    resolveLegacyUrl,

    async init() {
      actions.refreshChatStatus().catch(() => {});
      const savedTheme = readStorage(host.localStorage, THEME_KEY);
      applyThemeDom(savedTheme || 'dark');

      const resolved = resolveLegacyUrl(host.location?.search || '');
      state.route = resolved;

      const cached = readSummaryCache(state.scope);
      if (cached) {
        state.summary = cached;
        notify();
        actions.refreshSummary().catch(() => {});
        initialized = true;
        return state;
      }

      if (!initialized) {
        initialized = true;
        await actions.refreshSummary().catch(() => {});
      }
      return state;
    },

    refreshChatStatus() {
      if (!statusRequest) {
        statusRequest = fetchJson('/chat/status').then(data => {
          state.chatStatus = data;
          notify();
          return data;
        }).finally(() => { statusRequest = null; });
      }
      return statusRequest;
    },

    async refreshSummary() {
      if (inflightSummary) return inflightSummary;
      state.loading = true;
      state.error = '';
      notify();
      const targetScope = state.scope;
      inflightSummary = (async () => {
        try {
          let data;
          try {
            data = await fetchJson(`/summary?scope=${encodeURIComponent(targetScope)}`);
          } catch (err) {
            if (err?.httpStatus === 404 || err?.httpStatus === 403 || err?.httpStatus === 501 || err?.httpStatus === 502 || err?.httpStatus === 503) {
              data = await synthesizeSummary(targetScope);
            } else {
              throw err;
            }
          }
          if (state.scope === targetScope) {
            state.summary = data;
            if (data?.taxonomy && !state.taxonomy) state.taxonomy = data.taxonomy;
            writeSummaryCache(targetScope, data);
          }
          state.error = '';
          return data;
        } catch (err) {
          state.error = err?.message || 'SUMMARY_LOAD_FAILED';
          // Graceful rolling-deploy fallback to /overview-stats + companion endpoints
          if (!state.summary) {
            try {
              const fallback = await synthesizeSummary(targetScope);
              state.summary = fallback;
              state.error = '';
              return fallback;
            } catch {}
          }
          return null;
        } finally {
          state.loading = false;
          inflightSummary = null;
          notify();
        }
      })();
      return inflightSummary;
    },

    async refreshTaxonomy(opts = {}) {
      const scope = opts?.scope || state.scope;
      const data = await fetchJson(`/taxonomy?source_pool=curated&scope=${encodeURIComponent(scope)}`);
      state.taxonomy = data;
      notify();
      return data;
    },

    setScope(nextScope) {
      const normalized = nextScope === 'all' ? 'all' : 'stem';
      if (state.scope === normalized) return;
      state.scope = normalized;
      notify();
      actions.refreshSummary().catch(() => {});
      actions.refreshTaxonomy({ scope: normalized }).catch(() => {});
    },

    navigate(workspace, params = {}, { replace = false } = {}) {
      const ws = normalizeWorkspace(workspace);
      const legacyTab = WORKSPACE_TO_TAB[ws] || 'overview';
      const cleanParams = {};
      for (const [k, v] of Object.entries(params || {})) {
        if (v !== undefined && v !== null && v !== '') cleanParams[k] = String(v);
      }
      state.route = { workspace: ws, params: cleanParams };

      if (host.history && host.location) {
        const sp = new URLSearchParams();
        sp.set('workspace', ws);
        for (const [k, v] of Object.entries(cleanParams)) {
          if (k !== 'workspace') sp.set(k, v);
        }
        const href = '/?' + sp.toString();
        if (href !== host.location.pathname + host.location.search) {
          if (replace) host.history.replaceState({ workspace: ws, params: cleanParams }, '', href);
          else host.history.pushState({ workspace: ws, params: cleanParams }, '', href);
        }
      }

      if (typeof host.dispatchEvent === 'function' && typeof host.CustomEvent === 'function') {
        host.dispatchEvent(new host.CustomEvent('3pstem:route-change', {
          detail: { workspace: ws, legacyTab, params: { ...cleanParams } }
        }));
      }
      notify();
    },

    setTheme(next) {
      applyThemeDom(next);
      notify();
    },

    toggleTheme() {
      const next = state.theme === 'dark' ? 'cream' : 'dark';
      applyThemeDom(next);
      notify();
    },

    openCopilot(context = null, opts = {}) {
      state.copilot = {
        open: true,
        fullscreen: opts.fullscreen !== undefined ? Boolean(opts.fullscreen) : state.copilot.fullscreen,
        context: context ? { ...context } : state.copilot.context
      };
      if (context?.target || context?.label) {
        host.__stemCopilot?.setContext?.(context.target || {}, context.label || '');
      }
      host.__stemCopilot?.open?.();
      notify();
    },

    closeCopilot() {
      state.copilot = { ...state.copilot, open: false, fullscreen: false };
      host.__stemCopilot?.close?.();
      notify();
    },

    toggleCopilot() {
      if (state.copilot.open) actions.closeCopilot();
      else actions.openCopilot();
    },

    setCopilotContext(ctx = {}) {
      state.copilot = { ...state.copilot, context: { ...ctx } };
      notify();
    },

    openAdminSheet(tab) {
      actions.navigate('manage', { tab });
    }
  };

  return {
    state,
    get meta() { return meta; },
    actions,
    subscribe,
    resolveLegacyUrl,
    deriveMeta,
    WORKSPACES,
    WORKSPACE_TO_TAB
  };
});
