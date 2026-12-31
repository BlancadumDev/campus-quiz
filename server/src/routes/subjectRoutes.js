import express from 'express';
import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth } from '../auth/authAdapter.js';

export const subjectRouter = express.Router();

function getOwnerId(req) {
  return config.authMode === 'open' ? null : req.user?.id || null;
}

subjectRouter.use(requireAuth);

subjectRouter.get('/', (req, res) => {
  res.json(quizRepository.listSubjects(getOwnerId(req)));
});

subjectRouter.post('/', (req, res) => {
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

subjectRouter.put('/reorder', (req, res) => {
  const { orderedIds } = req.body || {};
  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'Se esperaba un array orderedIds.' });
  }
  const updated = quizRepository.reorderSubjects(orderedIds, getOwnerId(req));
  res.json(updated);
});

subjectRouter.put('/:id', (req, res) => {
  if (req.body?.name !== undefined && !String(req.body.name ?? '').trim()) {
    return res.status(400).json({ error: 'El nombre de la asignatura es obligatorio.' });
  }
  const updated = quizRepository.updateSubject(req.params.id, req.body || {}, getOwnerId(req));
  if (!updated) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json(updated);
});

subjectRouter.delete('/:id', (req, res) => {
  const ok = quizRepository.deleteSubject(req.params.id, getOwnerId(req));
  if (!ok) {
    return res.status(404).json({ error: 'Asignatura no encontrada.' });
  }
  res.json({ ok: true });
});
