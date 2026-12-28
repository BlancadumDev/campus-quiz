import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { buildSeedData } from '../data/seed.js';
import { generateApiToken } from '../auth/authUtils.js';

/**
 * Repositorio basado en archivo JSON local.
 * Diseñado con métodos claros para poder sustituirlo fácilmente por SQLite o PostgreSQL
 * cuando el proyecto se despliegue en el campus.
 */
class QuizRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { users: [], subjects: [], quizzes: [], meta: {} };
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
        meta: { authSecret: crypto.randomBytes(32).toString('hex') },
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
      if (!this.data.meta || typeof this.data.meta !== 'object') this.data.meta = {};
      if (!this.data.meta.authSecret) {
        this.data.meta.authSecret = crypto.randomBytes(32).toString('hex');
        this._persist();
      }
    } catch {
      const seed = buildSeedData();
      this.data = {
        users: [],
        subjects: seed.subjects || [],
        quizzes: seed.quizzes || [],
        meta: { authSecret: crypto.randomBytes(32).toString('hex') },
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
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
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

  createUser({ name, email, passwordHash }) {
    const isFirstUser = this.data.users.length === 0;
    const user = {
      id: crypto.randomUUID(),
      name: String(name || '').trim(),
      email: String(email || '').trim().toLowerCase(),
      passwordHash,
      apiToken: generateApiToken(),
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

  rotateApiToken(userId) {
    const user = this.getUserById(userId);
    if (!user) return null;
    user.apiToken = generateApiToken();
    this._persist();
    return user.apiToken;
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
      return {
        id: q.id || crypto.randomUUID(),
        text: String(q.text || '').trim(),
        options,
        correctIndex,
        timeLimit,
        points,
        ...(category ? { category } : {}),
      };
    });
  }

  createQuiz({ subjectId, title, description = '', questions = [], ownerId = null }) {
    const now = new Date().toISOString();
    const quiz = {
      id: crypto.randomUUID(),
      ownerId,
      subjectId,
      title: String(title || '').trim(),
      description: String(description || '').trim(),
      questions: this._sanitizeQuestions(questions),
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
}

export const quizRepository = new QuizRepository(config.dataFile);
