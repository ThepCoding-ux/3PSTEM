const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { tmpdir } = require('node:os');
const { createApp } = require('../server');

async function startServer(t, app) {
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise(resolve => {
    server.closeAllConnections?.();
    server.close(resolve);
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

async function request(baseUrl, method, path, { headers = {}, body } = {}) {
  const reqHeaders = { ...headers };
  let payload;
  if (body !== undefined) {
    if (!Object.keys(reqHeaders).some(k => k.toLowerCase() === 'content-type')) {
      reqHeaders['content-type'] = 'application/json';
    }
    payload = Buffer.isBuffer(body) ? body : JSON.stringify(body);
  }
  const res = await fetch(baseUrl + path, {
    method,
    headers: reqHeaders,
    body: payload,
    redirect: 'manual'
  });
  const raw = await res.text();
  let parsed = raw;
  try { parsed = JSON.parse(raw); } catch {}
  return {
    status: res.status,
    headers: Object.fromEntries(res.headers.entries()),
    body: parsed,
    raw
  };
}

test('health, status, widget-sandbox.html and sandbox-libs are served with safe isolated headers without cookies', async t => {
  const app = createApp({
    env: {
      PUBLIC_BASE_URL: 'https://stem.tpwork.site',
      CENTRAL_PORTAL_URL: 'https://nexus.test',
      PORTAL_WIDGET_URL: 'https://cdn.nexus.test/public/nexus-noggon.js',
      MOCK_API_INTERNAL_URL: 'http://mock.test:3090'
    },
    fetchImpl: async () => Response.json({ authenticated: true, id: 1, username: 'alice', role: 'admin' })
  });
  const baseUrl = await startServer(t, app);

  const health = await request(baseUrl, 'GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.service, '3PSTEM');
  assert.equal(health.body.version, '3.5.0');

  const status = await request(baseUrl, 'GET', '/api/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.sso, true);
  assert.equal(status.body.version, '3.5.0');
  assert.equal(status.body.portal_widget_url, 'https://cdn.nexus.test/public/nexus-noggon.js');
  assert.match(status.headers['content-security-policy'], /script-src 'self' https:\/\/nexus\.test https:\/\/cdn\.nexus\.test/);

  // Sandbox runner HTML must load without SSO cookies under strict connect-src 'none' + frame-ancestors 'self'
  const sandboxPage = await request(baseUrl, 'GET', '/widget-sandbox.html');
  assert.equal(sandboxPage.status, 200);
  assert.match(sandboxPage.headers['content-security-policy'], /connect-src 'none'/);
  assert.match(sandboxPage.headers['content-security-policy'], /frame-ancestors 'self'/);
  assert.equal(sandboxPage.headers['x-content-type-options'], 'nosniff');
  assert.equal(sandboxPage.headers['referrer-policy'], 'no-referrer');
  assert.match(sandboxPage.raw, /"three":"\/sandbox-libs\/three\/three\.module\.min\.js"/);

  for (const libPath of [
    '/sandbox-libs/three/three.module.min.js',
    '/sandbox-libs/three/three.core.min.js',
    '/sandbox-libs/jsxgraph/jsxgraphcore.js',
    '/sandbox-libs/katex/katex.min.css'
  ]) {
    const res = await request(baseUrl, 'GET', libPath);
    assert.equal(res.status, 200, `${libPath} should return 200`);
    assert.equal(res.headers['access-control-allow-origin'], '*', `${libPath} CORS header`);
    assert.equal(res.headers['cross-origin-resource-policy'], 'cross-origin', `${libPath} CORP header`);
    assert.equal(res.headers['x-content-type-options'], 'nosniff', `${libPath} nosniff header`);
    assert.ok(res.raw.length > 100, `${libPath} should return non-empty asset`);
  }
});

test('SSO fails closed, serves Phase 2 & 3 frontend modules behind SSO, and BFF allows v2 routes while blocking unknown paths', async t => {
  const upstreamCalls = [];
  const app = createApp({
    env: {
      PUBLIC_BASE_URL: 'https://stem.tpwork.site',
      CENTRAL_PORTAL_URL: 'https://nexus.test',
      MOCK_API_INTERNAL_URL: 'http://mock.test:3090'
    },
    katexDir: tmpdir(),
    fetchImpl: async (address, init = {}) => {
      const url = new URL(address);
      if (url.hostname === 'nexus.test') {
        const auth = new Headers(init.headers || {}).get('authorization') || '';
        if (auth === 'Bearer valid-sso') {
          return Response.json({ authenticated: true, id: 5, username: 'learner', role: 'admin' });
        }
        return Response.json({ authenticated: false }, { status: 401 });
      }
      upstreamCalls.push({ method: init.method, path: url.pathname + url.search });
      return Response.json({ ok: true, proxied: url.pathname });
    }
  });
  const baseUrl = await startServer(t, app);

  // Unauthenticated requests redirect or 401
  const anonPage = await request(baseUrl, 'GET', '/');
  assert.equal(anonPage.status, 302);
  assert.match(anonPage.headers.location, /^https:\/\/nexus\.test/);

  const anonJs = await request(baseUrl, 'GET', '/js/circuit-mna.js');
  assert.equal(anonJs.status, 302);

  const anonApi = await request(baseUrl, 'GET', '/bff/presets');
  assert.equal(anonApi.status, 401);

  const authHeaders = { authorization: 'Bearer valid-sso' };

  // All Phase 2 & 3 static JS modules & root shell load cleanly behind SSO
  for (const staticPath of [
    '/',
    '/app.css',
    '/js/icons.js',
    '/js/loader.js',
    '/js/math-eval.js',
    '/js/starter-labs.js',
    '/js/sandbox-runner.js',
    '/js/labs-3d.js',
    '/js/labs-2d.js',
    '/js/circuit-mna.js',
    '/js/circuit-sim.js',
    '/js/mock-paper.js',
    '/js/galaxy.js',
    '/js/learning-path.js',
    '/js/exam-arena.js',
    '/js/focus-runner.js',
    '/js/auto-lab.js',
    '/js/lab-queue.js',
    '/js/copilot.js',
    '/canvas.js',
    '/diagrams.js',
    '/app.js',
    '/workbench.js',
    '/hub.js'
  ]) {
    const res = await request(baseUrl, 'GET', staticPath, { headers: authHeaders });
    assert.equal(res.status, 200, `${staticPath} failed with ${res.status}`);
  }

  for (const [method, path, body] of [
    ['GET', '/bff/taxonomy', undefined],
    ['GET', '/bff/presets', undefined],
    ['GET', '/bff/papers', undefined],
    ['POST', '/bff/papers', { title: 'Test', question_ids: [1] }],
    ['GET', '/bff/papers/11111111-1111-4111-8111-111111111111', undefined],
    ['POST', '/bff/papers/11111111-1111-4111-8111-111111111111/sessions', {}],
    ['POST', '/bff/papers/11111111-1111-4111-8111-111111111111/sessions/22222222-2222-4222-8222-222222222222/submit', { answers: {} }],
    ['GET', '/bff/chat/threads', undefined],
    ['POST', '/bff/chat/message', { message: 'hello' }],
    ['POST', '/bff/questions/12/interactive-submit', { png_data_url: 'data:image/png;base64,AA==' }],
    ['POST', '/bff/questions/12/self-grade', { verdict: 'correct' }],
    ['GET', '/bff/questions/12/translation', undefined],
    ['POST', '/bff/questions/12/translate', { scope: 'question' }],
    ['PATCH', '/bff/diagrams/9', { visibility: 'solution_only' }],
    ['DELETE', '/bff/diagrams/9', undefined],
    ['GET', '/bff/collections', undefined],
    ['GET', '/bff/hub/graph', undefined],
    ['POST', '/bff/hub/graph/links', { source_node: 'math', target_node: 'calculus' }],
    ['DELETE', '/bff/hub/graph/links/4', undefined],
    ['GET', '/bff/lab-queue', undefined],
    ['POST', '/bff/lab-queue', { question_id: 12, status: 'queued' }],
    ['DELETE', '/bff/lab-queue/12', undefined],
    ['POST', '/bff/lab-queue/batch-prompt', { question_ids: [12] }],
    ['POST', '/bff/lab-queue/12/generate', { renderer: 'graph_2d' }],
    ['POST', '/bff/taxonomy/subjects', { name_th: 'ดาราศาสตร์' }],
    ['PATCH', '/bff/taxonomy/subjects/astronomy', { name_th: 'ดาราศาสตร์ขั้นสูง' }],
    ['DELETE', '/bff/taxonomy/subjects/astronomy', undefined],
    ['POST', '/bff/taxonomy/auto-sync', { create_missing: true }],
    ['POST', '/bff/bulk-import', { items: [] }],
    ['DELETE', '/bff/resources/11111111-1111-4111-8111-111111111111', undefined],
    ['GET', '/bff/archive/stats', undefined],
    ['GET', '/bff/archive/search?q=modulo', undefined],
    ['GET', '/bff/archive/pull-status', undefined],
    ['POST', '/bff/archive/promote', { ids: [1] }],
    ['POST', '/bff/archive/promote-proofs', { count: 100 }],
    ['POST', '/bff/archive/pull-hf', { dataset: 'project-numina/NuminaMath-CoT' }],
    ['GET', '/bff/booklets', undefined],
    ['POST', '/bff/booklets', { title: 'POSN 2566' }],
    ['GET', '/bff/booklets/11111111-1111-4111-8111-111111111111', undefined],
    ['GET', '/bff/booklets/11111111-1111-4111-8111-111111111111/pdf/problem', undefined],
    ['POST', '/bff/booklets/11111111-1111-4111-8111-111111111111/extract', {}],
    ['DELETE', '/bff/booklets/11111111-1111-4111-8111-111111111111', undefined],
    ['GET', '/bff/sets/recommended', undefined],
    ['POST', '/bff/sets/generate', { count: 10 }]
  ]) {
    const res = await request(baseUrl, method, path, { headers: authHeaders, body });
    assert.equal(res.status, 200, `${method} ${path} failed: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.ok, true);
  }

  const pdfRes = await fetch(baseUrl + '/bff/booklets/11111111-1111-4111-8111-111111111111/upload?kind=problem', {
    method: 'POST',
    headers: { ...authHeaders, 'content-type': 'application/pdf' },
    body: Buffer.from('%PDF-1.4\n%%EOF\n')
  });
  assert.equal(pdfRes.status, 200);

  assert.ok(upstreamCalls.some(c => c.method === 'GET' && c.path === '/api/v1/stem/presets'));
  assert.ok(upstreamCalls.some(c => c.method === 'GET' && c.path === '/api/v1/stem/collections'));
  assert.ok(upstreamCalls.some(c => c.method === 'POST' && c.path === '/api/v1/stem/bulk-import'));
  assert.ok(upstreamCalls.some(c => c.method === 'POST' && c.path === '/api/v1/stem/chat/message'));
  assert.ok(upstreamCalls.some(c => c.method === 'DELETE' && c.path === '/api/v1/stem/diagrams/9'));
  assert.ok(upstreamCalls.some(c => c.method === 'DELETE' && c.path === '/api/v1/stem/resources/11111111-1111-4111-8111-111111111111'));
  assert.ok(upstreamCalls.some(c => c.method === 'POST' && c.path === '/api/v1/stem/booklets/11111111-1111-4111-8111-111111111111/upload?kind=problem'));
  assert.ok(upstreamCalls.some(c => c.method === 'DELETE' && c.path === '/api/v1/stem/booklets/11111111-1111-4111-8111-111111111111'));

  for (const [method, path] of [
    ['GET', '/bff/'],
    ['GET', '/bff/internal/secret'],
    ['POST', '/bff/admin/wipe'],
    ['DELETE', '/bff/questions/1']
  ]) {
    const res = await request(baseUrl, method, path, { headers: authHeaders });
    assert.equal(res.status, 403, `${method} ${path} should be 403`);
    assert.equal(res.body.error, 'BFF_ROUTE_NOT_ALLOWED');
  }
});

test('v3.5.0: SSO cache deduplicates concurrent requests, non-JSON 502 normalizes to JSON, and versioned assets cache privately', async t => {
  let verifyHits = 0;
  const app = createApp({
    env: {
      PUBLIC_BASE_URL: 'https://stem.tpwork.site',
      CENTRAL_PORTAL_URL: 'https://nexus.test',
      MOCK_API_INTERNAL_URL: 'http://mock.test:3090',
      SSO_CACHE_TTL_MS: '15000'
    },
    katexDir: tmpdir(),
    fetchImpl: async address => {
      const url = new URL(address);
      if (url.hostname === 'nexus.test') {
        verifyHits++;
        await new Promise(r => setTimeout(r, 20));
        return Response.json({ authenticated: true, id: 88, username: 'speedster', role: 'admin' });
      }
      if (url.pathname === '/api/v1/stem/hub/prompt') {
        return new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 502,
          headers: { 'content-type': 'text/html' }
        });
      }
      return Response.json({ ok: true });
    }
  });
  const baseUrl = await startServer(t, app);
  const authHeaders = { authorization: 'Bearer dedup-token-35' };

  const batch = await Promise.all(
    Array.from({ length: 8 }, () => request(baseUrl, 'GET', '/js/loader.js?v=v3-6', { headers: authHeaders }))
  );
  for (const r of batch) assert.equal(r.status, 200);
  assert.equal(verifyHits, 1, '8 concurrent requests should only call Nexus verify once');

  assert.equal(batch[0].headers['cache-control'], 'private, max-age=3600, stale-while-revalidate=86400');

  const doc = await request(baseUrl, 'GET', '/', { headers: authHeaders });
  assert.equal(doc.status, 200);
  assert.equal(doc.headers['cache-control'], 'private, no-store');

  const anonJs = await request(baseUrl, 'GET', '/js/circuit-mna.js');
  assert.equal(anonJs.status, 302);

  const badGateway = await request(baseUrl, 'POST', '/bff/hub/prompt', {
    headers: authHeaders,
    body: { preset: 'lesson', chapter_id: 'math.geometry' }
  });
  assert.equal(badGateway.status, 502);
  assert.equal(badGateway.body.ok, false);
  assert.equal(badGateway.body.error, 'MOCK_UNAVAILABLE');
  assert.equal(badGateway.body.upstream_status, 502);
});

test('Phase 6 BFF allowlists /summary, /labs/catalog, and /labs/restore-prebuild with auth', async t => {
  const upstreamCalls = [];
  const app = createApp({
    env: {
      PUBLIC_BASE_URL: 'https://stem.tpwork.site',
      CENTRAL_PORTAL_URL: 'https://nexus.test',
      MOCK_API_INTERNAL_URL: 'http://mock.test:3090'
    },
    katexDir: tmpdir(),
    fetchImpl: async (address, init = {}) => {
      const url = new URL(address);
      if (url.hostname === 'nexus.test') {
        const auth = new Headers(init.headers || {}).get('authorization') || '';
        if (auth === 'Bearer valid-sso') {
          return Response.json({ authenticated: true, id: 5, username: 'learner', role: 'admin' });
        }
        return Response.json({ authenticated: false }, { status: 401 });
      }
      upstreamCalls.push({
        method: init.method,
        path: url.pathname + url.search,
        headers: Object.fromEntries(new Headers(init.headers || {}).entries())
      });
      return Response.json({ ok: true, proxied: url.pathname });
    }
  });
  const baseUrl = await startServer(t, app);
  const authHeaders = { authorization: 'Bearer valid-sso' };

  for (const [method, path, body] of [
    ['GET', '/bff/summary', undefined],
    ['GET', '/bff/labs/catalog', undefined],
    ['POST', '/bff/labs/restore-prebuild', { dry_run: true }]
  ]) {
    const anon = await request(baseUrl, method, path, { body });
    assert.equal(anon.status, 401, `${method} ${path} should require auth`);

    const res = await request(baseUrl, method, path, { headers: authHeaders, body });
    assert.equal(res.status, 200, `${method} ${path} failed: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.ok, true);
  }

  assert.ok(upstreamCalls.some(c => c.method === 'GET' && c.path === '/api/v1/stem/summary'));
  assert.ok(upstreamCalls.some(c => c.method === 'GET' && c.path === '/api/v1/stem/labs/catalog'));
  assert.ok(upstreamCalls.some(c => c.method === 'POST' && c.path === '/api/v1/stem/labs/restore-prebuild'));

  for (const [method, path] of [
    ['POST', '/bff/summary'],
    ['POST', '/bff/labs/catalog'],
    ['GET', '/bff/labs/restore-prebuild']
  ]) {
    const res = await request(baseUrl, method, path, { headers: authHeaders });
    assert.equal(res.status, 403, `${method} ${path} should be 403`);
    assert.equal(res.body.error, 'BFF_ROUTE_NOT_ALLOWED');
  }
});
