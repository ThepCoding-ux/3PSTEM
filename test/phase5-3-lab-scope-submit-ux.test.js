'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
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

test('Test 5.3-1 (3PSTEM): Strict 1-click idempotent Lab Queue button & cross-view state sync', () => {
  const lqJs = fs.readFileSync(path.join(ROOT, 'public/js/lab-queue.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  const frJs = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  const aiJs = fs.readFileSync(path.join(ROOT, 'public/js/ai-lab-studio.js'), 'utf8');

  // Shared client sync bus in lab-queue.js
  assert.match(lqJs, /host\.StemLabQueueSync\s*=/, 'lab-queue.js must export window.StemLabQueueSync');
  assert.match(lqJs, /3pstem:lab-queue-changed/, 'lab-queue.js must broadcast & listen to 3pstem:lab-queue-changed');
  assert.match(lqJs, /อยู่ในคิวแล้ว/, 'Queue button must transition to disabled "อยู่ในคิวแล้ว"');
  assert.match(lqJs, /มี Lab แล้ว/, 'Questions with Lab must display "มี Lab แล้ว"');
  assert.match(lqJs, /Dual-Mode Lab/, 'Lab Queue ready tab must badge Dual-Mode Labs');
  assert.match(lqJs, /\/lab-queue\/enqueue/, 'Queue button must call idempotent /lab-queue/enqueue');

  // app.js & focus-runner.js use shared idempotent binding
  assert.match(appJs, /StemLabQueueSync/, 'app.js must bind question queue buttons via StemLabQueueSync');
  assert.match(frJs, /StemLabQueueSync/, 'focus-runner.js must bind queue buttons via StemLabQueueSync');
  assert.match(aiJs, /3pstem:lab-queue-changed/, 'ai-lab-studio.js must dispatch 3pstem:lab-queue-changed after saving');
});

test('Test 5.3-2 (3PSTEM): Strict Question Lab vs Chapter Lab separation & ZERO cross-subject fallback', () => {
  const sandbox = { window: {}, globalThis: null };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  for (const rel of ['public/js/math-eval.js', 'public/js/starter-labs.js', 'public/js/auto-lab.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox);
  }

  // Biology ecology ("ลักษณะเฉพาะของประชากร") MUST NEVER fall back to Math 2D Parametric Grapher!
  const ecoAuto = sandbox.StemAutoLab.inferForQuestion({
    title: 'ลักษณะเฉพาะของประชากร',
    content: 'กราฟการเติบโตของประชากรแบบ S-curve ในระบบนิเวศ',
    stem_subject_id: 'biology',
    stem_chapter_id: 'biology.ecology'
  });
  assert.ok(
    ecoAuto === null || ecoAuto.renderer !== 'graph_2d',
    `Biology ecology must NEVER fall back to Math graph_2d, got ${JSON.stringify(ecoAuto)}`
  );

  // Chemistry without specific starter must also NOT fall back to Math graph_2d
  const chemAuto = sandbox.StemAutoLab.inferForQuestion({
    title: 'พันธะเคมี',
    content: 'รูปร่างโมเลกุลโคเวเลนต์และมุมพันธะ',
    stem_subject_id: 'chemistry',
    stem_chapter_id: 'chemistry.structure'
  });
  assert.ok(
    chemAuto === null || chemAuto.renderer !== 'graph_2d',
    `Chemistry must NEVER fall back to Math graph_2d, got ${JSON.stringify(chemAuto)}`
  );

  // Focus Runner strictly separates Question Lab vs Chapter Lab and renders clean Empty State with 2 create CTAs
  const frJs = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');
  assert.match(frJs, /แล็บประจำข้อ/, 'Focus Runner must explicitly label แล็บประจำข้อ');
  assert.match(frJs, /แล็บประจำบท/, 'Focus Runner must explicitly label แล็บประจำบท');
  assert.match(frJs, /ยังไม่มีแล็บประจำข้อและแล็บประจำบทสำหรับบทนี้/, 'Focus Runner must show strict Empty State copy');
  assert.match(frJs, /\+\s*สร้าง Lab ประจำข้อ/, 'Empty State must include + สร้าง Lab ประจำข้อ CTA');
  assert.match(frJs, /\+\s*สร้าง Lab ประจำบท/, 'Empty State must include + สร้าง Lab ประจำบท CTA');
  assert.match(frJs, /scope:\s*'question'/, 'Question Lab CTA must pass scope: question');
  assert.match(frJs, /scope:\s*'chapter'/, 'Chapter Lab CTA must pass scope: chapter');
  assert.match(frJs, /question_labs/, 'Focus Runner must consume separated question_labs');
  assert.match(frJs, /chapter_labs/, 'Focus Runner must consume separated chapter_labs');
});

test('Test 5.3-3 (3PSTEM): Focus Runner always-accessible inline + sticky submit bar, Safari flex scrolling & HUD polish', () => {
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  const frJs = fs.readFileSync(path.join(ROOT, 'public/js/focus-runner.js'), 'utf8');

  // Flex column dialog fix so .fr-foot is never clipped below 100dvh
  const dlgBlock = css.match(/\.focus-runner-dialog\s*\{[\s\S]*?\}/);
  assert.ok(dlgBlock, '.focus-runner-dialog rule must exist');
  assert.match(dlgBlock[0], /display:\s*flex/, '.focus-runner-dialog must use display: flex');
  assert.match(dlgBlock[0], /flex-direction:\s*column/, '.focus-runner-dialog must use flex-direction: column');

  // Guardrail (c): smooth flex scrolling on Safari/Split-Screen
  assert.match(css, /\.fr-body\s*\{[\s\S]*?flex:\s*1\s+1\s+auto[\s\S]*?min-height:\s*0/, '.fr-body must flex: 1 1 auto with min-height: 0');
  assert.match(css, /\.fr-stage\s*\{[\s\S]*?min-height:\s*0[\s\S]*?overflow-y:\s*auto/, '.fr-stage must allow smooth vertical scrolling');
  assert.match(css, /\.fr-foot\s*\{[\s\S]*?flex:\s*0\s+0\s+auto/, '.fr-foot must be flex: 0 0 auto pinned at bottom');

  // Inline primary submit bar directly below choices & confidence, strictly ABOVE Socratic 2.0
  assert.match(frJs, /fr-inline-actions/, 'focus-runner.js must render .fr-inline-actions');
  assert.match(frJs, /ส่งคำตอบ/, 'Inline submit bar must label primary button ส่งคำตอบ');
  const paneOrder = frJs.match(/paneSolve\.append\(([^)]*confBar[^)]*)\)/);
  assert.ok(paneOrder, 'paneSolve.append(...) must exist');
  const args = paneOrder[1];
  const idxConf = args.indexOf('confBar');
  const idxInline = args.indexOf('inlineActions');
  const idxSoc = args.indexOf('socBox');
  assert.ok(idxConf !== -1 && idxInline !== -1 && idxSoc !== -1, 'paneSolve must append confBar, inlineActions, socBox');
  assert.ok(idxConf < idxInline && idxInline < idxSoc, 'inlineActions must sit strictly AFTER confBar and BEFORE socBox');

  // HUD polish: [hidden] respected for .fr-split-presets & clean non-overlapping .fr-hud buttons
  assert.match(css, /\.fr-split-presets\[hidden\][\s\S]*?display:\s*none\s*!important/, '.fr-split-presets[hidden] must stay hidden on wide screens');
  assert.match(css, /\.fr-hud\s+\.chip-btn[\s\S]*?white-space:\s*nowrap/, '.fr-hud .chip-btn must prevent wrap/overlap artifacts');
});

test('Test 5.3-4 (3PSTEM): AI Lab Studio & Resource Studio scope picker, sticky Live Split Preview, BFF /lab-queue/enqueue & cache-bust ?v=phase53', async t => {
  const aiJs = fs.readFileSync(path.join(ROOT, 'public/js/ai-lab-studio.js'), 'utf8');
  const rsJs = fs.readFileSync(path.join(ROOT, 'public/js/resource-studio.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'public/app.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');

  assert.match(aiJs, /แล็บประจำข้อ/, 'ai-lab-studio.js must offer แล็บประจำข้อ scope option');
  assert.match(aiJs, /แล็บประจำบท/, 'ai-lab-studio.js must offer แล็บประจำบท scope option');
  assert.match(aiJs, /ai-studio-preview-head/, 'ai-lab-studio.js must attach .ai-studio-preview-head class');
  assert.match(css, /\.ai-studio-preview-head\s*\{[\s\S]*?position:\s*sticky[\s\S]*?top:\s*0/, '.ai-studio-preview-head must be sticky at top: 0');
  assert.match(rsJs, /แล็บประจำข้อ/, 'resource-studio.js Add Resource modal must offer แล็บประจำข้อ scope option');
  assert.match(rsJs, /แล็บประจำบท/, 'resource-studio.js Add Resource modal must offer แล็บประจำบท scope option');

  // Cache-bust ?v=phase53+ in index.html
  assert.match(html, /\/app\.css\?v=phase(?:53|6)/, 'index.html must bump app.css to ?v=phase53+');
  assert.match(html, /\/js\/focus-runner\.js\?v=phase(?:53|6)/, 'index.html must bump focus-runner.js to ?v=phase53+');
  assert.match(html, /\/js\/lab-queue\.js\?v=phase(?:53|6)/, 'index.html must bump lab-queue.js to ?v=phase53+');
  assert.match(html, /\/js\/ai-lab-studio\.js\?v=phase(?:53|6)/, 'index.html must bump ai-lab-studio.js to ?v=phase53+');

  // BFF allowlist forwards POST /bff/lab-queue/enqueue to upstream 3PMock
  const seen = [];
  const app = createApp({
    env: { ...process.env, CENTRAL_PORTAL_URL: 'https://tpwork.site', MOCK_API_INTERNAL_URL: 'http://mock.internal:3090' },
    fetchImpl: async (url, opts) => {
      seen.push({ url: String(url), method: opts?.method || 'GET' });
      if (String(url).includes('/api/sso/verify')) {
        return new Response(JSON.stringify({ authenticated: true, id: 1, username: 'u1', role: 'user' }), {
          status: 200, headers: { 'Content-Type': 'application/json' }
        });
      }
      if (String(url).endsWith('/api/v1/stem/lab-queue/enqueue')) {
        return new Response(JSON.stringify({ ok: true, status: 'queued', already_queued: false }), {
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

  const enqRes = await fetch(`${baseUrl}/bff/lab-queue/enqueue`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer tok123'
    },
    body: JSON.stringify({ question_id: 428 })
  });
  assert.equal(enqRes.status, 200, 'POST /bff/lab-queue/enqueue must be allowed by BFF HUB_WRITE');
  const enqJson = await enqRes.json();
  assert.equal(enqJson.ok, true);
  assert.ok(seen.some(s => s.url.endsWith('/api/v1/stem/lab-queue/enqueue') && s.method === 'POST'));
});

test('Test 5.3-5 (3PSTEM): Security invariants (Zero-Emoji, Zero CDN) & impeccable detect = 0 anti-patterns', () => {
  const checked = [
    'public/index.html',
    'public/app.css',
    'public/css/motion.css',
    'public/app.js',
    'public/js/lab-queue.js',
    'public/js/ai-lab-studio.js',
    'public/js/focus-runner.js',
    'public/js/auto-lab.js',
    'public/js/resource-studio.js'
  ];
  for (const rel of checked) {
    const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(EMOJI_RX.test(text), false, `${rel} must remain Zero-Emoji`);
    assert.equal(CDN_RX.test(text), false, `${rel} must remain Zero External CDN`);
  }

  const out = runImpeccableDetect([
    'public/index.html',
    'public/app.css',
    'public/css/motion.css',
    'public/js/study-home.js',
    'public/js/resource-studio.js',
    'public/js/focus-runner.js',
    'public/js/lab-queue.js',
    'public/js/ai-lab-studio.js'
  ], ROOT);
  assert.doesNotMatch(out, /\b[1-9]\d*\s+anti-patterns?\s+found\b/i, `impeccable detect must report 0 anti-patterns:\n${out}`);
});
