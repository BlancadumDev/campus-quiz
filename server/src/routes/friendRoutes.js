import express from 'express';
import { config } from '../config.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { requireAuth } from '../auth/authAdapter.js';

export const friendRouter = express.Router();

friendRouter.use(requireAuth);

function ensureLocalUser(req, res) {
  if (config.authMode === 'open' || !req.user?.id) {
    res.status(400).json({ error: 'El sistema de amigos requiere cuentas de usuario activas.' });
    return null;
  }
  return req.user.id;
}

friendRouter.get('/', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const inviteCode = quizRepository.getOrCreateFriendInviteCode(userId);
  const me = quizRepository.sanitizePublicUser(quizRepository.getUserById(userId));
  res.json({
    ...quizRepository.listFriendsAndRequests(userId),
    inviteCode,
    me,
  });
});

friendRouter.get('/dashboard', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const dashboard = quizRepository.getUserDashboard(userId);
  if (!dashboard) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }
  res.json(dashboard);
});

friendRouter.post('/score', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const mode = req.body?.mode === 'group' ? 'group' : 'solo';
  const result = quizRepository.recordUserScore(userId, req.body?.score, mode, {
    quizId: req.body?.quizId || null,
    quizTitle: req.body?.quizTitle || '',
    subjectName: req.body?.subjectName || '',
    correctCount: req.body?.correctCount,
    totalQuestions: req.body?.totalQuestions,
    bestStreak: req.body?.bestStreak,
  });
  if (!result) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }
  res.json({ ok: true, ...result });
});

friendRouter.post('/invite/rotate', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const inviteCode = quizRepository.rotateFriendInviteCode(userId);
  res.json({ ok: true, inviteCode });
});

friendRouter.post('/invite/accept', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const code = String(req.body?.code || '').trim();
  const result = quizRepository.acceptFriendInvite(userId, code);
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.json({ ok: true, ...result });
});

friendRouter.post('/request', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ error: 'Introduce el email válido de tu amigo.' });
  }
  const result = quizRepository.sendFriendRequest(userId, email);
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.status(201).json({ ok: true, ...result });
});

friendRouter.post('/requests/:id/respond', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const action = String(req.body?.action || '').trim();
  if (action !== 'accept' && action !== 'reject') {
    return res.status(400).json({ error: 'Acción no válida (usa accept o reject).' });
  }
  const result = quizRepository.respondFriendRequest(req.params.id, userId, action);
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  res.json({ ok: true, ...result });
});

friendRouter.delete('/:friendId', (req, res) => {
  const userId = ensureLocalUser(req, res);
  if (!userId) return;
  const ok = quizRepository.removeFriend(userId, req.params.friendId);
  if (!ok) {
    return res.status(404).json({ error: 'Amistad no encontrada.' });
  }
  res.json({ ok: true });
});
