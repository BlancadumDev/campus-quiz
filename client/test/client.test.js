import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../src/api.js';
import { withLocalDeadline } from '../src/socket.js';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const respond = (status, body) => {
  globalThis.fetch = async () => new Response(body, { status });
};

test('api: devuelve los datos de una respuesta correcta', async () => {
  respond(200, '[{"id":"1"}]');
  assert.deepEqual(await api.listQuizzes(), [{ id: '1' }]);
});

test('api: convierte los errores del servidor en excepciones con su mensaje', async () => {
  respond(404, '{"error":"Test no encontrado."}');
  await assert.rejects(api.getQuiz('x'), { message: 'Test no encontrado.', status: 404 });
});

test('api: un error que no es JSON también se controla', async () => {
  respond(502, '<html>Bad gateway</html>');
  await assert.rejects(api.listSubjects(), { message: 'Error 502', status: 502 });
});

test('api: propaga los fallos de red', async () => {
  globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  await assert.rejects(api.me(), TypeError);
});

test('temporizador: se ajusta al reloj de este dispositivo', () => {
  const serverNow = Date.now() - 3600_000;
  const { endsAt } = withLocalDeadline({ endsAt: serverNow + 20_000, serverNow });
  assert.ok(Math.abs(endsAt - Date.now() - 20_000) < 200);
});

test('temporizador: tolera datos incompletos', () => {
  assert.equal(withLocalDeadline(null), null);
  assert.equal(withLocalDeadline(undefined), undefined);
  assert.deepEqual(withLocalDeadline({ endsAt: 5 }), { endsAt: 5 });
});
