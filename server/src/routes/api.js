import express from 'express';
import { getLocalIp, config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth, setSessionCookie, clearSessionCookie } from '../auth/authAdapter.js';
import { hashPassword, verifyPassword } from '../auth/authUtils.js';

export const apiRouter = express.Router();

function getOwnerId(req) {
  return config.authMode === 'open' ? null : req.user?.id || null;
}

// Info pública del servidor
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    authMode: config.authMode,
    localIp: getLocalIp(),
  });
});

apiRouter.get('/network-info', (req, res) => {
  const localIp = getLocalIp();
  const port = req.socket.localPort || config.port;
  res.json({ localIp, port });
});

// ---- Autenticación y limitador en memoria ----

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

apiRouter.get('/auth/me', (req, res) => {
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

apiRouter.post('/auth/register', registerLimiter, (req, res) => {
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

apiRouter.post('/auth/login', loginLimiter, (req, res) => {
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

apiRouter.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.post('/auth/token/rotate', requireAuth, (req, res) => {
  if (config.authMode === 'open') {
    return res.status(400).json({ error: 'No disponible en modo abierto.' });
  }
  const apiToken = quizRepository.rotateApiToken(req.user.id);
  if (!apiToken) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }
  res.json({ apiToken });
});

// ---- Asignaturas (protegidas) ----

apiRouter.get('/subjects', requireAuth, (req, res) => {
  res.json(quizRepository.listSubjects(getOwnerId(req)));
});

apiRouter.post('/subjects', requireAuth, (req, res) => {
  const { name, color, description } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'El nombre de la asignatura es obligatorio.' });
  }
  const created = quizRepository.createSubject({
    name,
    color,
    description,
    ownerId: getOwnerId(req),
  });
  res.status(201).json(created);
});

apiRouter.put('/subjects/reorder', requireAuth, (req, res) => {
  const { orderedIds } = req.body || {};
  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'Se esperaba un array orderedIds.' });
  }
  const updated = quizRepository.reorderSubjects(orderedIds, getOwnerId(req));
  res.json(updated);
});

apiRouter.put('/subjects/:id', requireAuth, (req, res) => {
  const updated = quizRepository.updateSubject(req.params.id, req.body || {}, getOwnerId(req));
  if (!updated) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json(updated);
});

apiRouter.delete('/subjects/:id', requireAuth, (req, res) => {
  const ok = quizRepository.deleteSubject(req.params.id, getOwnerId(req));
  if (!ok) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json({ ok: true });
});

// ---- Quizzes (protegidos) ----

apiRouter.get('/quizzes', requireAuth, (req, res) => {
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  res.json(quizRepository.listQuizzes(subjectId, getOwnerId(req)));
});

apiRouter.get('/quizzes/:id', requireAuth, (req, res) => {
  const quiz = quizRepository.getQuiz(req.params.id, getOwnerId(req));
  if (!quiz) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(quiz);
});

function normalizeImportedQuestion(raw, defaultCategory = '') {
  if (!raw || typeof raw !== 'object') return null;
  const text = String(raw.text ?? raw.question ?? '').trim();
  const rawOptions = Array.isArray(raw.options)
    ? raw.options
    : Array.isArray(raw.answers)
      ? raw.answers
      : [];
  const options = rawOptions.slice(0, 4).map((o) => String(o ?? '').trim());
  while (options.length < 4) options.push('');

  let rawCorrect = raw.correctIndex ?? raw.correct_index ?? raw.correctOption ?? raw.correct_option ?? 0;
  if (Array.isArray(rawCorrect)) rawCorrect = rawCorrect[0] ?? 0;
  const correctIndex = Math.min(3, Math.max(0, Number(rawCorrect) || 0));

  const timeLimit = Number(raw.timeLimit ?? raw.time_limit ?? 20) || 20;
  const points = Number(raw.points ?? 1000) || 1000;
  const category = String(raw.category ?? raw.eac ?? defaultCategory ?? '').trim();

  if (!text || options.filter(Boolean).length < 2) return null;
  return { text, options, correctIndex, timeLimit, points, ...(category ? { category } : {}) };
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shuffleQuestionOptions(q) {
  const tagged = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correctIndex }));
  const shuffled = shuffleArray(tagged);
  const newCorrect = shuffled.findIndex((item) => item.isCorrect);
  return {
    ...q,
    options: shuffled.map((item) => item.text),
    correctIndex: newCorrect >= 0 ? newCorrect : 0,
  };
}

function resolveOrCreateSubject({ subjectId, subjectName, ownerId }) {
  if (subjectId && quizRepository.getSubject(subjectId, ownerId)) {
    return subjectId;
  }
  const cleanName = String(subjectName || '').trim();
  if (cleanName) {
    const existing = quizRepository
      .listSubjects(ownerId)
      .find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) return existing.id;
    const created = quizRepository.createSubject({ name: cleanName, ownerId });
    return created.id;
  }
  return null;
}

