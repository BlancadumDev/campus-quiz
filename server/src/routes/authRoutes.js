import crypto from 'node:crypto';
import express from 'express';
import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth, setSessionCookie, clearSessionCookie } from '../auth/authAdapter.js';
import { hashPassword, verifyPassword, parseCookies } from '../auth/authUtils.js';

function isGoogleEnabled() {
  return Boolean(config.googleClientId && config.googleClientSecret);
}

function getBaseUrl(req) {
  if (config.publicUrl) return config.publicUrl.replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${proto}://${host}`;
}

function sanitizeNextPath(raw) {
  const s = String(raw || '').trim();
  if (!s.startsWith('/') || s.startsWith('//')) return '/tests';
  return s;
}

export const authRouter = express.Router();

const rateBuckets = new Map();

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) return String(xff).split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ keyPrefix, maxAttempts, windowMs, message }) {
  return (req, res, next) => {
    const key = `${keyPrefix}:${getClientIp(req)}`;
    const now = Date.now();
    const existing = rateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > maxAttempts) {
      const waitMin = Math.max(1, Math.ceil((existing.resetAt - now) / 60000));
      return res.status(429).json({
        error: `${message} Inténtalo de nuevo en ${waitMin} min.`,
      });
    }
    return next();
  };
}

const loginLimiter = createRateLimiter({
  keyPrefix: 'login',
  maxAttempts: 10,
  windowMs: 15 * 60 * 1000,
  message: 'Demasiados intentos de inicio de sesión.',
});

const registerLimiter = createRateLimiter({
  keyPrefix: 'register',
  maxAttempts: 5,
  windowMs: 60 * 60 * 1000,
  message: 'Demasiados registros desde tu conexión.',
});

function validatePasswordStrength(password) {
  if (password.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!/[a-z]/.test(password)) return 'La contraseña debe incluir al menos una letra minúscula.';
  if (!/[A-Z]/.test(password)) return 'La contraseña debe incluir al menos una letra mayúscula.';
  if (!/[0-9]/.test(password)) return 'La contraseña debe incluir al menos un número.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'La contraseña debe incluir al menos un símbolo (ej. !@#$%).';
  return null;
}

authRouter.get('/me', (req, res) => {
  const googleEnabled = isGoogleEnabled();
  if (config.authMode === 'open') {
    return res.json({ authMode: 'open', user: req.user, inviteRequired: false, googleEnabled });
  }
  if (!req.user) {
    return res.status(401).json({
      error: 'No hay sesión activa.',
      authMode: config.authMode,
      inviteRequired: Boolean(config.inviteCode),
      googleEnabled,
    });
  }
  res.json({
    authMode: config.authMode,
    user: req.user,
    inviteRequired: Boolean(config.inviteCode),
    googleEnabled,
  });
});

// ---- Google OAuth 2.0 ----

authRouter.get('/google', (req, res) => {
  if (!isGoogleEnabled()) {
    return res.status(503).json({ error: 'El inicio de sesión con Google no está configurado.' });
  }
  const state = crypto.randomBytes(16).toString('hex');
  const nextPath = sanitizeNextPath(req.query.next);
  const stateCookie = Buffer.from(JSON.stringify({ state, next: nextPath })).toString('base64url');
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';

  res.append(
    'Set-Cookie',
    `cq_oauth_state=${encodeURIComponent(stateCookie)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${isSecure ? '; Secure' : ''}`
  );

  const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: config.googleClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get('/google/callback', async (req, res) => {
  if (!isGoogleEnabled()) {
    return res.redirect('/entrar?error=google_disabled');
  }

  const code = String(req.query.code || '');
  const returnedState = String(req.query.state || '');
  const cookies = parseCookies(req.headers.cookie);
  const rawStateCookie = cookies.cq_oauth_state;

  // Limpiar cookie temporal de estado
  res.append('Set-Cookie', 'cq_oauth_state=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');

  if (!code || !returnedState || !rawStateCookie) {
    return res.redirect('/entrar?error=google_cancelled');
  }

  let stored;
  try {
    stored = JSON.parse(Buffer.from(rawStateCookie, 'base64url').toString('utf-8'));
  } catch {
    return res.redirect('/entrar?error=google_state');
  }

  const a = Buffer.from(String(stored?.state || ''));
  const b = Buffer.from(returnedState);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.redirect('/entrar?error=google_state');
  }

  try {
    const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.id_token) {
      return res.redirect('/entrar?error=google_token');
    }

    const infoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`
    );
    const info = await infoRes.json();
    if (
      !infoRes.ok ||
      info.aud !== config.googleClientId ||
      info.email_verified !== 'true' ||
      !info.email ||
      !info.sub
    ) {
      return res.redirect('/entrar?error=google_verify');
    }

    const user = quizRepository.findOrCreateGoogleUser({
      googleId: info.sub,
      name: info.name || info.given_name || info.email.split('@')[0],
      email: info.email,
    });

    setSessionCookie(req, res, user);
    res.redirect(sanitizeNextPath(stored.next));
  } catch {
    res.redirect('/entrar?error=google_error');
  }
});

authRouter.post('/register', registerLimiter, (req, res) => {
  const { name, email, password, confirmPassword, inviteCode, website } = req.body || {};

  // Honeypot anti-bot
  if (website && String(website).trim()) {
    return res.status(400).json({ error: 'Solicitud no válida.' });
  }

  // Código de invitación opcional (solo si está configurado INVITE_CODE en el servidor)
  if (config.inviteCode && String(inviteCode || '').trim() !== config.inviteCode) {
    return res.status(403).json({ error: 'Código de invitación incorrecto.' });
  }

  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ error: 'Introduce tu nombre (mínimo 2 caracteres).' });
  }
  if (cleanName.length > 60) {
    return res.status(400).json({ error: 'El nombre es demasiado largo (máximo 60 caracteres).' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Introduce un email válido.' });
  }

  const strengthError = validatePasswordStrength(cleanPassword);
  if (strengthError) {
    return res.status(400).json({ error: strengthError });
  }
  if (confirmPassword !== undefined && cleanPassword !== String(confirmPassword)) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }
  if (quizRepository.getUserByEmail(cleanEmail)) {
    return res.status(409).json({ error: 'Ya existe una cuenta con ese email.' });
  }

  const user = quizRepository.createUser({
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(cleanPassword),
  });
  setSessionCookie(req, res, user);
  res.status(201).json({ user: quizRepository.sanitizeUser(user) });
});

authRouter.post('/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: 'Introduce email y contraseña.' });
  }

  const user = quizRepository.getUserByEmail(cleanEmail);
  if (!user || !verifyPassword(cleanPassword, user.passwordHash)) {
    return res.status(401).json({ error: 'Email o contraseña incorrectos.' });
  }

  setSessionCookie(req, res, user);
  res.json({ user: quizRepository.sanitizeUser(user) });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.post('/token/rotate', requireAuth, (req, res) => {
  if (config.authMode === 'open') {
    return res.status(400).json({ error: 'No disponible en modo abierto.' });
  }
  const apiToken = quizRepository.rotateApiToken(req.user.id);
  if (!apiToken) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }
  res.json({ apiToken });
});
