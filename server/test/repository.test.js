import { tmpDir } from './testEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const { QuizRepository } = await import('../src/repositories/quizRepository.js');
let n = 0;
const newFile = () => path.join(tmpDir, `repo-${(n += 1)}`, 'db.json');
const open = (file = newFile()) => new QuizRepository(file);
const addUser = (repo, name) => repo.createUser({ name, email: `${name}@example.com`, passwordHash: 'x:y' });

test('crea la carpeta y los datos de ejemplo la primera vez', () => {
  const file = newFile();
  assert.ok(open(file).listQuizzes().length > 0);
  assert.ok(fs.existsSync(file));
});

test('los datos y los puntos siguen igual tras reiniciar', () => {
  const file = newFile();
  const repo = open(file);
  const user = addUser(repo, 'ana');
  repo.recordUserScore(user.id, 350, 'group', { bestStreak: 3 });
  const again = open(file);
  assert.equal(again.getUserById(user.id).groupScore, 350);
  assert.equal(again.getUserDashboard(user.id).stats.bestStreak, 3);
});

test('migra una sola vez los puntos de la escala antigua', () => {
  const file = newFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ users: [{ id: 'u', name: 'u', email: 'u@example.com', totalScore: 5000, gamesPlayed: 2 }] }));
  assert.equal(open(file).getUserById('u').totalScore, 500);
  assert.equal(open(file).getUserById('u').totalScore, 500);
});

test('un archivo de datos dañado no se pierde: queda una copia', () => {
  const file = newFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const broken = '{"users":[{"id":"importante"';
  fs.writeFileSync(file, broken);
  assert.ok(Array.isArray(open(file).data.users));
  const copies = fs.readdirSync(path.dirname(file)).filter((f) => f !== 'db.json');
  assert.equal(copies.length, 1, 'debe existir una copia del archivo dañado');
  assert.equal(fs.readFileSync(path.join(path.dirname(file), copies[0]), 'utf-8'), broken);
});

test('normaliza preguntas incompletas o fuera de rango', () => {
  const repo = open();
  const quiz = repo.createQuiz({
    subjectId: 's',
    title: '  T  ',
    questions: [
      { text: ' q ', options: ['a'], correctIndex: 99, timeLimit: 9999, points: 1, explanation: 'x'.repeat(900) },
      { text: 'q2', options: 'no es una lista', correctIndex: -5, timeLimit: 'abc' },
    ],
  });
  const [a, b] = quiz.questions;
  assert.equal(quiz.title, 'T');
  assert.deepEqual(a.options, ['a', '', '', '']);
  assert.deepEqual([a.correctIndex, a.timeLimit, a.points, a.explanation.length], [3, 120, 100, 600]);
  assert.deepEqual([b.options.length, b.correctIndex, b.timeLimit], [4, 0, 20]);
});

test('puntuaciones: ignora valores absurdos y usuarios inexistentes', () => {
  const repo = open();
  const user = addUser(repo, 'ana');
  for (const bad of [-50, NaN, 'hola', null, undefined, {}]) repo.recordUserScore(user.id, bad);
  assert.equal(repo.getUserById(user.id).totalScore, 0);
  repo.recordUserScore(user.id, 1e12);
  assert.equal(repo.getUserById(user.id).totalScore, 50000);
  assert.equal(repo.recordUserScore('nadie', 10), null);
  assert.equal(repo.recordUserScore(null, 10), null);
  assert.equal(repo.getUserDashboard('nadie'), null);
});

test('el historial guarda como máximo 200 partidas por usuario', () => {
  const repo = open();
  const user = addUser(repo, 'ana');
  for (let i = 0; i < 205; i += 1) repo.recordUserScore(user.id, i);
  assert.equal(repo.data.history.length, 200);
  assert.equal(repo.data.history[0].score, 5);
});

test('amigos: el bonus se da una sola vez por pareja', () => {
  const repo = open();
  const ana = addUser(repo, 'ana');
  const beto = addUser(repo, 'beto');
  assert.equal(repo.acceptFriendInvite(beto.id, ana.friendInviteCode).bonusAwarded, 20);
  assert.equal(repo.removeFriend(ana.id, beto.id), true);
  assert.equal(repo.acceptFriendInvite(beto.id, ana.friendInviteCode).bonusAwarded, 0);
  assert.equal(repo.getUserById(ana.id).totalScore, 20);
});

test('cada usuario solo ve y borra lo suyo', () => {
  const repo = open();
  const ana = addUser(repo, 'ana');
  const beto = addUser(repo, 'beto');
  const subject = repo.createSubject({ name: 'S', ownerId: ana.id });
  const quiz = repo.createQuiz({ subjectId: subject.id, title: 'T', questions: [], ownerId: ana.id });
  assert.equal(repo.getQuiz(quiz.id, beto.id), null);
  assert.equal(repo.updateQuiz(quiz.id, { title: 'X' }, beto.id), null);
  assert.equal(repo.deleteQuiz(quiz.id, beto.id), false);
  assert.equal(repo.deleteSubject(subject.id, beto.id), false);
  assert.equal(repo.deleteSubject(subject.id, ana.id), true);
  assert.equal(repo.getQuiz(quiz.id, ana.id), null, 'borrar la asignatura borra sus tests');
});