apiRouter.post('/quizzes/import', requireAuth, (req, res) => {
  const ownerId = getOwnerId(req);
  const body = req.body;
  if (!body || (typeof body !== 'object' && !Array.isArray(body))) {
    return res.status(400).json({ error: 'El JSON debe ser un test, un array de tests o { quizzes: [...] }.' });
  }

  const defaultSubjectId = Array.isArray(body) ? null : body.subjectId || null;
  const defaultSubjectName = Array.isArray(body) ? null : body.subjectName || body.subject || null;

  const rawQuizzes = Array.isArray(body)
    ? body
    : Array.isArray(body.quizzes)
      ? body.quizzes
      : [body];

  if (rawQuizzes.length === 0) {
    return res.status(400).json({ error: 'No se encontró ningún test para importar.' });
  }

  const imported = [];
  const errors = [];

  rawQuizzes.forEach((rawQuiz, idx) => {
    const label = rawQuiz?.title ? `"${rawQuiz.title}"` : `#${idx + 1}`;
    const title = String(rawQuiz?.title || '').trim();
    if (!title) {
      errors.push(`Test ${label}: falta el campo "title".`);
      return;
    }

    const defaultCategory = String(
      rawQuiz.category ?? rawQuiz.eac ?? (Array.isArray(body) ? '' : body.category ?? body.eac ?? '')
    ).trim();
    const questions = (Array.isArray(rawQuiz.questions) ? rawQuiz.questions : [])
      .map((q) => normalizeImportedQuestion(q, defaultCategory))
      .filter(Boolean);

    if (questions.length === 0) {
      errors.push(`Test ${label}: no tiene preguntas válidas (cada una necesita "text" y al menos 2 "options").`);
      return;
    }

    let resolvedSubjectId = resolveOrCreateSubject({
      subjectId: rawQuiz.subjectId || defaultSubjectId,
      subjectName:
        rawQuiz.subjectName ||
        (typeof rawQuiz.subject === 'string' ? rawQuiz.subject : null) ||
        defaultSubjectName,
      ownerId,
    });

    if (!resolvedSubjectId) {
      const firstSubject = quizRepository.listSubjects(ownerId)[0];
      resolvedSubjectId = firstSubject?.id || null;
    }

    if (!resolvedSubjectId) {
      errors.push(`Test ${label}: falta "subjectId" o "subjectName" y no hay asignaturas creadas.`);
      return;
    }

    const created = quizRepository.createQuiz({
      subjectId: resolvedSubjectId,
      title,
      description: String(rawQuiz.description || '').trim(),
      questions,
      ownerId,
    });
    imported.push(created);
  });

  if (imported.length === 0) {
    return res.status(400).json({
      error: errors.join(' ') || 'No se pudo importar ningún test.',
      errors,
    });
  }

  res.status(201).json({
    ok: true,
    importedCount: imported.length,
    quizzes: imported,
    errors,
  });
});

apiRouter.post('/quizzes/mix', requireAuth, (req, res) => {
  const ownerId = getOwnerId(req);
  const {
    subjectId,
    categories = [],
    limit = 0,
    shuffleQuestions = true,
    shuffleOptions = true,
    title,
  } = req.body || {};

  const subject = subjectId ? quizRepository.getSubject(subjectId, ownerId) : null;
  if (!subject) {
    return res.status(400).json({ error: 'Debes seleccionar una asignatura válida.' });
  }

  const subjectQuizzes = quizRepository.listQuizzes(subjectId, ownerId);
  const normalizedFilter = Array.isArray(categories)
    ? categories.map((c) => String(c || '').trim().toLowerCase())
    : [];

  let pool = [];
  for (const quiz of subjectQuizzes) {
    for (const q of quiz.questions || []) {
      const cat = String(q.category || '').trim();
      const catKey = cat ? cat.toLowerCase() : '__none__';
      if (normalizedFilter.length === 0 || normalizedFilter.includes(catKey)) {
        pool.push({ ...q, id: undefined });
      }
    }
  }

  if (pool.length === 0) {
    return res.status(400).json({ error: 'No hay preguntas disponibles con los filtros seleccionados.' });
  }

  if (shuffleQuestions) {
    pool = shuffleArray(pool);
  }
  const maxCount = Number(limit) > 0 ? Math.min(pool.length, Math.floor(Number(limit))) : pool.length;
  pool = pool.slice(0, maxCount);

  if (shuffleOptions) {
    pool = pool.map(shuffleQuestionOptions);
  }

  const catLabels =
    normalizedFilter.length > 0
      ? normalizedFilter.map((c) => (c === '__none__' ? 'Sin cat.' : c.toUpperCase())).join(' + ')
      : 'Todas';
  const generatedTitle =
    String(title || '').trim() || `Mix ${subject.name} (${catLabels}) · ${pool.length} preg.`;

  const created = quizRepository.createQuiz({
    subjectId,
    title: generatedTitle,
    description: `Test aleatorio generado desde ${subject.name} (${catLabels}).`,
    questions: pool,
    ownerId,
  });

  res.status(201).json(created);
});

apiRouter.post('/quizzes', requireAuth, (req, res) => {
  const ownerId = getOwnerId(req);
  const { subjectId, title, description, questions } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (!subjectId || !quizRepository.getSubject(subjectId, ownerId)) {
    return res.status(400).json({ error: 'Debes seleccionar una asignatura válida.' });
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'El test debe tener al menos una pregunta.' });
  }
  const created = quizRepository.createQuiz({ subjectId, title, description, questions, ownerId });
  res.status(201).json(created);
});

apiRouter.put('/quizzes/:id', requireAuth, (req, res) => {
  const ownerId = getOwnerId(req);
  const { title, subjectId, questions } = req.body || {};
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (subjectId !== undefined && !quizRepository.getSubject(subjectId, ownerId)) {
    return res.status(400).json({ error: 'Asignatura inválida.' });
  }
  if (questions !== undefined && (!Array.isArray(questions) || questions.length === 0)) {
    return res.status(400).json({ error: 'El test debe tener al menos una pregunta.' });
  }
  const updated = quizRepository.updateQuiz(req.params.id, req.body || {}, ownerId);
  if (!updated) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(updated);
});

apiRouter.delete('/quizzes/:id', requireAuth, (req, res) => {
  const ok = quizRepository.deleteQuiz(req.params.id, getOwnerId(req));
  if (!ok) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json({ ok: true });
});
