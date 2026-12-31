import { tmpDir } from './testEnv.js';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const ENTRY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'index.js');
export const PASSWORD = 'Prueba-Segura-2026!';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Arranca el servidor real en un proceso aparte, con base de datos temporal y tiempos cortos. */
export async function startServer(env = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, [ENTRY], {
    env: {
      PATH: process.env.PATH,
      AUTH_MODE: 'open',
      COUNTDOWN_MS: '40',
      ANSWER_GRACE_MS: '300',
      RECONNECT_GRACE_MS: '800',
      DATA_FILE: path.join(tmpDir, `db-${port}.json`),
      ...env,
      PORT: String(port),
    },
  });
  let output = '';
  let exited = false;
  const closed = new Promise((resolve) => child.once('exit', () => { exited = true; resolve(); }));
  child.stderr.on('data', (d) => { output += d; });
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (d) => {
      output += d;
      if (output.includes('servidor activo')) resolve();
    });
    closed.then(() => reject(new Error(`El servidor no arrancó:\n${output}`)));
  });
  return {
    url: `http://localhost:${port}`,
    get exited() { return exited; },
    get output() { return output; },
    stop() { child.kill(); return closed; },
  };
}

/** Petición HTTP; `body` puede ser un objeto o un texto sin procesar. */
export async function http(server, method, route, body, { cookie, headers = {} } = {}) {
  const res = await fetch(server.url + route, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* respuesta que no es JSON */ }
  return { status: res.status, body: json, text, cookie: res.headers.get('set-cookie') };
}

let ipCounter = 0;
/** Cada registro usa una IP distinta para no agotar el límite de registros. */
export async function register(server, name) {
  ipCounter += 1;
  const email = `${name}@example.com`;
  const res = await http(server, 'POST', '/api/auth/register', { name, email, password: PASSWORD }, {
    headers: { 'x-forwarded-for': `10.0.0.${ipCounter}` },
  });
  if (res.status !== 201) throw new Error(`Registro fallido: ${res.text}`);
  return { ...res.body.user, email, cookie: res.cookie.split(';')[0] };
}

export function buildQuestions(count = 2, extra = {}) {
  return Array.from({ length: count }, (_, i) => ({
    text: `Pregunta ${i + 1}`,
    options: ['Bien', 'Mal 1', 'Mal 2', 'Mal 3'],
    correctIndex: 0,
    timeLimit: 20,
    ...extra,
  }));
}

export async function importQuiz(server, questions = buildQuestions(), options = {}) {
  const res = await http(server, 'POST', '/api/quizzes/import', { subjectName: 'Pruebas', title: 'Test', questions }, options);
  if (res.status !== 201) throw new Error(`Importación fallida: ${res.text}`);
  return res.body.quizzes[0];
}

const openSockets = new Set();
export function closeSockets() {
  for (const s of openSockets) s.disconnect();
  openSockets.clear();
}

export async function connect(server, { cookie } = {}) {
  const socket = io(server.url, {
    transports: ['websocket'],
    forceNew: true,
    reconnectionDelay: 20,
    extraHeaders: cookie ? { cookie } : {},
  });
  openSockets.add(socket);
  const pending = [];
  const waiters = [];
  socket.onAny((event, data) => {
    const idx = waiters.findIndex((w) => w.event === event);
    if (idx >= 0) waiters.splice(idx, 1)[0].resolve(data);
    else pending.push({ event, data });
  });
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });

  return {
    socket,
    emit: (...args) => socket.emit(...args),
    ask: (event, payload) => socket.timeout(2000).emitWithAck(event, payload),
    /** Siguiente evento de ese tipo, aunque ya hubiera llegado. */
    next(event, ms = 2000) {
      const idx = pending.findIndex((e) => e.event === event);
      if (idx >= 0) return Promise.resolve(pending.splice(idx, 1)[0].data);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`No llegó «${event}»`)), ms);
        waiters.push({ event, resolve: (d) => { clearTimeout(timer); resolve(d); } });
      });
    },
    received: (event) => pending.some((e) => e.event === event),
    count: (event) => pending.filter((e) => e.event === event).length,
    clear: () => { pending.length = 0; },
    disconnect: () => socket.disconnect(),
    /** Corta la conexión de golpe y espera a que se restablezca con otro id. */
    async drop() {
      const back = new Promise((resolve) => socket.once('connect', resolve));
      socket.io.engine.close();
      await back;
    },
  };
}
