const express = require('express');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { installSSO } = require('./sso');

const UUID = '[a-f0-9-]{36}';
const READ_ROUTES = new RegExp(
  '^/(?:resume|problems-sync/config|problems-vault/status|sci-assets|anatomy-assets(?:/[a-z][a-z0-9_-]{1,48}/file)?|taxonomy|presets|overview|ai(?:/models)?|questions(?:/\\d+/(?:figure|diagrams|translation|bundle))?|error-logs|freehand/' + UUID +
  '|resources(?:/' + UUID + '(?:/(?:original|trace|pdf))?)?|notes(?:/' + UUID + '(?:/export/(?:tex|md)|/diagrams)?)?)$',
  'i'
);
const WRITE_ROUTES = new RegExp(
  '^/(?:resume|problems-sync/token/rotate|problems-vault/export-batch|ai/(?:config|ping|estimate)|diagrams|questions/\\d+/(?:check|freehand|interactive-submit|self-grade|translate|reveal|export-problem)|freehand/' + UUID +
  '/retry|resources(?:/' + UUID + '/retry)?|notes/' + UUID + '/(?:synthesize|export-obsidian))$',
  'i'
);
const isBinaryUpload = (method, target) => method === 'POST' && (
  target === '/resources' ||
  /\/freehand$/.test(target) ||
  new RegExp('^/booklets/' + UUID + '/upload$', 'i').test(target)
);
const isBookletPdfUpload = (method, target) => method === 'POST' && new RegExp('^/booklets/' + UUID + '/upload$', 'i').test(target);

const HUB_READ = new RegExp(
  '^/(?:hub/(?:dashboard|graph)|collections|chapters/[a-z0-9._-]+/(?:hub|uncategorized|sheets)|papers(?:/' + UUID + '(?:/sessions/' + UUID + ')?)?|chat/threads(?:/' + UUID + ')?|archive/(?:stats|search|pull-status)|booklets(?:/' + UUID + '(?:/pdf/(?:problem|solution))?)?|sets/recommended|lab-queue|diagrams/(?:unassigned|manage))$',
  'i'
);
const HUB_WRITE = new RegExp(
  '^/(?:hub/(?:prompt|import/(?:preview|commit)|questions|graph/links)|taxonomy/(?:subjects|chapters|subtopics|auto-sync)|question-taxonomy/batch|bulk-import|diagrams/(?:bulk-delete|chapter-prompt)|chapters/[a-z0-9._-]+/(?:bind-tutor|bind-question|sheets)|papers(?:/' + UUID + '/sessions(?:/' + UUID + '/submit)?)?|chat/message|archive/(?:promote|promote-proofs|pull-hf)|booklets(?:/' + UUID + '/(?:upload|extract))?|sets/generate|lab-queue(?:/(?:batch-prompt|\\d+/generate))?)$',
  'i'
);
const EDIT_ROUTE = new RegExp('^/(?:problems-sync/config|notes/' + UUID + '|questions/\\d+/(?:rubric|taxonomy)|diagrams/\\d+|taxonomy/(?:subjects|chapters|subtopics)/[a-z0-9._-]+)$', 'i');
const DELETE_ROUTE = new RegExp('^/(?:diagrams/\\d+|resources/' + UUID + '|booklets/' + UUID + '|taxonomy/(?:subjects|chapters|subtopics)/[a-z0-9._-]+|hub/graph/links/\\d+|lab-queue/\\d+)$', 'i');

