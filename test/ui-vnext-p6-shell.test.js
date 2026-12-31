'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const StemStore = require(path.join(ROOT, 'public/js/stem-store.js'));
const StemAdminSheet = require(path.join(ROOT, 'public/js/admin-sheet.js'));

function runImpeccableDetect(files, cwd) {
  const args = ['detect', '--no-advisory', ...files];
  try {
    return execFileSync('npx', ['--no-install', 'impeccable', ...args], { cwd, encoding: 'utf8' });
  } catch (err) {
    const npxRoot = path.join(os.homedir(), '.npm', '_npx');
    if (fs.existsSync(npxRoot)) {
      for (const dir of fs.readdirSync(npxRoot)) {
        const bin = path.join(npxRoot, dir, 'node_modules', '.bin', 'impeccable');
        if (fs.existsSync(bin)) {
          return execFileSync(bin, args, { cwd, encoding: 'utf8' });
        }
      }
    }
    throw err;
  }
}

test('P6-2: 4-Workspace IA, nexus-noggon removal, masthead actions, Admin Sheet shell & Phase 6.1 scripts preserved', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');

  // 4-Workspace IA inside <nav id="sections">
  const navMatch = html.match(/<nav id="sections"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(navMatch, 'index.html must contain <nav id="sections">');
  const nav = navMatch[1];
  const links = Array.from(nav.matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g), m => ({ attrs: m[1], text: m[2].trim() }));
  assert.deepEqual(links.map(l => l.text), ['ศูนย์เรียนรู้', 'ฝึกโจทย์', 'Lab Studio', 'แผนที่ความรู้']);
  assert.match(nav, /href="\/\?workspace=learn"\s+data-workspace="learn"\s+data-view="overview"/);
  assert.match(nav, /href="\/\?workspace=practice"\s+data-workspace="practice"\s+data-view="questions"/);
  assert.match(nav, /href="\/\?workspace=labs"\s+data-workspace="labs"\s+data-view="lab"/);
  assert.match(nav, /href="\/\?workspace=graph"\s+data-workspace="graph"\s+data-view="chapters"/);

  // Masthead actions
  assert.match(html, /id="ai-key-pill"[^>]*>4-Key \(—\/4\)</);
  assert.match(html, /id="copilot-toggle"[^>]*aria-controls="copilot-drawer"[^>]*aria-expanded="false"/);
  assert.match(html, /id="cmd-palette-trigger"[^>]*>[\s\S]*?⌘K/);
  assert.match(html, /id="theme"[^>]*aria-label="สลับธีมสว่างหรือมืด"/);
  assert.match(html, /id="study-utility"[^>]*aria-expanded="false"[^>]*aria-controls="admin-sheet"/);

  // Ensure no duplicate id="copilot-toggle"
  assert.equal((html.match(/id="copilot-toggle"/g) || []).length, 1, 'id="copilot-toggle" must be unique');

  // nexus-noggon.js removed globally
  assert.doesNotMatch(html, /nexus-noggon\.js/i, 'index.html must NOT load nexus-noggon.js');

  // Hidden connector panel & Admin Sheet landmarks
  assert.match(html, /id="study-manage-panel"[^>]*hidden[^>]*aria-hidden="true"/);
  for (const legacyId of ['add', 'study-pdf-import', 'study-bank', 'ai-settings', 'hub-prompt', 'study-lab-queue', 'study-lab-manager']) {
    assert.ok(html.includes(`id="${legacyId}"`), `index.html must retain legacy connector #${legacyId}`);
  }
  assert.match(html, /id="admin-sheet-scrim"[^>]*hidden/);
  assert.match(html, /id="admin-sheet"[^>]*role="dialog"[^>]*aria-modal="false"[^>]*hidden/);

  // New P6-2 scripts loaded before study-home.js & app.js
  const storePos = html.indexOf('/js/stem-store.js?v=vnext-p6');
  const sheetPos = html.indexOf('/js/admin-sheet.js?v=vnext-p6');
  const homePos = html.indexOf('/js/study-home.js?v=phase61');
  const appPos = html.indexOf('/app.js?v=phase61');
  assert.ok(storePos > 0 && sheetPos > storePos && homePos > sheetPos && appPos > homePos);

  // Phase 4A-6.1 scripts & ?v=phase61 cache-bust tags intact
  for (const asset of [
    '/app.css?v=phase61',
    '/css/motion.css?v=phase61',
    '/js/galaxy.js?v=phase61',
    '/js/ai-lab-studio.js?v=phase61',
    '/js/resource-studio.js?v=phase61',
    '/js/chat-studio.js?v=phase61',
    '/js/dashboard-view.js?v=phase61',
    '/js/bank-view.js?v=phase61',
    '/js/focus-runner.js?v=phase61',
    '/app.js?v=phase61',
    '/workbench.js?v=phase61',
    '/js/flagship-tools.js',
    '/js/motion-ux.js',
    '/js/command-palette.js',
    '/js/mastery-ui.js',
    '/js/english-audio-lab.js',
    '/js/dual-lab-viewer.js',
    '/js/zoomable-chart.js'
  ]) {
    assert.ok(html.includes(asset), `index.html must preserve ${asset}`);
  }
  assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/i);
});

