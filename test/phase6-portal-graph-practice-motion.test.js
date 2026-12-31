'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createApp } = require('../server');

const ROOT = path.resolve(__dirname, '..');
const EMOJI_RX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const CDN_RX = /(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|esm\.sh|skypack\.dev|threejs\.org|fonts\.googleapis\.com|fonts\.gstatic\.com)/i;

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

test('Test 6-1 (3PSTEM): Full-page SPA routes (/chat, /dashboard, /practice, /study, /lab, /bank) & BFF endpoints (/bff/chat, /bff/chat/status, /bff/overview-stats)', async t => {
  const seen = [];
  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site', MOCK_API_INTERNAL_URL: 'http://mock.internal:3090' },
    fetchImpl: async (url, opts) => {
      const u = String(url);
      seen.push({ url: u, method: opts?.method || 'GET' });
      if (u.includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'u1', role: 'user' }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      if (u.endsWith('/api/v1/stem/overview-stats')) {
        return new Response(JSON.stringify({ ok: true, bank_total: 42, archive_total: 816470, lab_queue_ready: 7 }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      if (u.endsWith('/api/v1/stem/chat/status')) {
        return new Response(JSON.stringify({ ok: true, own_keys_count: 4, roles: [] }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      if (u.endsWith('/api/v1/stem/chat')) {
        return new Response(JSON.stringify({ ok: true, thread_id: 't1', action_cards: [], telemetry: { stages: [] } }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      return new Response('{}', { status: 404 });
    }
  });
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const authH = { Authorization: 'Bearer tok123' };

  const rootRes = await fetch(`${baseUrl}/`, { headers: authH, redirect: 'manual' });
  const rootCsp = rootRes.headers.get('content-security-policy');
  assert.ok(rootCsp && rootCsp.includes("default-src 'self'"));

  for (const route of ['/chat', '/chat/', '/dashboard', '/dashboard/', '/practice', '/practice/', '/study', '/study/', '/lab', '/lab/', '/bank', '/bank/']) {
    const unauth = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
    assert.notEqual(unauth.status, 200, `Unauthenticated ${route} must be gated by SSO`);

    const res = await fetch(`${baseUrl}${route}`, { headers: authH, redirect: 'manual' });
    assert.equal(res.status, 200, `${route} must return HTTP 200`);
    assert.equal(res.headers.get('content-security-policy'), rootCsp, `${route} must carry identical Host CSP`);
    assert.match(res.headers.get('cache-control') || '', /private,\s*no-store/i);
  }

  // BFF proxies /bff/overview-stats, /bff/chat/status, POST /bff/chat & allocates >= 120s timeout for 4-Key Deep Path
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  assert.match(serverSrc, /isFourKeyChat[\s\S]*120000/, 'POST /bff/chat must use 120s timeout for 4-Key Deep Path');
  assert.equal((await fetch(`${baseUrl}/bff/overview-stats`, { headers: authH })).status, 200);
  assert.equal((await fetch(`${baseUrl}/bff/chat/status`, { headers: authH })).status, 200);
  const chatRes = await fetch(`${baseUrl}/bff/chat`, {
    method: 'POST',
    headers: { ...authH, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'test' })
  });
  assert.equal(chatRes.status, 200);
  assert.ok(seen.some(s => s.url.endsWith('/api/v1/stem/chat') && s.method === 'POST'));
});

test('Test 6-2 (3PSTEM): ScreensDesign Hero (-> /chat), six-workspace responsive topbar (Guardrail a), Full-Page /practice & Clean Teardown (Guardrail c)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const nav = html.match(/<nav id="sections"[^>]*>([\s\S]*?)<\/nav>/)[1];
  const links = Array.from(nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g), m => m[1]);
  assert.deepEqual(links, ['/?workspace=learn', '/?workspace=lab-questions', '/?workspace=practice', '/?workspace=labs', '/?workspace=chat', '/?workspace=graph']);

  // Cache-bust ?v=phase6+ and new modules loaded
  for (const asset of [
    '/app.css?v=phase6',
    '/css/motion.css?v=phase6',
    '/js/chat-studio.js?v=phase6',
    '/js/dashboard-view.js?v=phase6',
    '/js/bank-view.js?v=phase6',
    '/js/study-home.js?v=phase6',
    '/js/focus-runner.js?v=phase6',
    '/app.js?v=phase6'
  ]) {
    assert.ok(html.includes(asset), `index.html must load ${asset}+`);
  }

  // Hero ScreensDesign: floating SVG squircles, central AI prompt -> /chat, Mission Pills, 3 Quick Cards, ZERO hardcoded stats
  const homeJs = fs.readFileSync(path.join(ROOT, 'public/js/study-home.js'), 'utf8');
  assert.match(homeJs, /hero-ai-prompt/, 'Hero must include central AI prompt box #hero-ai-prompt');
  assert.match(homeJs, /hero-squircle/, 'Hero must render Floating Inline SVG Squircles');
  assert.match(homeJs, /\/overview-stats/, 'Hero must load live bank counts from /overview-stats');
  assert.doesNotMatch(homeJs, /816,?470|37,?421|35,?010/, 'Hero must NEVER hardcode bank or queue counts');
  assert.match(homeJs, /เปิดแดชบอร์ด & Neural Graph/, 'Hero must link to Dashboard & Neural Graph');
  assert.match(homeJs, /เข้าแชท AI Study Copilot/, 'Hero must link to Full-Page Chat Studio');
  assert.match(homeJs, /เปิด Lab Studio/, 'Hero must link to Lab Studio');

  // Full-Page /practice workspace (no heavy practice popup in live app) + Guardrail (c) teardown & sessionStorage resume
  const frJs = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(frJs, /mountContainer/, 'focus-runner.js must support mountContainer for full-page /practice');
  assert.match(frJs, /focus-runner-page/, 'focus-runner.js must render .focus-runner-page when mounted full-page');
  assert.match(frJs, /3pstem:practice-session/, 'focus-runner.js must persist active practice session in sessionStorage (Guardrail c)');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(appJs, /activePracticeCleanup/, 'app.js must invoke clean route teardown when leaving /practice (Guardrail c)');

  // Guardrail (a): Split-screen responsive topbar < 1280px
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  assert.match(css, /@media\s*\(max-width:\s*1279px\)/, 'app.css must include < 1280px responsive topbar rules (Guardrail a)');
  assert.match(css, /scrollbar-width:\s*none/, 'app.css must allow clean horizontal scroll on #sections without ugly scrollbar');
});

test('Test 6-3 (3PSTEM): Restored Neural/Obsidian Graph Dashboard, Full-Page 4-Key Chat Studio & Live-Synced /bank (Guardrail d URL guard & Zero innerHTML)', () => {
  const dashJs = fs.readFileSync(path.join(ROOT, 'public/js/dashboard-view.js'), 'utf8');
  const galaxyJs = fs.readFileSync(path.join(ROOT, 'public/js/galaxy.js'), 'utf8');
  const chatJs = fs.readFileSync(path.join(ROOT, 'public/js/chat-studio.js'), 'utf8');
  const bankJs = fs.readFileSync(path.join(ROOT, 'public/js/bank-view.js'), 'utf8');

  // Guardrail (d): Zero .innerHTML in ALL new Phase 6 modules + strict URL protocol guard
  for (const [name, src] of [['chat-studio.js', chatJs], ['dashboard-view.js', dashJs], ['bank-view.js', bankJs]]) {
    assert.doesNotMatch(src, /\.innerHTML\s*=/, `${name} must use safe DOM construction (Zero .innerHTML)`);
  }
  assert.match(chatJs, /https:|http:|obsidian:/, 'chat-studio.js must enforce strict URL protocol allowlist (Guardrail d)');
  assert.match(dashJs, /https:|http:|obsidian:/, 'dashboard-view.js must enforce strict URL protocol allowlist (Guardrail d)');
  assert.match(galaxyJs, /bkt_mastery|bkt_by_chapter/, 'galaxy.js must render BKT mastery rings on chapter nodes');
  assert.match(galaxyJs, /neuralPulse|Neural Pulse/, 'galaxy.js must support toggling Neural Pulse');
  assert.match(galaxyJs, /reference_links|obsidian_notes/, 'galaxy.js must surface Obsidian notes & External Reference Links in graph/inspector');
  assert.match(galaxyJs, /เริ่มฝึกบทนี้ใน \/practice/, 'Graph inspector must provide CTA to practice in /practice');

  // 4-Key Chat Studio checks
  assert.match(chatJs, /store.actions.refreshChatStatus\(/, 'Chat must share the 4-Key status store with the masthead');
  assert.match(chatJs, /action_cards/, 'chat-studio.js must render structured interactive action_cards');
  assert.match(chatJs, /telemetry/, 'chat-studio.js must render Role Telemetry Pill');

  // Live-Synced /bank checks
  assert.match(bankJs, /\/overview-stats/, 'bank-view.js must fetch real-time counts from /overview-stats');
  assert.match(bankJs, /3pstem:stats-changed/, 'bank-view.js must listen to 3pstem:stats-changed live event bus');
  assert.doesNotMatch(bankJs, /816,?470|37,?421|35,?010/, 'bank-view.js must NEVER hardcode counts');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.match(appJs, /attempt_status/, 'app.js question cards must display attempt_status badge');
  assert.match(appJs, /ทำถูกแล้ว/, 'app.js question cards must show ทำถูกแล้ว badge');
  assert.match(appJs, /เคยผิด/, 'app.js question cards must show เคยผิด badge');
  assert.match(appJs, /ข้อที่/, 'app.js question cards must display sequential question number paired with Q#id');
});

test('Test 6-4 (3PSTEM): 100% Kinetic Lab Animation Preservation (all 8 systems), Security Invariants & impeccable detect = 0 anti-patterns', () => {
  const motionCss = fs.readFileSync(path.join(ROOT, 'public/css/motion.css'), 'utf8');
  const motionJs = fs.readFileSync(path.join(ROOT, 'public/js/motion-ux.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');

  // Verify ALL 8 Kinetic Lab animation systems remain 100% intact
  assert.match(appCss, /@property\s+--beam-angle/, 'System 1: Border Beam must remain intact');
  assert.match(motionJs, /bindTiltCards/, 'System 2: 3D Tilt + Cursor Spotlight must remain intact');
  assert.match(motionJs, /bindSlidingIndicator/, 'System 3: Sliding Spring Pill Indicator must remain intact');
  assert.match(motionJs, /transitionRoute/, 'System 4: Indexed Shelves Route Transitions must remain intact');
  assert.match(motionJs, /expandLabSpecimen/, 'System 5: Specimen -> Instrument FLIP Expansion must remain intact');
  assert.match(motionJs, /animateDigitReel/, 'System 6: Digit Reel must remain intact');
  assert.match(motionJs, /playAnswerFeedback[\s\S]*playSolutionUnlock[\s\S]*triggerCelebrationBurst|triggerCelebrationBurst[\s\S]*playAnswerFeedback[\s\S]*playSolutionUnlock/, 'System 7: Feedback + Unlock + Burst must remain intact');
  assert.match(motionJs, /cancelAllAnimations/, 'System 8: Dual Reduced-Motion Guard (JS cancel) must remain intact');
  assert.match(motionCss, /prefers-reduced-motion:\s*reduce/, 'System 8: Dual Reduced-Motion Guard (CSS) must remain intact');
  assert.match(motionCss, /hero-squircle/, 'ScreensDesign Floating Squircle animations must live in motion.css with reduced-motion guard');

  // Zero-Emoji & Zero External CDN across all Phase 6 & core files
  const files = [
    'public/index.html',
    'public/app.css',
    'public/css/motion.css',
    'public/app.js',
    'public/js/study-home.js',
    'public/js/chat-studio.js',
    'public/js/dashboard-view.js',
    'public/js/bank-view.js',
    'public/js/galaxy.js',
    'public/js/focus-runner.js'
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(EMOJI_RX.test(src), false, `${rel} must remain Zero-Emoji`);
    assert.equal(CDN_RX.test(src), false, `${rel} must remain Zero External CDN`);
  }

  // Guardrail (d): Anti-Slop Gate covering ALL new + existing files = 0 anti-patterns
  const out = runImpeccableDetect([
    'public/index.html',
    'public/app.css',
    'public/css/motion.css',
    'public/js/study-home.js',
    'public/js/chat-studio.js',
    'public/js/dashboard-view.js',
    'public/js/bank-view.js',
    'public/js/galaxy.js',
    'public/js/focus-runner.js'
  ], ROOT);
  assert.doesNotMatch(out, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect reported anti-patterns:\n${out}`);
});
