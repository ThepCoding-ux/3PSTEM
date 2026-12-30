'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const { createApp } = require('../server');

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

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

test('Test 5.1-1 (3PSTEM): Self-hosted @fontsource .woff2 routes return 200 immutable with zero external font CDN', async t => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  // Guardrail (a): production dependencies for Docker --omit=dev, no impeccable
  for (const fontPkg of ['@fontsource/anuphan', '@fontsource/noto-serif-thai', '@fontsource/jetbrains-mono']) {
    assert.ok(pkg.dependencies?.[fontPkg], `package.json dependencies missing ${fontPkg}`);
  }
  assert.equal(Boolean(pkg.dependencies?.impeccable || pkg.devDependencies?.impeccable), false, 'package.json must not include impeccable');

  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site' },
    fetchImpl: async (url) => {
      if (String(url).includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'u1', role: 'user' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response('{}', { status: 404 });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // Host CSP must have zero external Google Fonts domains while preserving 'self' data:
  const rootRes = await fetch(`${baseUrl}/`, { headers: { Authorization: 'Bearer tok123' } });
  const hostCsp = rootRes.headers.get('content-security-policy') || '';
  assert.doesNotMatch(hostCsp, /fonts\.googleapis\.com|fonts\.gstatic\.com/i, 'Host CSP should remove Google Fonts CDN');
  assert.match(hostCsp, /font-src 'self' data:/, 'Host CSP must allow self-hosted fonts');

  // Sandbox CSP isolation must remain strict
  const sbRes = await fetch(`${baseUrl}/widget-sandbox.html`);
  assert.match(sbRes.headers.get('content-security-policy') || '', /connect-src 'none'/);

  // Confirm SSO is active (unauthenticated / must not return 200) while /fonts/* and /sandbox-libs/tools/*?v=phase51 bypass SSO (no 302 login redirect)
  const unauthRoot = await fetch(`${baseUrl}/`, { redirect: 'manual' });
  assert.notEqual(unauthRoot.status, 200, 'Unauthenticated / must be gated by SSO');

  // Serve real .woff2 files with immutable caching & CORS for opaque-origin sandbox (no cookies / no 302 redirect)
  for (const fontUrl of [
    '/fonts/anuphan/anuphan-thai-400-normal.woff2',
    '/fonts/anuphan/anuphan-latin-400-normal.woff2',
    '/fonts/noto-serif-thai/noto-serif-thai-thai-500-normal.woff2',
    '/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2'
  ]) {
    const res = await fetch(`${baseUrl}${fontUrl}`, { redirect: 'manual' });
    assert.equal(res.status, 200, `${fontUrl} must return HTTP 200 without auth cookies (no 302 redirect)`);
    assert.match(res.headers.get('content-type') || '', /font\/woff2|application\/octet-stream/i);
    assert.match(res.headers.get('cache-control') || '', /max-age=31536000.*immutable/i);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.equal(res.headers.get('cross-origin-resource-policy'), 'cross-origin');
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2', `${fontUrl} must be valid WOFF2 binary`);
  }

  // Confirm Periodic Table ?v=phase51 sandbox scripts return HTTP 200 unauthenticated & pass widget-sandbox isLocalAsset()
  const tools = require(path.join(ROOT, 'public/js/flagship-tools.js'));
  const ptSpec = tools.buildPeriodicTableSpec();
  const ptScriptSrcs = [...ptSpec.html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ptScriptSrcs, [
    '/sandbox-libs/tools/periodic-table-data.js?v=phase51',
    '/sandbox-libs/tools/periodic-table-logic.js?v=phase51',
    '/sandbox-libs/tools/periodic-table-app.js?v=phase51'
  ]);
  const sandboxHtml = fs.readFileSync(path.join(ROOT, 'sandbox/widget-sandbox.html'), 'utf8');
  const isLocalAssetMatch = sandboxHtml.match(/function\s+isLocalAsset\s*\(url\)\s*\{[\s\S]*?\}/);
  assert.ok(isLocalAssetMatch, 'widget-sandbox.html must define isLocalAsset(url)');
  const isLocalAsset = new Function('url', isLocalAssetMatch[0] + '\nreturn isLocalAsset(url);');
  for (const scriptUrl of ptScriptSrcs) {
    assert.equal(isLocalAsset(scriptUrl), true, `widget-sandbox isLocalAsset must allow ${scriptUrl}`);
    const sRes = await fetch(`${baseUrl}${scriptUrl}`, { redirect: 'manual' });
    assert.equal(sRes.status, 200, `${scriptUrl} must serve HTTP 200 without auth cookies`);
    assert.equal(sRes.headers.get('access-control-allow-origin'), '*');
    assert.equal(sRes.headers.get('cross-origin-resource-policy'), 'cross-origin');
    const body = await sRes.text();
    assert.ok(body.length > 100, `${scriptUrl} must return non-empty JS payload`);
  }
});

test('Test 5.1-2 (3PSTEM): 12-Col Bento Grid, Exam Pack Formatter, Floating Glass, Border Beam & Reduced Motion', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const homeSrc = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  const motionSrc = fs.readFileSync(path.join(ROOT, 'public/js/motion-ux.js'), 'utf8');

  // Cache-bust ?v=phase51..6 & zero external CDN/emoji/inline
  for (const assetRx of [
    /\/app\.css\?v=phase(?:5[123]|6)/,
    /\/js\/motion-ux\.js\?v=phase(?:5[123]|6)/,
    /\/js\/study-home\.js\?v=phase(?:5[123]|6)/,
    /\/js\/focus-runner\.js\?v=phase(?:5[123]|6)/,
    /\/js\/flagship-tools\.js\?v=phase(?:5[123]|6)/,
    /\/app\.js\?v=phase(?:5[123]|6)/
  ]) {
    assert.match(html, assetRx, `index.html missing ${assetRx}`);
  }
  assert.doesNotMatch(html, CDN_RX);
  assert.doesNotMatch(html, EMOJI_RX);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);

  // @font-face declarations for self-hosted fonts
  assert.match(css, /@font-face[\s\S]*font-family:\s*["']Anuphan["']/, 'app.css must declare @font-face Anuphan');
  assert.match(css, /@font-face[\s\S]*font-family:\s*["']Noto Serif Thai["']/, 'app.css must declare @font-face Noto Serif Thai');
  assert.match(css, /@font-face[\s\S]*font-family:\s*["']JetBrains Mono["']/, 'app.css must declare @font-face JetBrains Mono');

  // Floating frosted glass + @property --beam-angle + 12-col Bento + responsive collapse + overflow guards
  assert.match(css, /@property\s+--beam-angle/, 'app.css must define @property --beam-angle');
  assert.match(css, /\.masthead[\s\S]*backdrop-filter:\s*blur\(/, 'masthead must use frosted glass backdrop-filter');
  assert.match(css, /\.bento-grid-12/, 'app.css must define .bento-grid-12');
  assert.match(css, /\.bento-hero/, 'app.css must define .bento-hero');
  assert.match(css, /\.bento-satellite/, 'app.css must define .bento-satellite');
  assert.match(css, /\.rec-set-card[\s\S]*min-width:\s*0[\s\S]*overflow:\s*hidden/, '.rec-set-card must enforce min-width: 0 and overflow: hidden');
  assert.match(css, /\.rec-set-title[\s\S]*-webkit-line-clamp:\s*2/, '.rec-set-title must clamp to 2 lines');
  assert.match(css, /@media\s*\(max-width:\s*960px\)[\s\S]*\.bento-grid-12[\s\S]*grid-template-columns:\s*1fr/i, 'bento-grid-12 must collapse to 1 column under 960px');
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*bento-hero/, 'reduced-motion must disable border-beam animation');

  // Sliding pill fixes: offsetLeft + MutationObserver + fonts.ready
  assert.match(motionSrc, /offsetLeft/, 'motion-ux.js must compute sliding pill via offsetLeft');
  assert.match(motionSrc, /MutationObserver/, 'motion-ux.js must observe nav DOM mutations (e.g. crystallization badge)');
  assert.match(motionSrc, /fonts\?\.ready/, 'motion-ux.js must resync sliding pill after document.fonts.ready');

  // Safe keyboard shortcuts in study-home.js (Guardrail b)
  assert.match(homeSrc, /formatExamPackTitle/, 'study-home.js must implement formatExamPackTitle');
  assert.match(homeSrc, /hero-quick-cards|bento-quick-grid/, 'study-home.js must render Quick Launch Cards/Tiles');
  assert.match(homeSrc, /INPUT|TEXTAREA|SELECT/, 'keyboard shortcut must skip form inputs');
  assert.match(homeSrc, /dialog\[open\]/, 'keyboard shortcut must skip when modal/Focus Runner dialog is open');

  // Unit-test formatExamPackTitle directly by extracting pure function behavior via module or vm
  const vm = require('node:vm');
  const sandbox = {
    window: { addEventListener: () => {}, setInterval: () => {} },
    document: { addEventListener: () => {} },
    location: { pathname: '/', search: '', href: 'http://localhost/' },
    history: { pushState: () => {} },
    URLSearchParams
  };
  vm.runInNewContext(homeSrc, sandbox);
  const fmt = sandbox.window.StemStudyHome.formatExamPackTitle;
  assert.equal(typeof fmt, 'function', 'StemStudyHome.formatExamPackTitle must be exported');
  const parsed = fmt('POSN_PART3_M6_KORAKOCH_T_14082026');
  assert.ok(parsed.tags.includes('POSN'), 'must extract POSN tag');
  assert.ok(parsed.tags.includes('M6'), 'must extract M6 tag');
  assert.doesNotMatch(parsed.displayTitle, /_/, 'formatted exam pack title must not contain raw underscores');
  assert.equal(parsed.rawTitle, 'POSN_PART3_M6_KORAKOCH_T_14082026');
});

test('Test 5.1-3 (3PSTEM): Zen Focus Runner human-readable Thai badges & Periodic Table 4C.5 clipping/duplicate fixes', () => {
  const focusSrc = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  const ptAppSrc = fs.readFileSync(path.join(ROOT, 'sandbox/tools/periodic-table-app.js'), 'utf8');
  const flagshipSrc = fs.readFileSync(path.join(ROOT, 'public/js/flagship-tools.js'), 'utf8');

  // Focus Runner human-readable Thai formatters & Compact Utility Dock
  assert.match(focusSrc, /formatScaffoldingLabel/, 'focus-runner.js must map scaffolding mode codes to Thai');
  assert.match(focusSrc, /formatChapterLabel/, 'focus-runner.js must map chapter IDs (math.algebra) to Thai');
  assert.match(focusSrc, /formatDifficultyLabel/, 'focus-runner.js must format difficulty into Thai label');
  assert.match(focusSrc, /fr-utility-dock/, 'focus-runner.js must collapse tool rows into single .fr-utility-dock');
  assert.doesNotMatch(focusSrc, /'ระดับ BKT: '\s*\+\s*state\.mode/, 'must not display raw LOW_FLOOR_WORKED code directly');
  assert.doesNotMatch(focusSrc, /'ระดับเริ่มต้น: '\s*\+\s*state\.mode/, 'must not display raw LOW_FLOOR_WORKED code directly');

  const runner = require(path.join(ROOT, 'public/js/focus-runner.js'));
  assert.equal(runner.formatScaffoldingLabel('LOW_FLOOR_WORKED'), 'ฝึกพื้นฐาน');
  assert.equal(runner.formatScaffoldingLabel('HIGH_CEILING_FADED_QPOCER'), 'เริ่มคล่อง');
  assert.equal(runner.formatScaffoldingLabel('WIDE_WALLS_PF_CER'), 'ประยุกต์ได้');
  assert.equal(runner.formatScaffoldingLabel('MASTERED_TRANSFER_FSRS'), 'ชำนาญ');
  assert.equal(runner.formatChapterLabel('math.algebra'), 'คณิตศาสตร์ · พีชคณิต');
  assert.equal(runner.formatDifficultyLabel(5), 'ระดับความยาก 5/5');
  assert.equal(runner.formatDifficultyLabel(3.5), 'ระดับความยาก 3.5/5');

  // Periodic Table fixes: ?v=phase51 cache-bust, no duplicate 298 K row, no top clipping
  assert.match(flagshipSrc, /periodic-table-data\.js\?v=phase51/, 'flagship-tools.js must cache-bust periodic-table-data.js?v=phase51');
  assert.match(flagshipSrc, /periodic-table-logic\.js\?v=phase51/, 'flagship-tools.js must cache-bust periodic-table-logic.js?v=phase51');
  assert.match(flagshipSrc, /periodic-table-app\.js\?v=phase51/, 'flagship-tools.js must cache-bust periodic-table-app.js?v=phase51');
  assert.doesNotMatch(ptAppSrc, /สถานะที่ 298 K/, 'periodic-table-app.js must not duplicate hardcoded 298 K state row');
  assert.match(ptAppSrc, /minmax\(60px,\s*auto\)/, 'periodic-table-app.js grid rows must use minmax(60px, auto) to avoid top clipping');
  assert.match(ptAppSrc, /padding:\s*18px\s+14px\s+16px/, 'periodic-table-app.js grid must keep top clearance for row 1 H/He');
  assert.doesNotMatch(ptAppSrc, EMOJI_RX);
  assert.doesNotMatch(ptAppSrc, /\.innerHTML\b/);

  // Automated Anti-Slop Gate via impeccable detect --no-advisory = 0 anti-patterns
  const detectOut = runImpeccableDetect(
    [
      'public/index.html', 'public/app.css',
      'public/js/study-home.js', 'public/js/resource-studio.js',
      'public/js/focus-runner.js', 'sandbox/tools/periodic-table-app.js'
    ],
    ROOT
  );
  assert.doesNotMatch(detectOut, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${detectOut}`);
});
