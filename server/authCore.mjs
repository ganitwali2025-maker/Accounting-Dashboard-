import crypto from 'node:crypto';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

export const SESSION_COOKIE_NAME = 'dataorbit_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_MAX_ATTEMPTS = 15;
const MAX_BODY_BYTES = 1024 * 1024;

/** @type {Map<string, { count: number; resetAt: number }>} */
const loginRateLimiter = new Map();

function readEnvFile() {
  const envPath = path.resolve(process.cwd(), '.env');
  try {
    if (fs.existsSync(envPath)) {
      return dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    }
  } catch {
    // ignore malformed .env
  }
  return {};
}

function getAuthSecret() {
  const fileEnv = readEnvFile();
  const explicit = (fileEnv.AUTH_SECRET ?? process.env.AUTH_SECRET ?? '').trim();
  if (explicit) return explicit;
  const fallbackSeed =
    (fileEnv.GOOGLE_SCRIPT_TOKEN ?? process.env.GOOGLE_SCRIPT_TOKEN ?? '').trim() ||
    'dataorbit-local-session-signing-key-v1';
  return crypto.createHash('sha256').update(`auth::${fallbackSeed}`).digest('hex');
}

export function applySecurityHeaders(res) {
  if (!res || typeof res.setHeader !== 'function') return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function sendJson(res, statusCode, payload) {
  applySecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    const t = req.body.trim();
    return t ? JSON.parse(t) : {};
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) throw new Error('Payload too large.');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function parseCookies(req) {
  const raw = req.headers?.cookie;
  const out = {};
  if (!raw || typeof raw !== 'string') return out;
  for (const part of raw.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function signPayload(payloadObj) {
  const bodyB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(bodyB64)
    .digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const bodyB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!bodyB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(bodyB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;
    if (!parsed.userId || typeof parsed.userId !== 'string') return null;
    return {
      userId: parsed.userId,
      role: parsed.role === 'admin' ? 'admin' : 'user',
      paytrack: Boolean(parsed.paytrack),
      gstDesk: Boolean(parsed.gstDesk),
      loanDesk: Boolean(parsed.loanDesk),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function verifySessionFromRequest(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  return verifySessionToken(token);
}

function isHttpsRequest(req) {
  const proto = req.headers?.['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.toLowerCase().includes('https')) return true;
  return Boolean(req.socket?.encrypted);
}

function setSessionCookie(req, res, token) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const rec = loginRateLimiter.get(ip);
  if (!rec || rec.resetAt <= now) {
    return { blocked: false };
  }
  if (rec.count >= RATE_MAX_ATTEMPTS) {
    return { blocked: true, retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
  }
  return { blocked: false };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const rec = loginRateLimiter.get(ip);
  if (!rec || rec.resetAt <= now) {
    loginRateLimiter.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

function clearFailedAttempts(ip) {
  loginRateLimiter.delete(ip);
}

/**
 * Connect/Express/Vercel middleware mounted at /api/auth.
 */
export function createAuthMiddleware() {
  return async function authMiddleware(req, res, next) {
    const rawUrl = (req.url || '/').split('?')[0].replace(/^\/api\/auth\b/i, '');
    const route = rawUrl.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && route === '/session') {
        const session = verifySessionFromRequest(req);
        if (!session) {
          sendJson(res, 200, { ok: true, authenticated: false, user: null });
          return;
        }
        sendJson(res, 200, { ok: true, authenticated: true, user: session });
        return;
      }

      if (method === 'POST' && route === '/logout') {
        clearSessionCookie(req, res);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'POST' && route === '/login') {
        const ip = getClientIp(req);
        const rate = checkRateLimit(ip);
        if (rate.blocked) {
          sendJson(res, 429, {
            ok: false,
            error: `Too many login attempts. Try again in ${rate.retryAfterSec}s.`,
          });
          return;
        }

        const body = await readJsonBody(req);
        const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
        const role = body.role === 'admin' ? 'admin' : 'user';
        const verifiedOnClient = Boolean(body.verified);

        if (!userId || !verifiedOnClient) {
          recordFailedAttempt(ip);
          sendJson(res, 401, { ok: false, error: 'Invalid credentials.' });
          return;
        }

        // Optional server-side admin password override via .env ADMIN_PASSWORD
        const fileEnv = readEnvFile();
        const serverAdminPass = (fileEnv.ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD ?? '').trim();
        if (
          serverAdminPass &&
          userId.toLowerCase() === 'admin' &&
          typeof body.password === 'string' &&
          body.password !== serverAdminPass
        ) {
          recordFailedAttempt(ip);
          sendJson(res, 401, { ok: false, error: 'Invalid Admin password.' });
          return;
        }

        clearFailedAttempts(ip);
        const sessionPayload = {
          userId,
          role,
          paytrack: body.paytrack !== false,
          gstDesk: Boolean(body.gstDesk),
          loanDesk: Boolean(body.loanDesk),
          exp: Date.now() + SESSION_TTL_MS,
        };
        const token = signPayload(sessionPayload);
        setSessionCookie(req, res, token);
        sendJson(res, 200, { ok: true, authenticated: true, user: sessionPayload });
        return;
      }

      if (typeof next === 'function') {
        next();
        return;
      }
      sendJson(res, 404, { ok: false, error: `Unknown auth route: ${method} ${route}` });
    } catch (err) {
      sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : 'Auth middleware failure.',
      });
    }
  };
}
