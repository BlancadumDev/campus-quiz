import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { parseCookies, verifySessionToken, signSessionToken } from './authUtils.js';

export function resolveUserFromHeaders(headers = {}) {
  if (config.authMode === 'open') {
    return {
      id: 'guest-host',
      name: 'Anfitrión',
      email: 'guest@local',
      role: 'host',
      authType: 'open',
    };
  }

  // 1. API Token via Authorization: Bearer <token> or x-api-token
  const authHeader = headers.authorization || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const apiToken = bearer || headers['x-api-token'] || null;
  if (apiToken) {
    const userByToken = quizRepository.getUserByApiToken(apiToken);
    if (userByToken) {
      return { ...quizRepository.sanitizeUser(userByToken), role: 'host', authType: 'token' };
    }
  }

  // 2. Session JWT via HttpOnly cookie
  const cookies = parseCookies(headers.cookie);
  const sessionToken = cookies[config.sessionCookieName];
  if (sessionToken) {
    const payload = verifySessionToken(sessionToken, quizRepository.getAuthSecret());
    if (payload?.sub) {
      const user = quizRepository.getUserById(payload.sub);
      if (user) {
        return { ...quizRepository.sanitizeUser(user), role: 'host', authType: 'cookie' };
      }
    }
  }

  return null;
}

export function attachAuthContext(req, _res, next) {
  req.user = resolveUserFromHeaders(req.headers);
  return next();
}

export function requireAuth(req, res, next) {
  if (config.authMode === 'open') return next();
  if (!req.user) {
    return res.status(401).json({ error: 'Necesitas iniciar sesión para realizar esta acción.' });
  }
  return next();
}

export function setSessionCookie(req, res, user) {
  const token = signSessionToken({ sub: user.id, email: user.email }, quizRepository.getAuthSecret());
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${config.sessionCookieName}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${60 * 60 * 24 * 7}`,
  ];
  if (isSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${config.sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  );
}
