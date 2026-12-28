import express from 'express';
import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth, setSessionCookie, clearSessionCookie } from '../auth/authAdapter.js';
import { hashPassword, verifyPassword } from '../auth/authUtils.js';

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
  if (config.authMode === 'open') {
    return res.json({ authMode: 'open', user: req.user, inviteRequired: false });
  }
  if (!req.user) {
    return res.status(401).json({
      error: 'No hay sesión activa.',
      authMode: config.authMode,
      inviteRequired: Boolean(config.inviteCode),
    });
  }
  res.json({
    authMode: config.authMode,
    user: req.user,
    inviteRequired: Boolean(config.inviteCode),
  });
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
