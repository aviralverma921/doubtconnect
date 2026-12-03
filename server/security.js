const crypto = require('node:crypto');
const { db } = require('./db');
const { getCurrentReleaseId } = require('./release');

const DEV_FALLBACK_SECRET = 'dev-only-insecure-secret-change-in-env';
const INSECURE_DEFAULTS = new Set([
  DEV_FALLBACK_SECRET,
  'change-this-to-a-long-random-secret-in-production',
]);
const rawSecret = (process.env.SESSION_SECRET || '').trim();
if (process.env.NODE_ENV === 'production') {
  if (!rawSecret || INSECURE_DEFAULTS.has(rawSecret) || rawSecret.length < 32) {
    throw new Error('FATAL: SESSION_SECRET must be set to a secure random string (>= 32 chars) in production.');
  }
}
const SESSION_SECRET = rawSecret || DEV_FALLBACK_SECRET;
const COOKIE_NAME = 'dc_session';

function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashToken(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

function signSession(userId, rememberMe = false, releaseOverride) {
  const exp = Date.now() + (rememberMe ? 30 : 1) * 24 * 60 * 60 * 1000;
  const rel = releaseOverride || getCurrentReleaseId();
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp, rel })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, maxAge: (rememberMe ? 30 : 1) * 24 * 60 * 60 * 1000 };
}

function verifySessionDetailed(token) {
  if (!token || !token.includes('.')) return { valid: false, reason: 'invalid' };
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { valid: false, reason: 'invalid' };
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.uid || Date.now() > data.exp) return { valid: false, reason: 'expired' };
    const currentRelease = getCurrentReleaseId();
    if (!data.rel || data.rel !== currentRelease) {
      return { valid: false, reason: 'release_updated', uid: data.uid };
    }
    return { valid: true, data };
  } catch {
    return { valid: false, reason: 'invalid' };
  }
}

function verifySession(token) {
  const result = verifySessionDetailed(token);
  return result.valid ? result.data : null;
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function setSessionCookie(res, userId, rememberMe = false) {
  const { token, maxAge } = signSession(userId, rememberMe);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge,
    path: '/',
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

async function attachUser(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[COOKIE_NAME];
    if (rawToken) {
      const check = verifySessionDetailed(rawToken);
      if (check.valid) {
        const user = await db.get(
          'SELECT id, email, username, full_name, role, provider, telegram_id, email_verified, avatar_url, created_at FROM users WHERE id = ?',
          [check.data.uid]
        );
        if (user) req.user = user;
      } else if (check.reason === 'release_updated') {
        req.sessionInvalidatedByRelease = true;
        clearSessionCookie(res);
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) {
    if (req.sessionInvalidatedByRelease) {
      return res.status(401).json({
        error: 'Welcome to the updated DoubtConnect! Please log in again to continue.',
        code: 'RELEASE_UPDATED',
      });
    }
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

function requireVerified(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!req.user.email_verified) return res.status(403).json({ error: 'Email verification required before accessing this feature' });
  next();
}

function verifyTelegramAuth(data, botToken) {
  if (!data || typeof data !== 'object' || !botToken) return false;
  if (!data.id || !/^[1-9]\d{0,18}$/.test(String(data.id))) return false;
  if (!data.auth_date || !/^\d{1,12}$/.test(String(data.auth_date))) return false;
  if (!data.hash || !/^[0-9a-f]{64}$/i.test(String(data.hash))) return false;

  const age = Math.floor(Date.now() / 1000) - Number(data.auth_date);
  if (Number.isNaN(age) || age > 86400 || age < -300) return false;

  const checkString = Object.keys(data)
    .filter((k) => k !== 'hash' && data[k] !== undefined && data[k] !== null && data[k] !== '')
    .sort()
    .map((k) => `${k}=${data[k]}`)
    .join('\n');
  const secret = crypto.createHash('sha256').update(botToken).digest();
  const hmac = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  const a = Buffer.from(hmac, 'hex');
  const b = Buffer.from(String(data.hash), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  uid,
  hashPassword,
  verifyPassword,
  hashToken,
  parseCookies,
  signSession,
  verifySession,
  verifySessionDetailed,
  setSessionCookie,
  clearSessionCookie,
  attachUser,
  requireAuth,
  requireVerified,
  verifyTelegramAuth,
};
