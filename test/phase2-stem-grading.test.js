const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { createApp } = require('../server');

test('Phase 2 3PSTEM BFF: explicit /bff/grade, /bff/errors/log, and /bff/crystallization/* bypass /api/v1/stem prefix, plus canvas Step 3-4 wiring', async () => {
  const portalApp = express();
  portalApp.get('/api/sso/verify', (req, res) => {
    if (req.headers.authorization === 'Bearer stem-jwt') {
      return res.json({ authenticated: true, id: 7, username: 'stem_user', role: 'user' });
    }
    res.status(401).json({ authenticated: false });
  });
  const portalSrv = http.createServer(portalApp);
  await new Promise(r => portalSrv.listen(0, '127.0.0.1', r));
  const portalUrl = `http://127.0.0.1:${portalSrv.address().port}`;

  const upstreamRequests = [];
  const mockApp = express();
  mockApp.use(express.json({ limit: '16mb' }));
  mockApp.post('/api/internal/v1/grade', (req, res) => {
    upstreamRequests.push({ path: req.path, body: req.body });
    res.json({
      ok: true,
      verdict: 'partial',
      score: 0.6,
      resolved_at_step: 4,
      tokens_used: 240,
      error_tags: ['boundary_or_condition_missed'],
      error_tag_labels: ['ลืมเงื่อนไข / ขอบเขตคำตอบ'],
      key_suspected: false,
      first_error_step: 'บรรทัดที่ 2: ลืมเช็ก x > 0',
      feedback_th: 'ขั้นตอนส่วนใหญ่ถูก แต่ลืมตรวจเงื่อนไขโดเมน',
      rubric_steps: [{ step: 'โดเมน', status: 'incorrect', note: 'ลืม x > 0' }]
    });
  });
  mockApp.post('/api/internal/v1/errors/log', (req, res) => {
    upstreamRequests.push({ path: req.path, body: req.body });
    res.json({ ok: true, created: true, item: { id: 15, app_source: req.body.app_source } });
  });
  mockApp.get('/api/v1/crystallization/hub', (req, res) => {
    upstreamRequests.push({ path: req.path, query: req.query });
    res.json({ ok: true, items: [{ id: 15, app_source: '3pstem' }], total: 1, summary: { total: 1 } });
  });
  mockApp.patch('/api/v1/crystallization/:id', (req, res) => {
    upstreamRequests.push({ path: req.path, body: req.body });
    res.json({ ok: true, item: { id: Number(req.params.id), status: req.body.status } });
  });
  mockApp.post('/api/v1/stem/questions/:id/check', (req, res) => {
    upstreamRequests.push({ path: req.path, body: req.body });
    res.json({ ok: true, is_correct: true, verdict: 'correct', resolved_at_step: 4, tokens_used: 120, error_tags: [] });
  });

  mockApp.post('/api/v1/stem/resume', (req, res) => {
    upstreamRequests.push({ path: req.path, body: req.body });
    res.json({ ok: true, resume: req.body });
  });
  mockApp.get('/api/v1/stem/resume', (_req, res) => res.json({ ok: true, resume: null }));
  const mockSrv = http.createServer(mockApp);
  await new Promise(r => mockSrv.listen(0, '127.0.0.1', r));
  const mockUrl = `http://127.0.0.1:${mockSrv.address().port}`;

  const app = createApp({
    env: {
      CENTRAL_PORTAL_URL: portalUrl,
      CENTRAL_PORTAL_INTERNAL_URL: portalUrl,
      MOCK_API_INTERNAL_URL: mockUrl
    }
  });
  const stemSrv = http.createServer(app);
  await new Promise(r => stemSrv.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${stemSrv.address().port}`;

  try {
    const gradeRes = await fetch(`${baseUrl}/bff/grade`, {
      method: 'POST',
      headers: { cookie: 'sso_token=stem-jwt', 'content-type': 'application/json' },
      body: JSON.stringify({ question_id: 99, submission: { raw_text: 'x = 2', attachments: [{ mime_type: 'image/png', base64_or_url: 'data:image/png;base64,AA==', source: 'canvas' }] } })
    }).then(r => r.json());
    assert.equal(gradeRes.ok, true);
    assert.equal(gradeRes.resolved_at_step, 4);
    assert.equal(upstreamRequests[0].path, '/api/internal/v1/grade');
    assert.equal(upstreamRequests[0].body.app_source, '3pstem');

    const logRes = await fetch(`${baseUrl}/bff/errors/log`, {
      method: 'POST',
      headers: { cookie: 'sso_token=stem-jwt', 'content-type': 'application/json' },
      body: JSON.stringify({ question_id: 99, error_tags: ['boundary_or_condition_missed'] })
    }).then(r => r.json());
    assert.equal(logRes.ok, true);
    assert.equal(logRes.item.app_source, '3pstem');
    assert.equal(upstreamRequests[1].path, '/api/internal/v1/errors/log');

    const hubRes = await fetch(`${baseUrl}/bff/crystallization/hub?app_source=3pstem`, {
      headers: { cookie: 'sso_token=stem-jwt' }
    }).then(r => r.json());
    assert.equal(hubRes.ok, true);
    assert.equal(upstreamRequests[2].path, '/api/v1/crystallization/hub');
    assert.equal(upstreamRequests[2].query.app_source, '3pstem');

    const patchRes = await fetch(`${baseUrl}/bff/crystallization/15`, {
      method: 'PATCH',
      headers: { cookie: 'sso_token=stem-jwt', 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'crystallized', crystallized_note: 'จำโดเมนเสมอ' })
    }).then(r => r.json());
    assert.equal(patchRes.ok, true);
    assert.equal(patchRes.item.status, 'crystallized');
    assert.equal(upstreamRequests[3].path, '/api/v1/crystallization/15');

    const checkRes = await fetch(`${baseUrl}/bff/questions/99/check`, {
      method: 'POST',
      headers: { cookie: 'sso_token=stem-jwt', 'content-type': 'application/json' },
      body: JSON.stringify({ answer: '3', force_ai: true, attachments: [{ mime_type: 'image/png', base64_or_url: 'data:image/png;base64,AA==', source: 'canvas' }] })
    }).then(r => r.json());
    assert.equal(checkRes.ok, true);
    assert.equal(upstreamRequests[4].path, '/api/v1/stem/questions/99/check');
    const resumeHeaders = { cookie: 'sso_token=stem-jwt', 'content-type': 'application/json' };
    const readResume = await fetch(baseUrl + '/bff/resume', { headers: resumeHeaders });
    assert.deepEqual(await readResume.json(), { ok: true, resume: null });
    const writeResume = await fetch(baseUrl + '/bff/resume', {
      method: 'POST', headers: resumeHeaders, body: JSON.stringify({ kind: 'question', id: 99 })
    });
    assert.equal((await writeResume.json()).resume.id, 99);
    assert.equal(upstreamRequests[5].path, '/api/v1/stem/resume');

  } finally {
    await new Promise(r => stemSrv.close(r));
    await new Promise(r => mockSrv.close(r));
    await new Promise(r => portalSrv.close(r));
  }

  // Verify focus-runner.js contains canvas PNG Step 3-4 check & crystallization hooks
  const runnerJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'focus-runner.js'), 'utf8');
  assert.ok(runnerJs.includes('ส่งลายมือบนกระดานทดให้ AI ตรวจ (Step 3–4)'));
  assert.ok(runnerJs.includes('toDataURL'));
  assert.ok(runnerJs.includes('/errors/log'));
  assert.ok(runnerJs.includes('ให้ AI วิเคราะห์เพิ่ม'));
});
