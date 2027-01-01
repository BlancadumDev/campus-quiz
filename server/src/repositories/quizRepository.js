import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { buildSeedData } from '../data/seed.js';
import { generateApiToken } from '../auth/authUtils.js';

const FRIEND_BONUS_POINTS = 20;
const SCORE_SCALE_VERSION = 2;

/**
 * Repositorio basado en archivo JSON local.
 * Diseñado con métodos claros para poder sustituirlo fácilmente por SQLite o PostgreSQL
 * cuando el proyecto se despliegue en el campus.
 */
export class QuizRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { users: [], subjects: [], quizzes: [], friendRequests: [], history: [], meta: {} };
    this._ensureLoaded();
  }

  _ensureLoaded() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(this.filePath)) {
      const seed = buildSeedData();
      this.data = {
        users: [],
        subjects: seed.subjects || [],
        quizzes: seed.quizzes || [],
        friendRequests: [],
        meta: {
          authSecret: crypto.randomBytes(32).toString('hex'),
          scoreScaleVersion: SCORE_SCALE_VERSION,
        },
      };
      this._persist();
      return;
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      this.data = JSON.parse(raw);
      if (!Array.isArray(this.data.users)) this.data.users = [];
      if (!Array.isArray(this.data.subjects)) this.data.subjects = [];
      if (!Array.isArray(this.data.quizzes)) this.data.quizzes = [];
      if (!Array.isArray(this.data.friendRequests)) this.data.friendRequests = [];
      if (!Array.isArray(this.data.history)) this.data.history = [];
      if (!this.data.meta || typeof this.data.meta !== 'object') this.data.meta = {};
      if (!this.data.meta.authSecret) {
        this.data.meta.authSecret = crypto.randomBytes(32).toString('hex');
        this._persist();
      }
      if ((Number(this.data.meta.scoreScaleVersion) || 1) < SCORE_SCALE_VERSION) {
        for (const u of this.data.users) {
          const oldTotal = Number(u.totalScore) || 0;
          const oldGames = Number(u.gamesPlayed) || 0;
          const scaled = Math.round(oldTotal / 10);
          u.soloScore = Number.isFinite(Number(u.soloScore)) ? Math.round(Number(u.soloScore) / 10) : scaled;
          u.soloGames = Number.isFinite(Number(u.soloGames)) ? Number(u.soloGames) : oldGames;
          u.groupScore = Number.isFinite(Number(u.groupScore)) ? Math.round(Number(u.groupScore) / 10) : 0;
          u.groupGames = Number.isFinite(Number(u.groupGames)) ? Number(u.groupGames) : 0;
          u.totalScore = u.soloScore + u.groupScore;
          u.gamesPlayed = u.soloGames + u.groupGames;
        }
        this.data.meta.scoreScaleVersion = SCORE_SCALE_VERSION;
        this._persist();
      }

      // Make all existing quizzes public and share with their subject
      let madeChanges = false;
      for (const q of this.data.quizzes) {
        if (q.isPublic !== true || !Array.isArray(q.sharedSubjectIds) || q.sharedSubjectIds.length === 0) {
          q.isPublic = true;
          if (q.subjectId && (!Array.isArray(q.sharedSubjectIds) || q.sharedSubjectIds.length === 0)) {
            q.sharedSubjectIds = [q.subjectId];
          }
          madeChanges = true;
        }
      }
      if (madeChanges) {
        this._persist();
      }
    } catch (err) {
      // Nunca sobrescribir datos ilegibles sin guardar antes una copia para poder recuperarlos
      const backup = `${this.filePath}.danado-${Date.now()}`;
      fs.copyFileSync(this.filePath, backup);
      console.error(`No se pudo leer la base de datos (${err.message}). Copia guardada en ${backup}`);
      const seed = buildSeedData();
      this.data = {
        users: [],
        subjects: seed.subjects || [],
        quizzes: seed.quizzes || [],
        friendRequests: [],
        meta: {
          authSecret: crypto.randomBytes(32).toString('hex'),
          scoreScaleVersion: SCORE_SCALE_VERSION,
        },
      };
      this._persist();
    }
  }

  getAuthSecret() {
    if (config.authSecret) return config.authSecret;
    if (!this.data.meta?.authSecret) {
      this.data.meta = { ...(this.data.meta || {}), authSecret: crypto.randomBytes(32).toString('hex') };
      this._persist();
    }
    return this.data.meta.authSecret;
  }

  _persist() {
    // Escribir aparte y renombrar: un corte a mitad no deja el archivo a medias
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  // ---- Usuarios ----

  sanitizeUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      apiToken: user.apiToken,
      createdAt: user.createdAt,
    };
  }

  listUsers() {
    return this.data.users;
  }

  getUserById(id) {
    return this.data.users.find((u) => u.id === id) || null;
  }

  getUserByEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    return this.data.users.find((u) => u.email.toLowerCase() === clean) || null;
  }

  getUserByApiToken(token) {
    if (!token) return null;
    return this.data.users.find((u) => u.apiToken === token) || null;
  }

  createUser({ name, email, passwordHash, googleId = null }) {
    const isFirstUser = this.data.users.length === 0;
    const user = {
      id: crypto.randomUUID(),
      name: String(name || '').trim(),
      email: String(email || '').trim().toLowerCase(),
      passwordHash,
      ...(googleId ? { googleId } : {}),
      apiToken: generateApiToken(),
      friendInviteCode: `fr_${crypto.randomBytes(12).toString('hex')}`,
      soloScore: 0,
      soloGames: 0,
      groupScore: 0,
      groupGames: 0,
      totalScore: 0,
      gamesPlayed: 0,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(user);

    // El primer usuario registrado hereda las asignaturas y tests existentes sin ownerId
    if (isFirstUser) {
      for (const s of this.data.subjects) {
        if (!s.ownerId) s.ownerId = user.id;
      }
      for (const q of this.data.quizzes) {
        if (!q.ownerId) q.ownerId = user.id;
      }
    }

    this._persist();
    return user;
  }

  findOrCreateGoogleUser({ googleId, name, email }) {
    const byGoogle = this.data.users.find((u) => u.googleId && u.googleId === googleId);
    if (byGoogle) return byGoogle;

    const byEmail = this.getUserByEmail(email);
    if (byEmail) {
      byEmail.googleId = googleId;
      this._persist();
      return byEmail;
    }

    return this.createUser({
      name: name || String(email).split('@')[0],
      email,
      passwordHash: null,
      googleId,
    });
  }

  rotateApiToken(userId) {
    const user = this.getUserById(userId);
    if (!user) return null;
    user.apiToken = generateApiToken();
    this._persist();
    return user.apiToken;
  }

  getOrCreateFriendInviteCode(userId) {
    const user = this.getUserById(userId);
    if (!user) return null;
    if (!user.friendInviteCode) {
      user.friendInviteCode = `fr_${crypto.randomBytes(12).toString('hex')}`;
      this._persist();
    }
    return user.friendInviteCode;
  }

  rotateFriendInviteCode(userId) {
    const user = this.getUserById(userId);
    if (!user) return null;
    user.friendInviteCode = `fr_${crypto.randomBytes(12).toString('hex')}`;
    this._persist();
    return user.friendInviteCode;
  }

  _grantFriendBonus(userIdA, userIdB) {
    if (!userIdA || !userIdB || userIdA === userIdB) return 0;
    if (!this.data.meta || typeof this.data.meta !== 'object') this.data.meta = {};
    if (!Array.isArray(this.data.meta.friendBonusPairs)) this.data.meta.friendBonusPairs = [];

    const pairKey = [userIdA, userIdB].sort().join(':');
    if (this.data.meta.friendBonusPairs.includes(pairKey)) return 0;

    const uA = this.getUserById(userIdA);
    const uB = this.getUserById(userIdB);
    if (!uA || !uB) return 0;

    uA.soloScore = (Number(uA.soloScore) || 0) + FRIEND_BONUS_POINTS;
    uB.soloScore = (Number(uB.soloScore) || 0) + FRIEND_BONUS_POINTS;
    uA.totalScore = (Number(uA.soloScore) || 0) + (Number(uA.groupScore) || 0);
    uB.totalScore = (Number(uB.soloScore) || 0) + (Number(uB.groupScore) || 0);
    this.data.meta.friendBonusPairs.push(pairKey);
    return FRIEND_BONUS_POINTS;
  }

  acceptFriendInvite(accepterId, code) {
    const clean = String(code || '').trim();
    if (!clean) return { error: 'Enlace de invitación no válido.', status: 400 };
    const inviter = this.data.users.find((u) => u.friendInviteCode === clean);
    if (!inviter) return { error: 'El enlace de invitación no existe o ha sido regenerado.', status: 404 };
    if (inviter.id === accepterId) return { error: 'Este es tu propio enlace de invitación.', status: 400 };

    const existing = (this.data.friendRequests || []).find(
      (r) =>
        (r.fromUserId === inviter.id && r.toUserId === accepterId) ||
        (r.fromUserId === accepterId && r.toUserId === inviter.id)
    );

    const now = new Date().toISOString();
    if (existing) {
      if (existing.status === 'accepted') {
        return { alreadyFriends: true, bonusAwarded: 0, friend: this.sanitizePublicUser(inviter) };
      }
      existing.status = 'accepted';
      existing.updatedAt = now;
      const bonusAwarded = this._grantFriendBonus(inviter.id, accepterId);
      this._persist();
      return { alreadyFriends: false, bonusAwarded, friend: this.sanitizePublicUser(inviter) };
    }

    const friendship = {
      id: crypto.randomUUID(),
      fromUserId: inviter.id,
      toUserId: accepterId,
      status: 'accepted',
      createdAt: now,
      updatedAt: now,
    };
    this.data.friendRequests.push(friendship);
    const bonusAwarded = this._grantFriendBonus(inviter.id, accepterId);
    this._persist();
    return { alreadyFriends: false, bonusAwarded, friend: this.sanitizePublicUser(inviter) };
  }

  // ---- Asignaturas ----

  listSubjects(ownerId = null) {
    const list = ownerId
      ? this.data.subjects.filter((s) => s.ownerId === ownerId)
      : this.data.subjects;
    return list.map((subject) => ({
      ...subject,
      quizCount: this.data.quizzes.filter(
        (q) => q.subjectId === subject.id && (!ownerId || q.ownerId === ownerId)
      ).length,
    }));
  }

  getSubject(id, ownerId = null) {
    const subj = this.data.subjects.find((s) => s.id === id) || null;
    if (!subj) return null;
    if (ownerId && subj.ownerId !== ownerId) return null;
    return subj;
  }

  createSubject({ name, color = '#6366f1', description = '', ownerId = null }) {
    const subject = {
      id: crypto.randomUUID(),
      ownerId,
      name: String(name || '').trim(),
      color,
      description: String(description || '').trim(),
      createdAt: new Date().toISOString(),
    };
    this.data.subjects.push(subject);
    this._persist();
    return { ...subject, quizCount: 0 };
  }

  updateSubject(id, patch, ownerId = null) {
    const idx = this.data.subjects.findIndex(
      (s) => s.id === id && (!ownerId || s.ownerId === ownerId)
    );
    if (idx === -1) return null;
    const current = this.data.subjects[idx];
    const updated = {
      ...current,
      name: patch.name !== undefined ? String(patch.name).trim() : current.name,
      color: patch.color !== undefined ? patch.color : current.color,
      description: patch.description !== undefined ? String(patch.description).trim() : current.description,
    };
    this.data.subjects[idx] = updated;
    this._persist();
    return {
      ...updated,
      quizCount: this.data.quizzes.filter(
        (q) => q.subjectId === updated.id && (!ownerId || q.ownerId === ownerId)
      ).length,
    };
  }

  deleteSubject(id, ownerId = null) {
    const idx = this.data.subjects.findIndex(
      (s) => s.id === id && (!ownerId || s.ownerId === ownerId)
    );
    if (idx === -1) return false;
    this.data.subjects.splice(idx, 1);
    this.data.quizzes = this.data.quizzes.filter((q) => q.subjectId !== id);
    this._persist();
    return true;
  }

  reorderSubjects(orderedIds = [], ownerId = null) {
    const orderMap = new Map(orderedIds.map((id, index) => [String(id), index]));
    const owned = [];
    const others = [];

    for (const s of this.data.subjects) {
      if (!ownerId || s.ownerId === ownerId) {
        owned.push(s);
      } else {
        others.push(s);
      }
    }

    owned.sort((a, b) => {
      const idxA = orderMap.has(a.id) ? orderMap.get(a.id) : Number.MAX_SAFE_INTEGER;
      const idxB = orderMap.has(b.id) ? orderMap.get(b.id) : Number.MAX_SAFE_INTEGER;
      return idxA - idxB;
    });

    this.data.subjects = [...owned, ...others];
    this._persist();
    return this.listSubjects(ownerId);
  }

  // ---- Quizzes ----

  listQuizzes(subjectId = null, ownerId = null) {
    let list = this.data.quizzes;
    if (ownerId) {
      list = list.filter((q) => q.ownerId === ownerId);
    }
    if (subjectId) {
      list = list.filter((q) => q.subjectId === subjectId);
    }
    return list.map((q) => ({
      ...q,
      subject: this.getSubject(q.subjectId),
    }));
  }

  getQuiz(id, ownerId = null) {
    const q = this.data.quizzes.find((item) => item.id === id);
    if (!q) return null;
    if (ownerId && q.ownerId !== ownerId) return null;
    return { ...q, subject: this.getSubject(q.subjectId) };
  }

  _sanitizeQuestions(questions = []) {
    return questions.map((q) => {
      const options = Array.isArray(q.options)
        ? q.options.slice(0, 4).map((o) => String(o ?? '').trim())
        : ['', '', '', ''];
      while (options.length < 4) options.push('');
      const correctIndex = Math.min(3, Math.max(0, Number(q.correctIndex) || 0));
      const timeLimit = Math.min(120, Math.max(5, Number(q.timeLimit) || 20));
      const points = Math.min(2000, Math.max(100, Number(q.points) || 1000));
      const category = String(q.category ?? q.eac ?? '').trim();
      const explanation = String(q.explanation ?? '').trim().slice(0, 600);
      return {
        id: q.id || crypto.randomUUID(),
        text: String(q.text || '').trim(),
        options,
        correctIndex,
        timeLimit,
        points,
        ...(category ? { category } : {}),
        ...(explanation ? { explanation } : {}),
      };
    });
  }

  createQuiz({ subjectId, title, description = '', questions = [], ownerId = null, isPublic = false, sharedSubjectIds = [] }) {
    const now = new Date().toISOString();
    const quiz = {
      id: crypto.randomUUID(),
      ownerId,
      subjectId,
      title: String(title || '').trim(),
      description: String(description || '').trim(),
      questions: this._sanitizeQuestions(questions),
      isPublic: Boolean(isPublic),
      sharedSubjectIds: Array.isArray(sharedSubjectIds) ? sharedSubjectIds : [],
      createdAt: now,
      updatedAt: now,
    };
    this.data.quizzes.push(quiz);
    this._persist();
    return { ...quiz, subject: this.getSubject(quiz.subjectId) };
  }

  updateQuiz(id, patch, ownerId = null) {
    const idx = this.data.quizzes.findIndex(
      (q) => q.id === id && (!ownerId || q.ownerId === ownerId)
    );
    if (idx === -1) return null;
    const current = this.data.quizzes[idx];
    const updated = {
      ...current,
      subjectId: patch.subjectId !== undefined ? patch.subjectId : current.subjectId,
      title: patch.title !== undefined ? String(patch.title).trim() : current.title,
      description: patch.description !== undefined ? String(patch.description).trim() : current.description,
      questions:
        patch.questions !== undefined ? this._sanitizeQuestions(patch.questions) : current.questions,
      isPublic: patch.isPublic !== undefined ? Boolean(patch.isPublic) : (current.isPublic ?? false),
      sharedSubjectIds: patch.sharedSubjectIds !== undefined ? Array.isArray(patch.sharedSubjectIds) ? patch.sharedSubjectIds : [] : (current.sharedSubjectIds ?? []),
      updatedAt: new Date().toISOString(),
    };
    this.data.quizzes[idx] = updated;
    this._persist();
    return { ...updated, subject: this.getSubject(updated.subjectId) };
  }

  deleteQuiz(id, ownerId = null) {
    const idx = this.data.quizzes.findIndex(
      (q) => q.id === id && (!ownerId || q.ownerId === ownerId)
    );
    if (idx === -1) return false;
    this.data.quizzes.splice(idx, 1);
    this._persist();
    return true;
  }

  listFriendPublicQuizzes(userId, filterSubjectId = null) {
    const { friends } = this.listFriendsAndRequests(userId);
    const friendIds = friends.map((f) => f.id);

    let publicQuizzes = this.data.quizzes.filter(
      (q) => q.isPublic && q.ownerId && friendIds.includes(q.ownerId)
    );

    if (filterSubjectId) {
      publicQuizzes = publicQuizzes.filter((q) =>
        Array.isArray(q.sharedSubjectIds) && q.sharedSubjectIds.includes(filterSubjectId)
      );
    }

    return publicQuizzes.map((q) => ({
      ...q,
      subject: this.getSubject(q.subjectId),
      owner: this.sanitizePublicUser(this.getUserById(q.ownerId)),
    }));
  }

  // ---- Amigos ----

  sanitizePublicUser(user) {
    if (!user) return null;
    const soloScore = Number(user.soloScore) || 0;
    const soloGames = Number(user.soloGames) || 0;
    const groupScore = Number(user.groupScore) || 0;
    const groupGames = Number(user.groupGames) || 0;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      soloScore,
      soloGames,
      groupScore,
      groupGames,
      totalScore: soloScore + groupScore,
      gamesPlayed: soloGames + groupGames,
    };
  }

  recordUserScore(userId, points, mode = 'solo', details = {}) {
    if (!userId) return null;
    const user = this.getUserById(userId);
    if (!user) return null;
    const safePoints = Math.max(0, Math.min(50000, Math.round(Number(points) || 0)));
    const target = mode === 'group' ? 'group' : 'solo';

    if (target === 'group') {
      user.groupScore = (Number(user.groupScore) || 0) + safePoints;
      user.groupGames = (Number(user.groupGames) || 0) + 1;
    } else {
      user.soloScore = (Number(user.soloScore) || 0) + safePoints;
      user.soloGames = (Number(user.soloGames) || 0) + 1;
    }
    user.totalScore = (Number(user.soloScore) || 0) + (Number(user.groupScore) || 0);
    user.gamesPlayed = (Number(user.soloGames) || 0) + (Number(user.groupGames) || 0);

    if (!Array.isArray(this.data.history)) this.data.history = [];
    this.data.history.push({
      id: crypto.randomUUID(),
      userId,
      mode: target,
      score: safePoints,
      quizId: details?.quizId || null,
      quizTitle: String(details?.quizTitle || 'Partida').slice(0, 120),
      subjectName: String(details?.subjectName || '').slice(0, 80),
      correctCount: Math.max(0, Math.round(Number(details?.correctCount) || 0)),
      totalQuestions: Math.max(0, Math.round(Number(details?.totalQuestions) || 0)),
      bestStreak: Math.max(0, Math.round(Number(details?.bestStreak) || 0)),
      playedAt: new Date().toISOString(),
    });
    // Mantener como máximo las últimas 200 entradas del usuario
    const userEntries = this.data.history.filter((h) => h.userId === userId);
    if (userEntries.length > 200) {
      const dropIds = new Set(userEntries.slice(0, userEntries.length - 200).map((h) => h.id));
      this.data.history = this.data.history.filter((h) => !dropIds.has(h.id));
    }

    this._persist();
    return this.sanitizePublicUser(user);
  }

  getUserDashboard(userId) {
    const user = this.getUserById(userId);
    if (!user) return null;
    const me = this.sanitizePublicUser(user);
    const { friends } = this.listFriendsAndRequests(userId);
    const history = (this.data.history || [])
      .filter((h) => h.userId === userId)
      .sort((a, b) => new Date(b.playedAt) - new Date(a.playedAt))
      .slice(0, 50);

    const soloHistory = history.filter((h) => h.mode === 'solo');
    const groupHistory = history.filter((h) => h.mode === 'group');
    const totalCorrect = history.reduce((sum, h) => sum + (Number(h.correctCount) || 0), 0);
    const totalQuestions = history.reduce((sum, h) => sum + (Number(h.totalQuestions) || 0), 0);
    const bestStreak = history.reduce((max, h) => Math.max(max, Number(h.bestStreak) || 0), 0);

    const avg = (arr) =>
      arr.length > 0 ? Math.round(arr.reduce((s, h) => s + (Number(h.score) || 0), 0) / arr.length) : 0;
    const best = (arr) =>
      arr.length > 0 ? Math.max(...arr.map((h) => Number(h.score) || 0)) : 0;

    return {
      me,
      friends,
      history,
      stats: {
        totalGames: me.gamesPlayed,
        soloGames: me.soloGames,
        groupGames: me.groupGames,
        avgAccuracy: totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
        avgSoloScore: avg(soloHistory),
        avgGroupScore: avg(groupHistory),
        bestSoloScore: best(soloHistory),
        bestGroupScore: best(groupHistory),
        bestStreak,
      },
    };
  }

  listFriendsAndRequests(userId) {
    const reqs = this.data.friendRequests || [];
    const friends = [];
    const incoming = [];
    const outgoing = [];

    for (const r of reqs) {
      if (r.status === 'accepted') {
        const otherId = r.fromUserId === userId ? r.toUserId : r.toUserId === userId ? r.fromUserId : null;
        if (!otherId) continue;
        const other = this.getUserById(otherId);
        if (!other) continue;
        friends.push({
          ...this.sanitizePublicUser(other),
          since: r.updatedAt || r.createdAt,
        });
      } else if (r.status === 'pending') {
        if (r.toUserId === userId) {
          const from = this.getUserById(r.fromUserId);
          if (from) {
            incoming.push({
              id: r.id,
              user: this.sanitizePublicUser(from),
              createdAt: r.createdAt,
            });
          }
        } else if (r.fromUserId === userId) {
          const to = this.getUserById(r.toUserId);
          if (to) {
            outgoing.push({
              id: r.id,
              user: this.sanitizePublicUser(to),
              createdAt: r.createdAt,
            });
          }
        }
      }
    }

    friends.sort((a, b) => b.totalScore - a.totalScore || a.name.localeCompare(b.name));
    return { friends, incoming, outgoing };
  }

  sendFriendRequest(fromUserId, targetEmail) {
    const target = this.getUserByEmail(targetEmail);
    if (!target) return { error: 'No existe ningún usuario registrado con ese email.', status: 404 };
    if (target.id === fromUserId) return { error: 'No puedes añadirte a ti mismo.', status: 400 };

    const existing = (this.data.friendRequests || []).find(
      (r) =>
        (r.fromUserId === fromUserId && r.toUserId === target.id) ||
        (r.fromUserId === target.id && r.toUserId === fromUserId)
    );

    if (existing) {
      if (existing.status === 'accepted') {
        return { error: 'Ya sois amigos.', status: 409 };
      }
      if (existing.status === 'pending') {
        if (existing.fromUserId === target.id && existing.toUserId === fromUserId) {
          existing.status = 'accepted';
          existing.updatedAt = new Date().toISOString();
          const bonusAwarded = this._grantFriendBonus(fromUserId, target.id);
          this._persist();
          return {
            request: existing,
            target: this.sanitizePublicUser(target),
            autoAccepted: true,
            bonusAwarded,
          };
        }
        return { error: 'Ya has enviado una solicitud pendiente a ese usuario.', status: 409 };
      }
      // Reabrir solicitud previamente rechazada
      existing.fromUserId = fromUserId;
      existing.toUserId = target.id;
      existing.status = 'pending';
      existing.updatedAt = new Date().toISOString();
      this._persist();
      return { request: existing, target: this.sanitizePublicUser(target) };
    }

    const now = new Date().toISOString();
    const request = {
      id: crypto.randomUUID(),
      fromUserId,
      toUserId: target.id,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    this.data.friendRequests.push(request);
    this._persist();
    return { request, target: this.sanitizePublicUser(target) };
  }

  respondFriendRequest(requestId, userId, action) {
    const req = (this.data.friendRequests || []).find((r) => r.id === requestId);
    if (!req) return { error: 'Solicitud no encontrada.', status: 404 };
    if (req.toUserId !== userId) return { error: 'No tienes permiso para responder esta solicitud.', status: 403 };
    if (req.status !== 'pending') return { error: 'Esta solicitud ya fue respondida.', status: 400 };

    req.status = action === 'accept' ? 'accepted' : 'rejected';
    req.updatedAt = new Date().toISOString();
    const bonusAwarded = action === 'accept' ? this._grantFriendBonus(req.fromUserId, req.toUserId) : 0;
    this._persist();
    return { request: req, bonusAwarded };
  }

  removeFriend(userId, friendUserId) {
    const before = (this.data.friendRequests || []).length;
    this.data.friendRequests = (this.data.friendRequests || []).filter(
      (r) =>
        !(
          r.status === 'accepted' &&
          ((r.fromUserId === userId && r.toUserId === friendUserId) ||
            (r.fromUserId === friendUserId && r.toUserId === userId))
        )
    );
    const removed = this.data.friendRequests.length < before;
    if (removed) this._persist();
    return removed;
  }
}

export const quizRepository = new QuizRepository(config.dataFile);
