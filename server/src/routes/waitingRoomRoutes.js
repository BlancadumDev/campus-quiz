import express from 'express';
import { requireAuth } from '../auth/authAdapter.js';
import { waitingRoomRepository } from '../repositories/waitingRoomRepository.js';
import { quizRepository } from '../repositories/quizRepository.js';

export const waitingRoomRouter = express.Router();

function getOwnerId(req) {
  return req.user?.id || null;
}

// POST /waiting-rooms - Crear nueva sala de espera
waitingRoomRouter.post('/', requireAuth, (req, res) => {
  const userId = getOwnerId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Debes estar autenticado.' });
  }

  const { quizId } = req.body;
  if (!quizId) {
    return res.status(400).json({ error: 'quizId es requerido.' });
  }

  const quiz = quizRepository.getQuiz(quizId, userId);
  if (!quiz) {
    return res.status(404).json({ error: 'Test no encontrado.' });
  }

  const user = quizRepository.getUserById(userId);
  const hostName = user?.name || 'Anónimo';

  const result = waitingRoomRepository.createSession(quizId, userId, hostName);
  res.status(201).json(result);
});

// GET /waiting-rooms/:code - Obtener información de la sesión
waitingRoomRouter.get('/:code', (req, res) => {
  const { code } = req.params;
  const session = waitingRoomRepository.getSession(code);

  if (!session) {
    return res.status(404).json({ error: 'Sala no encontrada o expirada.' });
  }

  res.json({
    code: session.code,
    quizId: session.quizId,
    participants: session.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
    })),
    status: session.status,
  });
});

// POST /waiting-rooms/:code/join - Unirse a la sala
waitingRoomRouter.post('/:code/join', requireAuth, (req, res) => {
  const userId = getOwnerId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Debes estar autenticado.' });
  }

  const { code } = req.params;
  const user = quizRepository.getUserById(userId);
  const userName = user?.name || 'Anónimo';
  const userEmail = user?.email || null;

  const result = waitingRoomRepository.joinSession(code, userId, userName, userEmail);
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  res.json({
    code,
    quizId: result.session.quizId,
    participants: result.session.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
    })),
    status: result.session.status,
  });
});

// POST /waiting-rooms/:code/ready - Marcar como listo
waitingRoomRouter.post('/:code/ready', requireAuth, (req, res) => {
  const userId = getOwnerId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Debes estar autenticado.' });
  }

  const { code } = req.params;
  const result = waitingRoomRepository.markReady(code, userId);

  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  res.json({
    ok: true,
    allReady: result.allReady,
    participants: result.session.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
    })),
  });
});

// POST /waiting-rooms/:code/not-ready - Desmarcar como listo
waitingRoomRouter.post('/:code/not-ready', requireAuth, (req, res) => {
  const userId = getOwnerId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Debes estar autenticado.' });
  }

  const { code } = req.params;
  const result = waitingRoomRepository.markNotReady(code, userId);

  if (result.error) {
    return res.status(400).json({ error: result.error });
  }

  res.json({
    ok: true,
    participants: result.session.participants.map((p) => ({
      userId: p.userId,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
    })),
  });
});

// GET /waiting-rooms/:code/status - Ver estado actual
waitingRoomRouter.get('/:code/status', (req, res) => {
  const { code } = req.params;
  const status = waitingRoomRepository.getSessionStatus(code);

  if (!status) {
    return res.status(404).json({ error: 'Sala no encontrada o expirada.' });
  }

  res.json(status);
});
