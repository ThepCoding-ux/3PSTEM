const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { Writable } = require('node:stream');
const { createApp } = require('../server');

const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// Exercise the real BFF handler using a stream response, independent of local
// listeners. Existing server.test.js exercises SSO over HTTP.
test('Phase 3.1 BFF forwards only allowed taxonomy methods, query params and binary figures', async () => {
  const calls = [];
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 255, 0]);
  const app = createApp({
    env: { CENTRAL_PORTAL_URL: 'https://portal.test', MOCK_API_INTERNAL_URL: 'http://mock.test:3090' },
    fetchImpl: async (address, options) => {
      calls.push({ url: new URL(address), ...options });
      return new URL(address).pathname.endsWith('/figure')
        ? new Response(png, { headers: { 'content-type': 'image/png', 'x-content-type-options': 'nosniff' } })
        : Response.json({ ok: true });
    }
  });
  const proxy = app._router.stack.find(layer => layer.regexp?.source.includes('bff') && layer.handle.constructor.name === 'AsyncFunction').handle;
  async function request(method, route, body) {
    const url = new URL(route, 'http://stem.test');
    const chunks = [];
    const res = new Writable({ write(chunk, encoding, done) { chunks.push(Buffer.from(chunk)); done(); } });
    const headers = {};
    res.statusCode = 200;
    res.status = code => { res.statusCode = code; return res; };
    res.set = (name, value) => { headers[name.toLowerCase()] = value; return res; };
    res.json = payload => { res.end(JSON.stringify(payload)); return res; };
    await proxy({ method, path: url.pathname, originalUrl: '/bff' + route,
      query: Object.fromEntries(url.searchParams), body, ssoToken: 'fixture', get: () => undefined },
      res, err => { throw err; });
    return { code: res.statusCode, headers, bytes: Buffer.concat(chunks) };
  }
  for (const [method, route, body] of [
    ['PATCH', '/questions/42/taxonomy', { chapter_id: 'physics.mechanics' }],
    ['POST', '/question-taxonomy/batch', { question_ids: [42] }],
    ['PUT', '/taxonomy/bindings', { bindings: [] }],
    ['POST', '/taxonomy/auto-sync', { prefer_canonical: true }]
  ]) {
    assert.equal((await request(method, route, body)).code, 200);
    assert.equal(calls.at(-1).url.pathname, '/api/v1/stem' + route);
    assert.equal(calls.at(-1).headers.authorization, 'Bearer fixture');
    assert.deepEqual(JSON.parse(calls.at(-1).body), body);
  }
  const before = calls.length;
  assert.equal((await request('PUT', '/taxonomy/subjects')).code, 403);
  assert.equal((await request('GET', '/questions/42/taxonomy')).code, 403);
  assert.equal(calls.length, before);
  const query = 'target_app=stem&source_pool=curated&collection_only=1&canonical_subject=physics&include_bulk=0&answer_readiness=verified&limit=12&offset=24';
  await request('GET', '/collections?' + query);
  assert.equal(calls.at(-1).url.pathname, '/api/collections');
  assert.equal(calls.at(-1).url.search, '?' + query);
  await request('GET', '/questions?' + query);
  assert.equal(calls.at(-1).url.pathname, '/api/v1/stem/questions');
  assert.equal(calls.at(-1).url.search, '?' + query);
  const image = await request('GET', '/questions/42/figure');
  assert.equal(calls.at(-1).url.pathname, '/api/questions/42/figure');
  assert.equal(image.headers['content-type'], 'image/png');
  assert.equal(image.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(image.bytes, png);
});

test('curated defaults and canonical auto-sync are wired throughout the frontend', () => {
  const app = read('public/app.js');
  const home = read('public/js/study-home.js');
  const dash = read('public/js/dashboard-view.js');
  const bank = read('public/js/bank-view.js') + read('public/js/practice-workbench.js');
  const runner = read('public/js/focus-runner.js');
  assert.match(app, /state\.target\.chapter_id \|\| filters\.q \|\| filters\.has_lab \? 'bank' : 'sets'/);
  assert.match(app, /source_pool: state\.questionId \? 'all' : 'curated'/);
  assert.match(app, /source_pool: opts\.source_pool \|\| 'curated'/);
  assert.match(home, /hero-ai-prompt|subview:'bank'/);
  assert.match(dash, /\/sets\/recommended\?source_pool=curated/);
  assert.match(runner, /\/sets\/recommended\?source_pool=curated/);
  assert.match(runner, /source_pool: 'curated', \.\.\.payload/);
  assert.match(runner, /mode: '',/);
  for (const file of ['public/hub.js', 'public/js/import-center.js']) {
    assert.match(read(file), /\/taxonomy\/auto-sync[\s\S]{0,150}prefer_canonical: true/);
  }
  for (const label of ['ชุดข้อสอบ 3PMock', 'สำรวจโจทย์รายข้อ', 'คลังโจทย์กลาง EN']) {
    assert.ok(app.includes(label) || bank.includes(label), `Missing bank label: ${label}`);
  }
});

