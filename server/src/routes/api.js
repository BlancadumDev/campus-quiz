import express from 'express';
import { getLocalIp, config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';

export const apiRouter = express.Router();

// Info del servidor para que el anfitrión construya la URL del código QR en red local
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

// ---- Asignaturas ----

apiRouter.get('/subjects', (_req, res) => {
  res.json(quizRepository.listSubjects());
});

apiRouter.post('/subjects', (req, res) => {
  const { name, color, description } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'El nombre de la asignatura es obligatorio.' });
  }
  const created = quizRepository.createSubject({ name, color, description });
  res.status(201).json(created);
});

apiRouter.put('/subjects/:id', (req, res) => {
  const updated = quizRepository.updateSubject(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json(updated);
});

apiRouter.delete('/subjects/:id', (req, res) => {
  const ok = quizRepository.deleteSubject(req.params.id);
  if (!ok) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json({ ok: true });
});

// ---- Quizzes ----

apiRouter.get('/quizzes', (req, res) => {
  const subjectId = req.query.subjectId ? String(req.query.subjectId) : null;
  res.json(quizRepository.listQuizzes(subjectId));
});

apiRouter.get('/quizzes/:id', (req, res) => {
  const quiz = quizRepository.getQuiz(req.params.id);
  if (!quiz) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(quiz);
});

function normalizeImportedQuestion(raw) {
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

  if (!text || options.filter(Boolean).length < 2) return null;
  return { text, options, correctIndex, timeLimit, points };
}

function resolveOrCreateSubject({ subjectId, subjectName }) {
  if (subjectId && quizRepository.getSubject(subjectId)) {
    return subjectId;
  }
  const cleanName = String(subjectName || '').trim();
  if (cleanName) {
    const existing = quizRepository
      .listSubjects()
      .find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) return existing.id;
    const created = quizRepository.createSubject({ name: cleanName });
    return created.id;
  }
  return null;
}

apiRouter.post('/quizzes/import', (req, res) => {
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

    const questions = (Array.isArray(rawQuiz.questions) ? rawQuiz.questions : [])
      .map(normalizeImportedQuestion)
      .filter(Boolean);

    if (questions.length === 0) {
      errors.push(`Test ${label}: no tiene preguntas válidas (cada una necesita "text" y al menos 2 "options").`);
      return;
    }

    let resolvedSubjectId = resolveOrCreateSubject({
      subjectId: rawQuiz.subjectId || defaultSubjectId,
      subjectName: rawQuiz.subjectName || (typeof rawQuiz.subject === 'string' ? rawQuiz.subject : null) || defaultSubjectName,
    });

    if (!resolvedSubjectId) {
      const firstSubject = quizRepository.listSubjects()[0];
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

apiRouter.post('/quizzes', (req, res) => {
  const { subjectId, title, description, questions } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (!subjectId || !quizRepository.getSubject(subjectId)) {
    return res.status(400).json({ error: 'Debes seleccionar una asignatura válida.' });
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: 'El test debe tener al menos una pregunta.' });
  }
  const created = quizRepository.createQuiz({ subjectId, title, description, questions });
  res.status(201).json(created);
});

apiRouter.put('/quizzes/:id', (req, res) => {
  const { title, subjectId, questions } = req.body || {};
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: 'El título del test es obligatorio.' });
  }
  if (subjectId !== undefined && !quizRepository.getSubject(subjectId)) {
    return res.status(400).json({ error: 'Asignatura inválida.' });
  }
  if (questions !== undefined && (!Array.isArray(questions) || questions.length === 0)) {
    return res.status(400).json({ error: 'El test debe tener al menos una pregunta.' });
  }
  const updated = quizRepository.updateQuiz(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json(updated);
});

apiRouter.delete('/quizzes/:id', (req, res) => {
  const ok = quizRepository.deleteQuiz(req.params.id);
  if (!ok) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }
  res.json({ ok: true });
});
