import test, { before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { startServer, http, register, importQuiz, buildQuestions, PASSWORD } from './helpers.js';

let server;
let ana;
let beto;
before(async () => {
  server = await startServer({ AUTH_MODE: 'local' });
  ana = await register(server, 'ana');
  beto = await register(server, 'beto');
});
after(() => server?.stop());

const as = (user) => ({ cookie: user.cookie });

async function expectError(status, method, route, body, options) {
  const res = await http(server, method, route, body, options);
  assert.equal(res.status, status, `${method} ${route} ${JSON.stringify(body)} → ${res.status} ${res.text.slice(0, 200)}`);
  assert.equal(typeof res.body?.error, 'string', `${method} ${route} debe responder un JSON con «error»`);
  assert.doesNotMatch(res.text, /node_modules|\.js:\d+/, 'no debe filtrar rutas internas');
  return res;
}

describe('acceso', () => {
  test('sin sesión no se accede a los datos', async () => {
    for (const route of ['/api/quizzes', '/api/subjects', '/api/friends', '/api/auth/me']) {
      await expectError(401, 'GET', route);
    }
    await expectError(401, 'GET', '/api/quizzes', undefined, { cookie: 'cq_session=falso.falso.falso' });
  });

  test('registro: rechaza datos no válidos', async () => {
    const valid = { name: 'Caro', email: 'caro@example.com', password: PASSWORD };
    const cases = [
      [400, {}], [400, { ...valid, name: 'C' }], [400, { ...valid, name: 'x'.repeat(61) }],
      [400, { ...valid, email: 'no-es-email' }], [400, { ...valid, password: 'corta' }],
      [400, { ...valid, password: 'sinmayusculas1!' }], [400, { ...valid, confirmPassword: 'otra' }],
      [400, { ...valid, website: 'soy-un-bot' }], [409, { ...valid, email: 'ANA@example.com' }],
    ];
    for (const [i, [status, body]] of cases.entries()) {
      await expectError(status, 'POST', '/api/auth/register', body, { headers: { 'x-forwarded-for': `10.1.0.${i}` } });
    }
  });

  test('login: credenciales incorrectas y límite de intentos', async () => {
    const headers = { 'x-forwarded-for': '10.2.0.1' };
    const wrong = { email: 'ana@example.com', password: 'mala' };
    for (let i = 0; i < 10; i += 1) await expectError(401, 'POST', '/api/auth/login', wrong, { headers });
    await expectError(429, 'POST', '/api/auth/login', wrong, { headers });
    const ok = await http(server, 'POST', '/api/auth/login', { email: 'ana@example.com', password: PASSWORD }, { headers: { 'x-forwarded-for': '10.2.0.2' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.passwordHash, undefined, 'nunca se envía el hash');
  });

  test('token de API: funciona y deja de valer al renovarlo', async () => {
    const user = await register(server, 'tokens');
    const auth = (t) => ({ headers: { authorization: `Bearer ${t}` } });
    assert.equal((await http(server, 'GET', '/api/quizzes', undefined, auth(user.apiToken))).status, 200);
    const { body } = await http(server, 'POST', '/api/auth/token/rotate', {}, as(user));
    await expectError(401, 'GET', '/api/quizzes', undefined, auth(user.apiToken));
    assert.equal((await http(server, 'GET', '/api/quizzes', undefined, auth(body.apiToken))).status, 200);
  });
});

describe('peticiones mal formadas', () => {
  test('JSON roto → 400', () => expectError(400, 'POST', '/api/quizzes', '{"title": ', as(ana)));
  test('cuerpo enorme → 413', () => expectError(413, 'POST', '/api/quizzes', { title: 'x'.repeat(3 * 1024 * 1024) }, as(ana)));
  test('ruta de API inexistente → 404 en JSON', () => expectError(404, 'GET', '/api/no-existe', undefined, as(ana)));
});

describe('tests y asignaturas', () => {
  test('importar: rechaza lo que no se puede usar', async () => {
    for (const body of [
      [], {}, { title: 'Sin preguntas' }, { questions: buildQuestions() }, { quizzes: [null, 3, 'x'] },
      { title: 'T', questions: [null, 5, { text: 'una opción', options: ['a'] }] },
    ]) await expectError(400, 'POST', '/api/quizzes/import', body, as(ana));
  });

  test('importar: guarda lo válido e informa de lo demás', async () => {
    const { status, body } = await http(server, 'POST', '/api/quizzes/import', {
      subjectName: 'Mixta',
      quizzes: [{ title: 'Bueno', questions: [...buildQuestions(1), null] }, { title: 'Vacío', questions: [] }],
    }, as(ana));
    assert.equal(status, 201);
    assert.deepEqual([body.importedCount, body.errors.length, body.quizzes[0].questions.length], [1, 1, 1]);
  });

  test('importar: acepta nombres de campo alternativos', async () => {
    const quiz = await importQuiz(server, [{ question: 'q', answers: ['a', 'b'], correct_index: [1], time_limit: 30, explicacion: 'e' }], as(ana));
    const q = quiz.questions[0];
    assert.deepEqual([q.text, q.correctIndex, q.timeLimit, q.explanation], ['q', 1, 30, 'e']);
  });

  test('crear y editar: valida los datos', async () => {
    const quiz = await importQuiz(server, buildQuestions(), as(ana));
    const valid = { title: 'T', subjectId: quiz.subjectId, questions: buildQuestions() };
    for (const patch of [
      { title: ' ' }, { subjectId: 'no-existe' }, { questions: [] }, { questions: 'x' }, { questions: [null] }, { questions: [7] },
    ]) {
      await expectError(400, 'POST', '/api/quizzes', { ...valid, ...patch }, as(ana));
      await expectError(400, 'PUT', `/api/quizzes/${quiz.id}`, patch, as(ana));
    }
    await expectError(400, 'POST', '/api/subjects', { name: '  ' }, as(ana));
    await expectError(400, 'PUT', `/api/subjects/${quiz.subjectId}`, { name: '  ' }, as(ana));
    await expectError(400, 'PUT', '/api/subjects/reorder', { orderedIds: 'x' }, as(ana));
  });

  test('no se puede ver, editar ni borrar lo de otra persona', async () => {
    const quiz = await importQuiz(server, buildQuestions(), as(ana));
    await expectError(404, 'GET', `/api/quizzes/${quiz.id}`, undefined, as(beto));
    await expectError(404, 'PUT', `/api/quizzes/${quiz.id}`, { title: 'Robado' }, as(beto));
    await expectError(404, 'DELETE', `/api/quizzes/${quiz.id}`, undefined, as(beto));
    await expectError(404, 'DELETE', `/api/subjects/${quiz.subjectId}`, undefined, as(beto));
    assert.equal((await http(server, 'GET', `/api/quizzes/${quiz.id}`, undefined, as(ana))).body.title, 'Test');
  });

  test('mezclador: respeta el límite y avisa si no hay preguntas', async () => {
    const quiz = await importQuiz(server, buildQuestions(5, { category: 'EAC9' }), as(beto));
    const mix = (body) => http(server, 'POST', '/api/quizzes/mix', { subjectId: quiz.subjectId, ...body }, as(beto));
    assert.equal((await mix({ limit: 2 })).body.questions.length, 2);
    assert.equal((await mix({ limit: 999 })).body.questions.every((q) => q.options[q.correctIndex] === 'Bien'), true);
    await expectError(400, 'POST', '/api/quizzes/mix', { subjectId: quiz.subjectId, categories: ['otra'] }, as(beto));
    await expectError(400, 'POST', '/api/quizzes/mix', {}, as(beto));
  });
});

test('amigos: errores habituales y flujo completo', async () => {
  const [x, y, z] = [await register(server, 'xavi'), await register(server, 'yaiza'), await register(server, 'zoe')];
  const request = (user, email) => ['POST', '/api/friends/request', { email }, as(user)];
  await expectError(400, ...request(x, 'no-es-email'));
  await expectError(400, ...request(x, x.email));
  await expectError(404, ...request(x, 'nadie@example.com'));
  await expectError(404, 'POST', '/api/friends/invite/accept', { code: 'fr_falso' }, as(x));
  await expectError(400, 'POST', '/api/friends/invite/accept', {}, as(x));

  const sent = await http(server, ...request(x, y.email));
  await expectError(409, ...request(x, y.email));
  const respond = `/api/friends/requests/${sent.body.request.id}/respond`;
  await expectError(400, 'POST', respond, { action: 'quizá' }, as(y));
  await expectError(403, 'POST', respond, { action: 'accept' }, as(z));
  assert.equal((await http(server, 'POST', respond, { action: 'accept' }, as(y))).status, 200);
  await expectError(400, 'POST', respond, { action: 'accept' }, as(y));
  await expectError(409, ...request(y, x.email));
  await expectError(404, 'DELETE', `/api/friends/${z.id}`, undefined, as(x));
  assert.equal((await http(server, 'GET', '/api/friends', undefined, as(x))).body.friends[0].id, y.id);
});
