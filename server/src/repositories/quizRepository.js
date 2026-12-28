import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { buildSeedData } from '../data/seed.js';

/**
 * Repositorio basado en archivo JSON local.
 * Diseñado con métodos claros para poder sustituirlo fácilmente por SQLite o PostgreSQL
 * cuando el proyecto se despliegue en el campus.
 */
class QuizRepository {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { subjects: [], quizzes: [] };
    this._ensureLoaded();
  }

  _ensureLoaded() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(this.filePath)) {
      this.data = buildSeedData();
      this._persist();
      return;
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      this.data = JSON.parse(raw);
      if (!Array.isArray(this.data.subjects)) this.data.subjects = [];
      if (!Array.isArray(this.data.quizzes)) this.data.quizzes = [];
    } catch {
      this.data = buildSeedData();
      this._persist();
    }
  }

  _persist() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  // ---- Asignaturas ----

  listSubjects() {
    return this.data.subjects.map((subject) => ({
      ...subject,
      quizCount: this.data.quizzes.filter((q) => q.subjectId === subject.id).length,
    }));
  }

  getSubject(id) {
    return this.data.subjects.find((s) => s.id === id) || null;
  }

  createSubject({ name, color = '#6366f1', description = '' }) {
    const subject = {
      id: crypto.randomUUID(),
      name: String(name || '').trim(),
      color,
      description: String(description || '').trim(),
      createdAt: new Date().toISOString(),
    };
    this.data.subjects.push(subject);
    this._persist();
    return { ...subject, quizCount: 0 };
  }

  updateSubject(id, patch) {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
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
      quizCount: this.data.quizzes.filter((q) => q.subjectId === updated.id).length,
    };
  }

  deleteSubject(id) {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.data.subjects.splice(idx, 1);
    this.data.quizzes = this.data.quizzes.filter((q) => q.subjectId !== id);
    this._persist();
    return true;
  }

  // ---- Quizzes ----

  listQuizzes(subjectId = null) {
    const list = subjectId
      ? this.data.quizzes.filter((q) => q.subjectId === subjectId)
      : this.data.quizzes;
    return list.map((q) => ({
      ...q,
      subject: this.getSubject(q.subjectId),
    }));
  }

  getQuiz(id) {
    const q = this.data.quizzes.find((item) => item.id === id);
    if (!q) return null;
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
      return {
        id: q.id || crypto.randomUUID(),
        text: String(q.text || '').trim(),
        options,
        correctIndex,
        timeLimit,
        points,
      };
    });
  }

  createQuiz({ subjectId, title, description = '', questions = [] }) {
    const now = new Date().toISOString();
    const quiz = {
      id: crypto.randomUUID(),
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

  updateQuiz(id, patch) {
    const idx = this.data.quizzes.findIndex((q) => q.id === id);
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

  deleteQuiz(id) {
    const idx = this.data.quizzes.findIndex((q) => q.id === id);
    if (idx === -1) return false;
    this.data.quizzes.splice(idx, 1);
    this._persist();
    return true;
  }
}

export const quizRepository = new QuizRepository(config.dataFile);
