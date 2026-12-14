const { createHash } = require('node:crypto');
const cookieParser = require('cookie-parser');

function installSSO(app, {
  env = process.env,
  fetchImpl = fetch,
  statusDetails = {},
  serviceName = '3PSTEM'
} = {}) {
  const publicBase = new URL(env.PUBLIC_BASE_URL || 'https://stem.tpwork.site');
  const portal = env.CENTRAL_PORTAL_URL || '';
  const verifyBase = env.CENTRAL_PORTAL_INTERNAL_URL || portal;
  const configured = Boolean(portal && verifyBase);

  const allowedOrigins = new Set([publicBase.origin]);
  if (portal) {
    try { allowedOrigins.add(new URL(portal).origin); } catch {}
  }
  String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .forEach(origin => {
      try { allowedOrigins.add(new URL(origin).origin); } catch {}
    });

  app.use(cookieParser());

  function loginUrl(returnTo = '/') {
    const url = new URL('/', portal);
    const safePath = typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/';
    url.searchParams.set('redirect', new URL(safePath, publicBase).href);
    return url.href;
  }

  app.get('/api/status', (_req, res) => res.json({
    ...statusDetails,
    service: serviceName,
    module: serviceName,
    status: 'online',
    sso: configured,
    ssoRequired: true,
    portalUrl: portal || null,
    authProvider: 'central-portal'
  }));

  app.get('/auth/login', (req, res) => (
    configured
      ? res.redirect(loginUrl(String(req.query.returnTo || '/')))
      : res.status(503).send('ยังไม่ได้ตั้งค่า CENTRAL_PORTAL_URL')
  ));

  app.get('/auth/logout', (_req, res) => (
    configured ? res.redirect(new URL('/auth/logout', portal).href) : res.sendStatus(503)
  ));

  const PUBLIC_ICON_PATHS = new Set([
    '/apple-touch-icon.png',
    '/apple-touch-icon-precomposed.png',
    '/icon-512.png',
    '/manifest.json',
    '/favicon.ico'
  ]);

  const cacheTtlMs = Math.max(0, Number(env.SSO_CACHE_TTL_MS ?? 15000) || 0);
  const verifyCache = new Map();
  const inflightVerify = new Map();
  const tokenKey = token => createHash('sha256').update(String(token)).digest('hex');

  function rememberVerifiedUser(key, user) {
    if (cacheTtlMs <= 0) return;
    if (verifyCache.size >= 256) {
      const oldestKey = verifyCache.keys().next().value;
      if (oldestKey !== undefined) verifyCache.delete(oldestKey);
    }
    verifyCache.set(key, {
      user: {
        id: user.id,
        username: user.username,
        role: user.role || 'user',
        name: user.name || user.display_name || '',
        display_name: user.display_name || ''
      },
      expiresAt: Date.now() + cacheTtlMs
    });
  }

  async function verifyPortalToken(token) {
    const key = tokenKey(token);
    if (cacheTtlMs > 0) {
      const cached = verifyCache.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        return { ok: true, user: { ...cached.user }, cached: true };
      }
      if (cached) verifyCache.delete(key);
    }
    const existing = inflightVerify.get(key);
    if (existing) {
      const res = await existing;
      return res.ok ? { ok: true, user: { ...res.user } } : res;
    }

    const promise = (async () => {
      try {
        const result = await fetchImpl(new URL('/api/sso/verify', verifyBase), {
          headers: { authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
          redirect: 'error'
        });
        if (result.status === 401 || result.status === 403) {
          return { ok: false, status: 401, error: 'SESSION_EXPIRED' };
        }
        if (!result.ok) {
          return { ok: false, status: 503, error: 'PORTAL_UNAVAILABLE' };
        }
        const user = await result.json();
        if (user.authenticated !== true || user.id == null || !user.username) {
          return { ok: false, status: 401, error: 'INVALID_SESSION' };
        }
        const cleanUser = {
          id: user.id,
          username: user.username,
          role: user.role || 'user',
          name: user.name || user.display_name || '',
          display_name: user.display_name || ''
        };
        rememberVerifiedUser(key, cleanUser);
        return { ok: true, user: cleanUser };
      } catch {
        return { ok: false, status: 503, error: 'PORTAL_UNAVAILABLE' };
      } finally {
        inflightVerify.delete(key);
      }
    })();

    inflightVerify.set(key, promise);
    const out = await promise;
    return out.ok ? { ok: true, user: { ...out.user } } : out;
  }

  app.use(async (req, res, next) => {
    if ((req.method === 'GET' || req.method === 'HEAD') && PUBLIC_ICON_PATHS.has(req.path)) {
      return next();
    }
    const origin = req.headers?.origin;
    if (origin && allowedOrigins.has(origin) && origin !== publicBase.origin) {
      res.setHeader?.('Access-Control-Allow-Origin', origin);
      res.setHeader?.('Access-Control-Allow-Credentials', 'true');
      res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader?.('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }

    const reject = (status, error) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/bff/')) {
        return res.status(status).json({ authenticated: false, error, loginUrl: '/auth/login', portalUrl: portal || null });
      }
      if (status === 401) return res.redirect(loginUrl(req.originalUrl));
      return res.status(status).send('เชื่อมต่อ Portal ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    };

    if (!configured) return reject(503, 'SSO_NOT_CONFIGURED');

    const authHeader = req.headers?.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader);
    const bearerToken = bearerMatch ? bearerMatch[1].trim() : null;
    const token = req.cookies?.sso_token || bearerToken;
    if (!token || typeof token !== 'string') return reject(401, 'LOGIN_REQUIRED');

    const verified = await verifyPortalToken(token);
    if (!verified.ok) return reject(verified.status, verified.error);

    req.user = verified.user;
    req.ssoToken = token;

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: 'INVALID_ORIGIN' });
    }
    next();
  });

  return { configured, portalUrl: portal || null, loginUrl, allowedOrigins };
}

module.exports = { installSSO };
