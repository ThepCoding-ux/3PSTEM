const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('v3.4.0 index.html and app.js provide 1-click Practice CTA, showEmpty toggle, and live collection navigation', () => {
  const html = read('public/index.html');
  assert.match(html, /id="tax-show-empty"/);
  assert.match(html, /id="hub-practice-now"/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);

  const appJs = read('public/app.js');
  assert.match(appJs, /showEmptyTopics:\s*false/);
  assert.match(appJs, /collectionId:\s*''/);
  assert.match(appJs, /async function startQuickPractice/);
  assert.match(appJs, /contest_name:\s*opts\.contest_name\s*\|\|\s*''/);
  assert.match(appJs, /3pstem:data-changed/);
  assert.match(html, /data-workspace="practice" data-view="questions">ฝึกโจทย์/);
  assert.match(appJs, /StemExamArena.renderArchive/);
  assert.match(appJs, /ชุดข้อสอบ 3PMock/);

  const lp = read('public/js/learning-path.js');
  assert.match(lp, /onStartPractice/);
  assert.match(lp, /ซ่อนบทว่าง/);
});

test('v3.4.0 JSXGraph container height collapse is fixed and Lab Queue + Smart Sets support 3PMock collections and 404 guidance', () => {
  const css = read('public/app.css');
  assert.match(css, /\.jxgbox\s*\{[\s\S]*height:\s*360px\s*!important;[\s\S]*min-height:\s*320px;/);
  assert.match(css, /:root\[data-theme="oneclick"\]\s+\.galaxy-hud-bar/);

  const diagrams = read('public/diagrams.js');
  assert.match(diagrams, /target\.style\.height\s*=\s*'340px'/);
  assert.match(diagrams, /board\.resizeContainer/);

  const lq = read('public/js/lab-queue.js');
  assert.match(lq, /ทุกชุดข้อสอบ 3PMock/);
  assert.match(lq, /collection_id:\s*state\.collectionId/);
  assert.match(lq, /collection_title/);
  assert.match(lq, /HTTP 404/);

  const focus = read('public/js/focus-runner.js');
  assert.match(focus, /subtopic_id:\s*target\.subtopic_id/);
  assert.match(focus, /collection_id:\s*target\.collection_id/);
  assert.match(focus, /collection_packs/);
  assert.match(focus, /ล้างตัวกรอง/);
  assert.match(focus, /HTTP 404/);
});

test('v3.4.0 Archive upgrades KaTeX answer pill rendering, multi-filters, AbortController, and 1-click single practice', () => {
  const arena = read('public/js/exam-arena.js');
  assert.match(arena, /const renderAnswerMath = ans =>/);
  assert.match(arena, /name\s*=\s*['"]question_type['"]/);
  assert.match(arena, /name\s*=\s*['"]sort['"]/);
  assert.match(arena, /name\s*=\s*['"]only_unpromoted['"]/);
  assert.match(arena, /new AbortController\(\)/);
  assert.match(arena, /cached_total/);
  assert.match(arena, /item.has_lab \? 'เปิดคู่กับ Lab' : 'ฝึกข้อนี้'/);
  assert.match(arena, /has_lab[\s\S]{0,60}switch/);
  assert.match(arena, /โจทย์ในคลังกลาง \(FTS5\)/);
});

test('v3.4.0 Dynamic Overview Graph supports populatedOnly, collection nodes, live sync, Obsidian spring physics, and no label overlap', () => {
  const galaxy = read('public/js/galaxy.js');
  assert.match(galaxy, /let populatedOnly = true;/);
  assert.match(galaxy, /เฉพาะที่มีข้อมูล/);
  assert.match(galaxy, /ซิงก์สด/);
  assert.match(galaxy, /function stepObsidianPhysics\(\)/);
  assert.match(galaxy, /viewMode === 'obsidian'.*stepObsidianPhysics\(\)/s);
  assert.match(galaxy, /sel\.kind === 'collection'/);
  assert.match(galaxy, /onSelectCollection/);
  assert.match(galaxy, /3pstem:data-changed/);
  assert.match(galaxy, /const dist = 230;/);
  assert.match(galaxy, /Fit All/);
  assert.match(galaxy, /#040507/);
  assert.doesNotMatch(galaxy, /galaxy-hud-corner/);

  const deploy = read('DEPLOY.md');
  assert.match(deploy, /## 7\. v3\.4\.0/);
  assert.match(deploy, /git update-index --skip-worktree data\/3pmock_v5\.db/);
});