function createApp({ env = process.env, fetchImpl = fetch, katexDir, threeDir } = {}) {
  const app = express();
  const mock = new URL(env.MOCK_API_INTERNAL_URL || 'http://3pmock:3090');
  if (!['http:', 'https:'].includes(mock.protocol)) throw new Error('Invalid MOCK_API_INTERNAL_URL');

  let portalOrigin = 'https://tpwork.site';
  try {
    if (env.CENTRAL_PORTAL_URL) portalOrigin = new URL(env.CENTRAL_PORTAL_URL).origin;
  } catch {}
  const widgetUrl = String(env.PORTAL_WIDGET_URL || `${portalOrigin}/public/nexus-noggon.js`).trim();
  const portalOriginsSet = new Set([portalOrigin]);
  try {
    portalOriginsSet.add(new URL(widgetUrl).origin);
  } catch {}
  const portalOrigins = [...portalOriginsSet].join(' ');

  app.disable('x-powered-by');
  app.get('/health', (_req, res) => res.json({ ok: true, service: '3PSTEM', version: '3.5.0' }));

  const resolvedKatexDir = katexDir || path.dirname(require.resolve('katex/dist/katex.js'));
  let resolvedThreeDir = threeDir || '';
  if (!resolvedThreeDir) {
    try {
      resolvedThreeDir = path.dirname(require.resolve('three/build/three.module.min.js'));
    } catch {
      try {
        resolvedThreeDir = path.resolve(path.dirname(require.resolve('three')), '.');
      } catch {}
    }
  }
  let resolvedJsxDir = '';
  try {
    resolvedJsxDir = path.resolve(path.dirname(require.resolve('jsxgraph')), '../distrib');
  } catch {}

  // Serve public open-source libraries for opaque-origin sandboxed srcdoc widgets (no cookies / no user data)
  const sandboxHeaders = res => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400'
    });
  };
  app.use('/sandbox-libs', (_req, res, next) => {
    sandboxHeaders(res);
    next();
  });
  app.use('/sandbox-libs/katex', express.static(resolvedKatexDir, { index: false, setHeaders: sandboxHeaders }));
  try {
    const sandboxOrbitPath = require.resolve('three/addons/controls/OrbitControls.js');
    const sandboxOrbitSource = require('node:fs').readFileSync(sandboxOrbitPath, 'utf8')
      .replace(/from\s+['"]three['"]/g, "from '/sandbox-libs/three/three.module.min.js'");
    app.get('/sandbox-libs/three/OrbitControls.js', (_req, res) => {
      sandboxHeaders(res);
      res.type('text/javascript').send(sandboxOrbitSource);
    });
  } catch {}
  if (resolvedThreeDir) {
    app.use('/sandbox-libs/three', express.static(resolvedThreeDir, { index: false, setHeaders: sandboxHeaders }));
  }
  // Three addons import the existing local three module through the sandbox importmap.
  const addons = path.join(__dirname,'node_modules','three','examples','jsm');
  app.use('/sandbox-libs/three/addons', express.static(addons,{index:false,setHeaders:sandboxHeaders}));
  if (resolvedJsxDir) {
    app.use('/sandbox-libs/jsxgraph', express.static(resolvedJsxDir, { index: false, setHeaders: sandboxHeaders }));
  }

  // Only installed browser distribution files are exposed to the isolated iframe.
  for (const [name, folder] of [['cytoscape','dist'], ['3dmol','build']]) {
    app.use('/sandbox-libs/' + name, express.static(path.join(__dirname, 'node_modules', name, folder), {
      index: false, setHeaders: sandboxHeaders
    }));
  }
  app.get('/sandbox-libs/v2-runners.js', (_req,res) => res.sendFile(path.join(__dirname,'sandbox/v2-runners.js')));
  app.get('/sandbox-libs/math-eval.js', (_req,res) => res.sendFile(path.join(__dirname,'public/js/math-eval.js')));

  let publicOrigin = 'https://stem.tpwork.site';
  try {
    publicOrigin = new URL(env.PUBLIC_BASE_URL || 'https://stem.tpwork.site').origin;
  } catch {}
  const sandboxHtmlPath = path.resolve(__dirname, 'sandbox/widget-sandbox.html');
  app.get('/widget-sandbox.html', (req, res) => {
    const origins = new Set([publicOrigin]);
    const hostHeader = String(req.get('host') || '').trim();
    if (/^[a-z0-9.-]+(?::\d+)?$/i.test(hostHeader)) {
      origins.add('http://' + hostHeader);
      origins.add('https://' + hostHeader);
    }
    const allowedSrc = [...origins].join(' ');
    res.set({
      'Content-Security-Policy': [
        "default-src 'none'",
        `script-src ${allowedSrc} 'unsafe-inline' blob:`,
        `style-src ${allowedSrc} 'unsafe-inline'`,
        `img-src ${allowedSrc} data: blob:`,
        `font-src ${allowedSrc} data:`,
        "connect-src 'none'",
        "form-action 'none'",
        "frame-ancestors 'self'",
        "object-src 'none'",
        "base-uri 'none'"
      ].join('; '),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'public, max-age=300'
    });
    res.sendFile(sandboxHtmlPath);
  });

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': [
        "default-src 'self'",
        `script-src 'self' ${portalOrigins}`,
        `style-src 'self' 'unsafe-inline' ${portalOrigins} https://fonts.googleapis.com`,
        `img-src 'self' data: blob: https: ${portalOrigins}`,
        "font-src 'self' data: https://fonts.gstatic.com",
        `connect-src 'self' ${portalOrigins}`,
        "media-src 'self' https://net-link.tpwork.site",
        "frame-src 'self' https://net-link.tpwork.site https://phet.colorado.edu https://www.geogebra.org https://www.desmos.com",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "base-uri 'none'"
      ].join('; ')
    });
    next();
  });

  // The native Obsidian client has no Portal session. This narrow proxy is
  // registered before SSO; the backend independently authenticates the scoped token.
  const syncBody=express.json({limit:'26mb',strict:true});
  app.use('/api/problems-sync',(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    const route=req.path;
    const allowed=(req.method==='GET'&&/^(?:\/manifest|\/file|\/plugin\/(?:manifest\.json|main\.js|styles\.css))$/.test(route))||(req.method==='POST'&&route==='/push');
    if(!allowed)return res.status(403).json({ok:false,code:'SYNC_ROUTE_NOT_ALLOWED'});
    const token=req.get('x-problems-sync-token');
    if(!/^[a-f0-9]{64}$/.test(token||'')||req.get('authorization')||req.get('x-agent-key')||/(?:^|;\s*)sso_token=/.test(req.get('cookie')||''))return res.status(401).json({ok:false,code:'SYNC_TOKEN_REQUIRED'});
    const forward=async()=>{
      const headers={'x-problems-sync-token':token};
      for(const name of ['x-device-id','x-device-name','x-platform','x-vault-name','x-plugin-version']){
        const value=req.get(name);if(value)headers[name]=value;
      }
      if(req.method==='POST')headers['content-type']='application/json';
      try{
        const url=new URL('/api/v1/stem/problems-sync'+route,mock);
        if(route==='/file'&&typeof req.query.path==='string')url.searchParams.set('path',req.query.path);
        const upstream=await fetchImpl(url,{method:req.method,headers,body:req.method==='POST'?JSON.stringify(req.body||{}):undefined,
          signal:AbortSignal.timeout(25000),redirect:'error'});
        const ct=upstream.headers.get('content-type');
        if(ct)res.set('content-type',ct);
        res.status(upstream.status);
        if(upstream.body)await pipeline(Readable.fromWeb(upstream.body),res);else res.end();
      }catch(error){if(res.headersSent)return next(error);res.status(502).json({ok:false,code:'MOCK_UNAVAILABLE'});}
    };
    if(req.method==='POST')return syncBody(req,res,error=>error?res.status(error.status===413?413:400).json({ok:false,code:'INVALID_SYNC_BODY'}):forward());
    return forward();
  });

  installSSO(app, {
    env: { ...env, PUBLIC_BASE_URL: env.PUBLIC_BASE_URL || 'https://stem.tpwork.site' },
    fetchImpl,
    serviceName: '3PSTEM',
    statusDetails: { version: '3.5.0', portal_widget_url: widgetUrl }
  });

  app.get('/api/study-profile', (req, res) => {
    res.set('Cache-Control', 'private, no-store').json({ id: String(req.user.id) });
  });

  const jsonParser = express.json({ limit: '25mb' });
  app.use('/bff', (req, res, next) => {
    const isBinary = isBinaryUpload(req.method, req.path);
    if (isBinary) return next();
    return jsonParser(req, res, next);
  });

  function localStemFallbackGrade(body = {}) {
    const raw = String(body?.submission?.raw_text || body?.submission?.latex || '').trim();
    const canonical = String(body?.expected?.canonical || '').trim();
    const norm = s => String(s || '').replace(/\s+/g, '').trim().toLowerCase();
    const matched = Boolean(canonical && raw && norm(raw) === norm(canonical));
    return {
      ok: true,
      fallback: true,
      verdict: canonical ? (matched ? 'correct' : 'incorrect') : 'needs_review',
      score: matched ? 1 : 0,
      resolved_at_step: 2,
      tokens_used: 0,
      error_tags: (!matched && canonical) ? ['arithmetic_slip'] : [],
      error_tag_labels: [],
      key_suspected: false,
      first_error_step: null,
      step_trace: { step1_normalized: norm(raw), step2_method: 'stem_offline_fallback', step2_confidence: 0, escalated_reason: 'MOCK_UNAVAILABLE' },
      feedback_th: 'ไม่สามารถเชื่อมต่อระบบตรวจ 4-Step กลางได้ชั่วคราว',
      rubric_steps: []
    };
  }

  async function forwardRootApi(req, res, upstreamPath, { timeoutMs = 25000, injectAppSource = false, fallbackFn = null } = {}) {
    try {
      const headers = { authorization: 'Bearer ' + req.ssoToken };
      let body;
      if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
        headers['content-type'] = 'application/json';
        const src = (req.body && typeof req.body === 'object') ? req.body : {};
        body = JSON.stringify(injectAppSource ? { ...src, app_source: '3pstem' } : src);
      }
      const url = new URL(upstreamPath, mock);
      const searchAt = req.originalUrl.indexOf('?');
      if (searchAt >= 0) url.search = req.originalUrl.slice(searchAt);
      const upstream = await fetchImpl(url, {
        method: req.method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error'
      });
      const ct = upstream.headers.get('content-type') || '';
      if (upstream.status >= 500 && fallbackFn) {
        await upstream.body?.cancel?.().catch(() => {});
        return res.set('Cache-Control', 'private, no-store').json(fallbackFn(req.body || {}));
      }
      if (upstream.status >= 500 && !ct.includes('application/json')) {
        await upstream.body?.cancel?.().catch(() => {});
        return res.status(upstream.status).set('Cache-Control', 'private, no-store').json({
          ok: false,
          error: 'MOCK_UNAVAILABLE',
          upstream_status: upstream.status
        });
      }
      res.status(upstream.status).set('Cache-Control', 'private, no-store');
      if (ct) res.set('content-type', ct);
      const buf = Buffer.from(await upstream.arrayBuffer());
      return res.send(buf);
    } catch (error) {
      if (fallbackFn) return res.set('Cache-Control', 'private, no-store').json(fallbackFn(req.body || {}));
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      return res.status(timedOut ? 504 : 502).json({ ok: false, error: timedOut ? 'MOCK_TIMEOUT' : 'MOCK_UNAVAILABLE' });
    }
  }

  app.post('/bff/grade', (req, res) => forwardRootApi(req, res, '/api/internal/v1/grade', {
    timeoutMs: 45000,
    injectAppSource: true,
    fallbackFn: localStemFallbackGrade
  }));
  app.post('/bff/errors/log', (req, res) => forwardRootApi(req, res, '/api/internal/v1/errors/log', {
    timeoutMs: 25000,
    injectAppSource: true
  }));
  app.get('/bff/crystallization/hub', (req, res) => forwardRootApi(req, res, '/api/v1/crystallization/hub'));
  app.patch('/bff/crystallization/:id', (req, res) => {
    const id = encodeURIComponent(String(req.params.id || '').trim());
    return forwardRootApi(req, res, `/api/v1/crystallization/${id}`);
  });

  // Separate owner-bound worker bridge; token never enters the browser.
  async function learningBridge(req,res){
    if(String(req.user?.id)!==String(env.LEARNING_WORKER_OWNER_ID||'')||String(env.LEARNING_WORKER_TOKEN||'').length<32)return res.status(403).json({ok:false,error:'WORKER_OWNER_REQUIRED'});
    const id=req.params.id;
    if(id&&!/^[0-9a-f-]{36}$/i.test(id))return res.status(422).json({ok:false,error:'INVALID_HANDOFF_ID'});
    try{
      const response=await fetchImpl(mock.origin+'/api/learning/stem-handoffs'+(id?'/'+id:''),{method:req.method,redirect:'error',signal:AbortSignal.timeout(10000),headers:{'content-type':'application/json','x-learning-worker-token':env.LEARNING_WORKER_TOKEN},body:id?JSON.stringify({status:req.body?.status}):undefined});
      res.status(response.status).json(await response.json());
    }catch{res.status(502).json({ok:false,error:'LEARNING_QUEUE_UNAVAILABLE'});}
  }
  app.get('/bff/learning-handoffs',learningBridge);
  app.patch('/bff/learning-handoffs/:id',learningBridge);
  app.use('/bff', async (req, res, next) => {
    const target = req.path;
    const method = req.method;
    const isHubRead = target !== '/' && HUB_READ.test(target);
    const allowed =
      (method === 'GET' && (READ_ROUTES.test(target) || isHubRead)) ||
      (method === 'POST' && (WRITE_ROUTES.test(target) || HUB_WRITE.test(target))) ||
      (method === 'PATCH' && EDIT_ROUTE.test(target)) ||
      (method === 'PUT' && target === '/taxonomy/bindings') ||
      (method === 'DELETE' && DELETE_ROUTE.test(target));

    if (!allowed) return res.status(403).json({ ok: false, error: 'BFF_ROUTE_NOT_ALLOWED' });

    const binary = isBinaryUpload(method, target);
    const headers = { authorization: 'Bearer ' + req.ssoToken };
    const pdf = method === 'GET' && (/^\/resources\/[^/]+\/pdf$/.test(target) || /^\/booklets\/[^/]+\/pdf\//.test(target));
    if (pdf && req.get('range')) headers.range = req.get('range');
    if (pdf) headers['accept-encoding'] = 'identity';

    let body;
    if (binary) {
      if (Number(req.get('content-length')) > 25 * 1024 * 1024) return res.status(413).json({ ok: false, error: 'FILE_TOO_LARGE' });
      const pdfUpload = isBookletPdfUpload(method, target);
      const validType = pdfUpload
        ? (req.is('application/pdf') || req.is('application/octet-stream'))
        : req.is('application/octet-stream');
      if (!validType) return res.status(415).json({ ok: false, error: 'BINARY_UPLOAD_REQUIRED' });
      headers['content-type'] = pdfUpload && req.is('application/pdf') ? 'application/pdf' : 'application/octet-stream';
      if (req.get('content-length')) headers['content-length'] = req.get('content-length');
      if (req.get('x-stem-request-id')) headers['x-stem-request-id'] = req.get('x-stem-request-id');
      body = req;
    } else if (method === 'PATCH' || method === 'POST' || method === 'PUT') {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(req.body || {});
    }

    const longRunning = binary || target === '/chat/message' || /\/submit$/.test(target) || /\/check$/.test(target) || /\/extract$/.test(target) || target === '/archive/pull-hf' || /\/translate$/.test(target) || /\/generate$/.test(target);
    try {
      // New collection and figure contracts live on the root 3PMock API.
      const rootApi = /^\/questions\/\d+\/figure$/.test(target) ||
        (target === '/collections' && (req.query.target_app || req.query.collection_only || req.query.include_bulk || req.query.canonical_subject));
      const url = new URL((rootApi ? '/api' : '/api/v1/stem') + target, mock);
      const searchAt = req.originalUrl.indexOf('?');
      if (searchAt >= 0) url.search = req.originalUrl.slice(searchAt);
      const upstream = await fetchImpl(url, {
        method,
        headers,
        body,
        ...(binary ? { duplex: 'half' } : {}),
        signal: AbortSignal.timeout(longRunning ? 90000 : 25000),
        redirect: 'error'
      });
      const ct = upstream.headers.get('content-type') || '';
      if (upstream.status >= 500 && !ct.includes('application/json')) {
        await upstream.body?.cancel?.().catch(() => {});
        return res.status(upstream.status).set('Cache-Control', 'private, no-store').json({
          ok: false,
          error: 'MOCK_UNAVAILABLE',
          upstream_status: upstream.status
        });
      }
      const anatomyBinary = method === 'GET' && /^\/anatomy-assets\/[a-z][a-z0-9_-]{1,48}\/file$/.test(target) && upstream.ok && ct.split(';')[0] === 'model/gltf-binary';
      res.status(upstream.status).set('Cache-Control', anatomyBinary ? 'private, max-age=3600' : 'private, no-store');
      for (const header of ['content-type', 'content-disposition', 'x-content-type-options', ...(pdf ? ['accept-ranges', 'content-range', 'content-length'] : anatomyBinary ? ['content-length'] : [])]) {
        const value = upstream.headers.get(header);
        if (value) res.set(header, value);
      }
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body), res);
      else res.end();
    } catch (error) {
      if (res.headersSent) return next(error);
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      res.status(timedOut ? 504 : 502).json({ ok: false, error: timedOut ? 'MOCK_TIMEOUT' : 'MOCK_UNAVAILABLE' });
    }
  });

  app.use((req, res, next) => {
    const isDocument = req.path === '/' || req.path.endsWith('.html');
    const isVersionedAsset = !isDocument && (req.path.startsWith('/assets/') || Boolean(req.query.v));
    res.set(
      'Cache-Control',
      isDocument
        ? 'private, no-store'
        : isVersionedAsset
          ? 'private, max-age=3600, stale-while-revalidate=86400'
          : 'private, no-cache, must-revalidate'
    );
    next();
  });

  app.use('/assets/pdfjs', express.static(env.STEM_PDFJS_DIR || path.join(__dirname, 'pdfjs'), { index: false }));
  try {
    const orbit = require.resolve('three/addons/controls/OrbitControls.js');
    const controls = require('node:fs').readFileSync(orbit, 'utf8').replace(/from ['"]three['"]/g, "from '/assets/three/three.module.min.js'");
    app.get('/assets/orbit-controls.js', (_req, res) => res.type('text/javascript').send(controls));
  } catch {}
  app.use('/assets/katex', express.static(resolvedKatexDir, { index: false }));
  if (resolvedThreeDir) {
    app.use('/assets/three', express.static(resolvedThreeDir, { index: false }));
  }
  function asset(name, candidates) {
    for (const candidate of candidates) {
      try {
        const file = require.resolve(candidate);
        app.get('/assets/' + name, (_req, res) => res.sendFile(file));
        return;
      } catch {}
    }
  }
  if (resolvedJsxDir) {
    app.get('/assets/jsxgraph.js', (_req, res) => res.sendFile(path.join(resolvedJsxDir, 'jsxgraphcore.js')));
    app.get('/assets/jsxgraph.css', (_req, res) => res.sendFile(path.join(resolvedJsxDir, 'jsxgraph.css')));
  }
  asset('function-plot.js', ['function-plot/dist/function-plot.js']);
  try {
    app.use('/assets/mermaid', express.static(path.dirname(require.resolve('mermaid')), { index: false }));
  } catch {}
  app.get('/assets/math.js', (_req, res) => res.sendFile(path.resolve(__dirname, 'public/js/stem-math.js')));
  app.use(express.static(path.join(__dirname, 'public')));
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3096);
  createApp().listen(port, '0.0.0.0', () => console.log('3PSTEM listening on ' + port));
}

module.exports = { createApp };