test('subject counts use canonical subject metrics, taxonomy fallback and solvedBySub for all four subjects', () => {
  const window = { addEventListener() {}, setInterval() {} };
  const document = { addEventListener() {} };
  vm.runInNewContext(read('public/js/study-home.js'), { window, document });
  const count = window.StemStudyHome.subjectCounts;
  const taxonomy = { subjects: [{ id: 'chemistry', question_count: 17 }, { id: 'biology', chapters: [{ question_count: 8 }, { questions: 4 }] }] };
  const hub = { subjects: [{ id: 'math', questions: 100 }, { id: 'legacy-physics', canonical_subject: 'physics', question_count: 45, chapters: [] }], solvedBySub: { math: 8, physics: 3, chemistry: 2, biology: 1 } };
  for (const [id, total, solved] of [['math',100,8], ['physics',45,3], ['chemistry',17,2], ['biology',12,1]]) {
    assert.deepEqual({ ...count(id, taxonomy, hub) }, { total, solved, known: true });
  }
  assert.equal(count('physics', {}, {}).known, false);
});

test('figures resolve safely and needs_review cannot be scored as wrong or flagged as an error', () => {
  const window = {};
  vm.runInNewContext(read('public/js/focus-runner.js'), { window });
  const { figureUrl, needsReview, toRunnerGradeResult } = window.StemFocusRunner;
  const inline = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(figureUrl({ id: 42, figure_img: inline }), inline);
  assert.equal(figureUrl({ id: 42, figure_asset_id: 9 }), '/bff/questions/42/figure');
  assert.equal(figureUrl({ id: 42, figure_url: 'https://untrusted.test/figure' }), '/bff/questions/42/figure');
  assert.equal(figureUrl({ id: 42, has_figure: true }), '/bff/questions/42/figure');
  assert.equal(figureUrl({ id: 'x', figure_url: 'javascript:alert(1)' }), '');
  for (const res of [{ status: 'needs_review', is_correct: false }, { verdict: 'needs_review', score: 0, error_tags: ['arithmetic_slip'] }]) {
    assert.equal(needsReview(res), true);
    const normalized = toRunnerGradeResult({ answer: 'unverified' }, res);
    assert.equal(normalized.status, 'needs_review');
    assert.equal(normalized.score, null);
    assert.equal(normalized.correct_answer, '');
    assert.equal(normalized.error_tags.length, 0);
  }
  assert.equal(toRunnerGradeResult({}, { is_correct: true }).status, 'correct');
  assert.equal(toRunnerGradeResult({}, { is_correct: false }).status, 'wrong');
  const source = read('public/js/focus-runner.js');
  assert.match(source, /!needsReview\(res\) && \['wrong', 'partial', 'incorrect'\]/);
  assert.match(source, /needsReview\(r\) \|\| \['pending', 'grading'\]/);
});

test('full exam snapshots answers, uploads files, and forwards canvas/structured grading without duplicate submission', () => {
  const runner = read('public/js/focus-runner.js');
  const full = runner.slice(runner.indexOf('async function submitFullExam'), runner.indexOf('function renderSummary'));
  assert.match(full, /finished \|\| submittingExam/);
  assert.match(full, /examSnapshot = snapshot/);
  assert.match(full, /if \(results.has\(q.id\)\) continue/);
  assert.match(full, /\/freehand\?input_source=file_upload/);
  assert.match(full, /body: val.file/);
  assert.match(full, /\/interactive-submit/);
  assert.match(full, /attachments, force_ai: true/);
  assert.match(full, /structured_json: val.structured_json/);
  assert.match(full, /toRunnerGradeResult\(q, res\)/);
});
