import express from 'express';
import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth } from '../auth/authAdapter.js';
import { shuffleArray, shuffleQuestionOptions } from '../utils/shuffle.js';

export const quizRouter = express.Router();

function getOwnerId(req) {
  return config.authMode === 'open' ? null : req.user?.id || null;
}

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

  const explanation = String(raw.explanation ?? raw.explicacion ?? '').trim();

  if (!text || options.filter(Boolean).length < 2) return null;
  return {
    text,
    options,
    correctIndex,
    timeLimit,
    points,
    ...(category ? { category } : {}),
    ...(explanation ? { explanation } : {}),
  };
}

function getQuestionsError(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return 'El test debe tener al menos una pregunta.';
  }
  if (questions.some((q) => !q || typeof q !== 'object' || Array.isArray(q))) {
    return 'Hay preguntas con un formato no válido.';
  }
  return null;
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

quizRouter.use(requireAuth);

quizRouter.get('/', (req, res) => {
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  res.json(quizRepository.listQuizzes(subjectId, getOwnerId(req)));
});

quizRouter.get('/public/friends', (req, res) => {
  const userId = getOwnerId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Debes estar autenticado.' });
  }
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  res.json(quizRepository.listFriendPublicQuizzes(userId, subjectId));
});

quizRouter.post('/import', (req, res) => {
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

quizRouter.post('/mix', (req, res) => {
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

  if (shuffleQuestions) pool = shuffleArray(pool);
  const maxCount = Number(limit) > 0 ? Math.min(pool.length, Math.floor(Number(limit))) : pool.length;
  pool = pool.slice(0, maxCount);
  if (shuffleOptions) pool = pool.map(shuffleQuestionOptions);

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

quizRouter.get('/:id', (req, res) => {
  const quiz = quizRepository.getQuiz(req.params.id, getOwnerId(req));
  if (!quiz) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(quiz);
});

quizRouter.post('/', (req, res) => {
  const ownerId = getOwnerId(req);
  const { subjectId, title, description, questions, isPublic, sharedSubjectIds } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (!subjectId || !quizRepository.getSubject(subjectId, ownerId)) {
    return res.status(400).json({ error: 'Debes seleccionar una asignatura válida.' });
  }
  const questionsError = getQuestionsError(questions);
  if (questionsError) {
    return res.status(400).json({ error: questionsError });
  }
  const created = quizRepository.createQuiz({
    subjectId,
    title,
    description,
    questions,
    ownerId,
    isPublic: isPublic !== false, // true por defecto
    sharedSubjectIds: Array.isArray(sharedSubjectIds) && sharedSubjectIds.length > 0 ? sharedSubjectIds : [subjectId], // compartir con su asignatura por defecto
  });
  res.status(201).json(created);
});

quizRouter.put('/:id', (req, res) => {
  const ownerId = getOwnerId(req);
  const { title, subjectId, questions, isPublic, sharedSubjectIds } = req.body || {};
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (subjectId !== undefined && !quizRepository.getSubject(subjectId, ownerId)) {
    return res.status(400).json({ error: 'Asignatura inválida.' });
  }
  const questionsError = questions === undefined ? null : getQuestionsError(questions);
  if (questionsError) {
    return res.status(400).json({ error: questionsError });
  }
  const patch = { ...req.body };
  if (isPublic !== undefined) patch.isPublic = Boolean(isPublic);
  if (sharedSubjectIds !== undefined) patch.sharedSubjectIds = Array.isArray(sharedSubjectIds) ? sharedSubjectIds : [];
  const updated = quizRepository.updateQuiz(req.params.id, patch, ownerId);
  if (!updated) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(updated);
});

quizRouter.delete('/:id', (req, res) => {
  const ok = quizRepository.deleteQuiz(req.params.id, getOwnerId(req));
  if (!ok) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json({ ok: true });
});