test('P6-2: StemStore exposes { state, actions, meta, subscribe } and defaults readyKeys to null', () => {
  assert.ok(StemStore.state && StemStore.actions && StemStore.meta && typeof StemStore.subscribe === 'function');
  assert.deepEqual(StemStore.WORKSPACES, ['learn', 'practice', 'labs', 'graph']);
  assert.equal(StemStore.meta.readyKeys, null, 'readyKeys must default to null so pill shows 4-Key (—/4)');
  assert.equal(StemStore.meta.totalKeys, 4);
  assert.equal(StemStore.meta.isAdmin, false);

  for (const fn of ['init', 'navigate', 'refreshSummary', 'setScope', 'openCopilot', 'closeCopilot', 'toggleTheme', 'openAdminSheet']) {
    assert.equal(typeof StemStore.actions[fn], 'function', `StemStore.actions.${fn} must be a function`);
  }

  assert.equal(StemStore.deriveMeta({ ai_engine: { is_admin: true, total_keys: 4 } }).readyKeys, null);
  assert.equal(StemStore.deriveMeta({ ai_engine: { is_admin: true, ready_keys: 3, total_keys: 4 } }).readyKeys, 3);
  assert.equal(StemStore.deriveMeta({ ai_engine: { is_admin: true, ready_keys: 0, total_keys: 4 } }).readyKeys, 0);

  // Rolling deploy fallback uses /overview-stats
  const storeSrc = fs.readFileSync(path.join(ROOT, 'public/js/stem-store.js'), 'utf8');
  assert.match(storeSrc, /fetchJson\('\/overview-stats'\)/);
  assert.match(storeSrc, /fetchJson\(`\/summary\?scope=/);

  // Legacy URL resolution
  assert.deepEqual(StemStore.resolveLegacyUrl('?workspace=labs&chapter_id=physics.waves'), {
    workspace: 'labs',
    params: { chapter_id: 'physics.waves' }
  });
  assert.equal(StemStore.resolveLegacyUrl('?view=questions&question_id=12').workspace, 'practice');
  assert.equal(StemStore.resolveLegacyUrl('?view=lab-manager').params.open_admin, 'lab-manager');
});

test('P6-2: StemAdminSheet role-gates tabs, exposes isOpen(), and computes builtin_count + flagship_count + db_total', () => {
  assert.equal(typeof StemAdminSheet.isOpen, 'function');
  assert.equal(StemAdminSheet.isOpen(), false);

  const learnerTabs = StemAdminSheet.getVisibleTabs(false).map(t => t.id);
  assert.deepEqual(learnerTabs, ['import', 'ai'], 'Learners must NOT see admin-only tabs');
  assert.equal(StemAdminSheet.resolveTab('lab-queue', false), 'import');
  assert.equal(StemAdminSheet.resolveTab('lab-manager', false), 'import');

  const adminTabs = StemAdminSheet.getVisibleTabs(true).map(t => t.id);
  assert.deepEqual(adminTabs, ['lab-queue', 'lab-manager', 'import', 'ai']);

  assert.equal(StemAdminSheet.computeRestoreCount({ builtin_count: 10, flagship_count: 5, db_total: 23 }), 38);
  assert.equal(StemAdminSheet.computeRestoreCount({ verified: 42, builtin_count: 10 }), 42);

  const sheetSrc = fs.readFileSync(path.join(ROOT, 'public/js/admin-sheet.js'), 'utf8');
  assert.match(sheetSrc, /\/labs\/restore-prebuild/);
  assert.match(sheetSrc, /flagship_count/);
  assert.match(sheetSrc, /builtin_count/);
  assert.match(sheetSrc, /db_total/);
});

test('P6-2: study-home.js guards chapter auto-redirect when ?workspace= is present & workbench.js exposes openEngine', () => {
  const homeSrc = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  assert.match(homeSrc, /!params\.has\('view'\)\s*&&\s*!params\.has\('workspace'\)/);
  assert.match(homeSrc, /WORKSPACE_TO_VIEW/);
  assert.match(homeSrc, /if\s*\(view === 'lab-manager'\)\s*\{\s*view = 'lab';\s*filters\.tab = 'studio';/);
  assert.doesNotMatch(homeSrc, /if\s*\(view === 'lab-manager'\)[\s\S]{0,160}filters\.tab = 'manage'/);
  assert.doesNotMatch(homeSrc, /\['copilot-toggle',/);

  const appSrc = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(appSrc, /\$\('copilot-close'\)\?\.addEventListener\('click'/);
  assert.match(appSrc, /if\s*\(p\.open_admin && window\.StemAdminSheet\?\.open\)/);

  const sheetSrc = fs.readFileSync(path.join(ROOT, 'public/js/admin-sheet.js'), 'utf8');
  assert.match(sheetSrc, /initialFocusTarget/);

  const wbSrc = fs.readFileSync(path.join(ROOT, 'public/workbench.js'), 'utf8');
  assert.match(wbSrc, /window\.openEngine\s*=\s*openEngine/);
  assert.match(wbSrc, /window\.engineInfo\s*=\s*engineInfo/);
  assert.match(wbSrc, /4-Key \(\$\{label\}\)/);
});

test('P6-2: CSS enforces nexus-noggon suppression, dual theme tokens, z-index layering, mobile reflow & 0 impeccable anti-patterns', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');

  // Global nexus-noggon suppression
  assert.match(css, /#nexus-noggon-root,[\s\S]*?nexus-noggon,[\s\S]*?\.nexus-noggon-dock,[\s\S]*?\[id\^="nexus-noggon"\][\s\S]*?display:\s*none\s*!important;[\s\S]*?visibility:\s*hidden\s*!important;[\s\S]*?pointer-events:\s*none\s*!important;/);

  // Dark Academic Studio & Warm Paper Light tokens
  for (const token of [
    '--canvas: #0f1218', '--surface: #151923', '--raised: #1d2230',
    '--text: #eef1f6', '--secondary: #a4acb9', '--muted: #838c9e',
    '--accent: #2dd4bf', '--accent-ink: #061513',
    '--canvas: #f7f4ee', '--surface: #fdfbf7', '--raised: #f1ece2',
    '--text: #1e1a15', '--secondary: #5a5247', '--muted: #6d6458',
    '--accent: #0f766e', '--accent-ink: #fdfbf7'
  ]) {
    assert.ok(css.includes(token), `app.css missing dual-theme token: ${token}`);
  }

  // Admin sheet z-index layering (scrim 78, sheet 80 above fullscreen copilot 75, toast 85 above sheet)
  assert.match(css, /\.admin-sheet-scrim\s*\{[\s\S]*?z-index:\s*78;/);
  assert.match(css, /\.admin-sheet\s*\{[\s\S]*?z-index:\s*80;/);
  assert.match(css, /\.study-toast\s*\{[^}]*z-index:\s*85;/);

  // Cream theme AA contrast overrides (> 6:1) for tinted pill & active tab
  assert.match(css, /:root\[data-theme="cream"\]\s+\.copilot-pill\s*\{[\s\S]*?background:\s*color-mix\(in srgb,\s*var\(--accent\)\s*9%,\s*var\(--surface\)\);[\s\S]*?color:\s*#0b5f58;/);
  assert.match(css, /:root\[data-theme="cream"\]\s+\.admin-sheet-tab\[aria-selected="true"\]\s*\{[\s\S]*?color:\s*#0b5f58;[\s\S]*?background:\s*color-mix\(in srgb,\s*var\(--accent\)\s*9%,\s*var\(--surface\)\);/);

  // Duplicate chapter-head hidden on overview, lab, graph
  assert.match(css, /body\.is-overview\s+\.chapter-head[\s\S]*?body\.is-lab-page\s+\.chapter-head[\s\S]*?body\.is-graph-page\s+\.chapter-head[\s\S]*?display:\s*none;/);

  // Mobile <= 560px masthead reflow
  assert.match(css, /@media\s*\(max-width:\s*560px\)[\s\S]*?#theme\s+span\s*\{\s*display:\s*none;/);
  assert.match(css, /@media\s*\(max-width:\s*560px\)[\s\S]*?\.study-nav\s*\{[\s\S]*?order:\s*3;/);

  // No transition: all and no Plus Jakarta Sans
  assert.doesNotMatch(css, /transition\s*:\s*all\b/i);
  assert.doesNotMatch(css, /Plus Jakarta Sans/i);

  // impeccable detect = 0 anti-patterns across all P6-2 touched files
  const out = runImpeccableDetect([
    'public/index.html',
    'public/app.css',
    'public/js/stem-store.js',
    'public/js/admin-sheet.js',
    'public/js/study-home.js',
    'public/app.js',
    'public/workbench.js'
  ], ROOT);
  assert.doesNotMatch(out, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${out}`);
});
