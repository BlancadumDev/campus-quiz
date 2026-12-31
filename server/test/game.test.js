import { tmpDir } from './testEnv.js';
import fs from 'node:fs';
import path from 'node:path';
import test, { before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  startServer, http, register, importQuiz, buildQuestions, connect, closeSockets, sleep,
} from './helpers.js';

let server;
let quizId;
before(async () => {
  server = await startServer();
  quizId = (await importQuiz(server, buildQuestions(3, { explanation: 'Porque sí.' }))).id;
});
after(async () => {
  closeSockets();
  await server?.stop();
});

let playerCounter = 0;
async function join(pin, name = `J${(playerCounter += 1)}`) {
  const player = await connect(server);
  const credentials = { pin, name, playerId: `id-${name}` };
  const res = await player.ask('player:join', credentials);
  assert.equal(res.ok, true, res.error);
  return Object.assign(player, { credentials });
}

/** Sala con anfitrión y `players` jugadores. */
async function createRoom(players = 1, id = quizId) {
  const host = await connect(server);
  const { pin, hostKey, error } = await host.ask('host:create_room', { quizId: id });
  assert.ok(pin, error);
  const list = [];
  for (let i = 0; i < players; i += 1) list.push(await join(pin));
  return { host, pin, hostKey, players: list };
}

async function start({ host, pin }) {
  assert.equal((await host.ask('host:start_game', { pin })).ok, true);
  return host.next('game:question');
}
const answer = (who, pin, optionIndex = 0, questionIndex) =>
  who.ask('player:submit_answer', { pin, optionIndex, questionIndex });

describe('partida', { concurrency: true }, () => {
  test('completa: puntos, racha, explicación y podio', async () => {
    const room = await createRoom(2);
    const [a, b] = room.players;
    await start(room);
    for (const [i, choice] of [0, 0, 1].entries()) {
      const question = await a.next('game:question');
      assert.equal(question.correctIndex, undefined, 'la solución no se envía antes de tiempo');
      assert.equal(question.explanation, undefined);
      await answer(a, room.pin, choice, i);
      await answer(b, room.pin, 1, i);
      const result = await a.next('player:question_result');
      assert.deepEqual([result.isCorrect, result.correctText, result.explanation], [choice === 0, 'Bien', 'Porque sí.']);
      if (i === 1) assert.equal(result.streak, 2);
      room.host.emit('host:next_question', { pin: room.pin });
    }
    const final = await b.next('game:finished');
    assert.equal(final.podium[0].name, a.credentials.name);
    assert.ok(final.podium[0].score > 100);
    assert.equal(final.podium[1].score, 0);
  });

  test('el anfitrión también puede jugar y dejar de hacerlo', async () => {
    const { host, pin, players } = await createRoom(1);
    const play = (playing, name = 'Ana') => host.ask('host:set_playing', { pin, playing, name });
    assert.ok((await play(true, players[0].credentials.name)).error, 'apodo repetido');
    assert.equal((await play(true)).ok, true);
    assert.equal((await play(false)).ok, true);
    assert.equal((await play(true)).ok, true);
    await start({ host, pin });
    assert.ok((await play(false)).error, 'no se cambia a mitad de partida');
    assert.equal((await answer(host, pin)).ok, true);
    assert.equal(host.received('game:question_results'), false, 'espera al otro jugador');
    await answer(players[0], pin);
    assert.equal((await host.next('player:question_result')).isCorrect, true);
  });

  test('si se acaba el tiempo, quien no respondió recibe el resultado', async () => {
    const quiz = await importQuiz(server, buildQuestions(1, { timeLimit: 5 }));
    const room = await createRoom(1, quiz.id);
    await start(room);
    const result = await room.players[0].next('player:question_result', 7000);
    assert.deepEqual([result.answered, result.isCorrect, result.pointsEarned], [false, false, 0]);
    assert.ok((await answer(room.players[0], room.pin)).error, 'ya es tarde');
  });

  test('un doble clic en «Siguiente» no salta preguntas', async () => {
    const room = await createRoom(1);
    await start(room);
    await answer(room.players[0], room.pin);
    room.host.emit('host:next_question', { pin: room.pin });
    room.host.emit('host:next_question', { pin: room.pin });
    assert.equal((await room.host.next('game:question')).questionIndex, 1);
    await sleep(120);
    assert.equal(room.host.received('game:question'), false);
  });

  test('revancha: misma sala, marcador a cero y sin quien se fue', async () => {
    const quiz = await importQuiz(server, buildQuestions(1));
    const room = await createRoom(2, quiz.id);
    assert.ok((await room.host.ask('host:rematch', { pin: room.pin })).error, 'aún no ha terminado');
    await start(room);
    for (const p of room.players) await answer(p, room.pin);
    room.host.emit('host:next_question', { pin: room.pin });
    await room.host.next('game:finished');
    room.players[1].emit('player:leave');
    await sleep(50);
    const state = await room.host.ask('host:rematch', { pin: room.pin });
    assert.deepEqual([state.phase, state.pin, state.players.length], ['lobby', room.pin, 1]);
    await room.players[0].next('game:rematch');
    await start(room);
    room.host.clear();
    room.host.emit('host:end_question', { pin: room.pin });
    const { leaderboard } = await room.host.next('game:question_results');
    assert.equal(leaderboard[0].score, 0, 'no arrastra puntos');
  });
});

describe('respuestas y acciones no válidas', { concurrency: true }, () => {
  test('respuestas rechazadas', async () => {
    const room = await createRoom(2);
    const [a] = room.players;
    assert.ok((await answer(a, room.pin)).error, 'antes de empezar');
    await start(room);
    for (const bad of [-1, 4, 1.5, NaN, null, 'x', '', [], {}, true]) {
      assert.ok((await answer(a, room.pin, bad)).error, `opción ${JSON.stringify(bad)}`);
    }
    assert.ok((await a.ask('player:submit_answer', { pin: room.pin })).error, 'sin opción');
    assert.ok((await answer(a, room.pin, 0, 7)).error, 'de otra pregunta');
    assert.ok((await answer(a, '000000')).error, 'sala inexistente');
    assert.equal((await answer(a, room.pin)).ok, true);
    assert.ok((await answer(a, room.pin, 1)).error, 'segunda respuesta');
    assert.ok((await answer(await connect(server), room.pin)).error, 'alguien de fuera');
  });

  test('entradas rechazadas', async () => {
    const { host, pin, players } = await createRoom(1);
    const guest = await connect(server);
    const tryJoin = (data) => guest.ask('player:join', { pin, name: 'Nuevo', ...data });
    assert.ok((await tryJoin({ pin: '' })).error);
    assert.ok((await tryJoin({ pin: '000000' })).error);
    assert.ok((await tryJoin({ name: players[0].credentials.name.toLowerCase() })).error, 'apodo repetido');
    assert.ok((await host.ask('player:join', { pin, name: 'Yo' })).error, 'el anfitrión no entra como invitado');
    await start({ host, pin });
    assert.ok((await tryJoin({})).error, 'partida empezada');
  });

  test('un jugador no puede hacer de anfitrión', async () => {
    const { host, pin, players } = await createRoom(1);
    const [intruder] = players;
    for (const event of ['host:start_game', 'host:set_playing', 'host:rematch', 'host:resume_room']) {
      assert.ok((await intruder.ask(event, { pin, playing: true, hostKey: 'falsa' })).error, event);
    }
    for (const event of ['host:next_question', 'host:end_question', 'host:close_room', 'host:kick_player']) {
      intruder.emit(event, { pin, playerId: intruder.credentials.playerId });
    }
    await sleep(80);
    assert.equal(intruder.received('room:closed'), false);
    assert.equal((await host.ask('host:start_game', { pin })).ok, true);
  });

  test('no se crea sala sin test ni se empieza sin jugadores', async () => {
    const host = await connect(server);
    assert.ok((await host.ask('host:create_room', { quizId: 'no-existe' })).error);
    const { pin } = await host.ask('host:create_room', { quizId });
    assert.ok((await host.ask('host:start_game', { pin })).error);
  });

  test('expulsar a un jugador', async () => {
    const { host, pin, players } = await createRoom(1);
    host.emit('host:kick_player', { pin, playerId: players[0].credentials.playerId });
    await players[0].next('room:kicked');
    assert.ok((await host.ask('host:start_game', { pin })).error, 'la sala queda vacía');
  });
});

describe('cortes de conexión', { concurrency: true }, () => {
  test('el jugador vuelve a la pregunta y conserva su respuesta', async () => {
    const room = await createRoom(2);
    const [a] = room.players;
    await start(room);
    await a.drop();
    let back = await a.ask('player:join', a.credentials);
    assert.deepEqual([back.reconnected, back.phase, back.answered], [true, 'question', undefined]);
    assert.equal((await answer(a, room.pin, 2)).ok, true);
    await a.drop();
    back = await a.ask('player:join', a.credentials);
    assert.deepEqual([back.answered, back.selectedIndex], [true, 2]);
  });

  test('el anfitrión recupera la sala en plena pregunta', async () => {
    const room = await createRoom(1);
    await start(room);
    await room.host.drop();
    assert.equal((await room.players[0].next('room:host_status')).connected, false);
    const state = await room.host.ask('host:resume_room', { pin: room.pin, hostKey: room.hostKey });
    assert.deepEqual([state.phase, state.question.questionIndex], ['question', 0]);
    await sleep(1000);
    assert.equal(room.players[0].received('room:closed'), false, 'no se cierra al vencer el margen');
  });

  test('la sala se cierra si el anfitrión no vuelve', async () => {
    const room = await createRoom(1);
    room.host.disconnect();
    await room.players[0].next('room:closed');
    const res = await (await connect(server)).ask('host:resume_room', { pin: room.pin, hostKey: room.hostKey });
    assert.ok(res.error);
  });

  test('un ausente no bloquea la ronda, pero un corte breve no la cierra', async () => {
    const room = await createRoom(2);
    await start(room);
    await answer(room.players[0], room.pin);
    room.players[1].disconnect();
    await sleep(120);
    assert.equal(room.host.received('game:question_results'), false);
    await room.host.next('game:question_results');
  });

  test('si alguien responde y se va, los demás siguen pudiendo responder', async () => {
    const room = await createRoom(3);
    const [a, b, c] = room.players;
    await start(room);
    await answer(a, room.pin);
    a.disconnect();
    await sleep(50);
    await answer(b, room.pin);
    assert.equal((await answer(c, room.pin)).ok, true);
  });

  test('al entrar en otra sala se deja de recibir la anterior', async () => {
    const [first, second] = [await createRoom(2), await createRoom(0)];
    const [a] = first.players;
    await a.ask('player:join', { ...a.credentials, pin: second.pin });
    a.clear();
    await start(first);
    assert.equal(a.received('game:question'), false);
  });

  test('abrir la partida en otra pestaña desplaza a la primera', async () => {
    const room = await createRoom(1);
    const second = await connect(server);
    assert.equal((await second.ask('player:join', room.players[0].credentials)).reconnected, true);
    await room.players[0].next('room:replaced');
  });
});

describe('robustez del servidor', () => {
  test('mensajes mal formados no tumban el servidor', async () => {
    const own = await startServer();
    const client = await connect(own);
    const events = [
      'host:create_room', 'host:resume_room', 'host:set_playing', 'host:start_game', 'host:end_question',
      'host:next_question', 'host:rematch', 'host:kick_player', 'host:close_room',
      'player:join', 'player:leave', 'player:submit_answer',
    ];
    for (const event of events) {
      client.emit(event);
      for (const payload of [null, undefined, 'texto', 7, [], {}, { pin: {} }, { pin: null, name: {} }]) {
        client.emit(event, payload);
        client.emit(event, payload, 'esto no es un callback');
        client.emit(event, payload, () => {});
      }
    }
    await sleep(150);
    try {
      assert.equal(own.exited, false, `el servidor se ha caído:\n${own.output.slice(-600)}`);
      assert.equal((await http(own, 'GET', '/api/health')).status, 200);
    } finally {
      client.disconnect();
      await own.stop();
    }
  });
});

test('si falla el guardado en disco, la partida termina igualmente', async () => {
  const dir = path.join(tmpDir, 'disco');
  const own = await startServer({ AUTH_MODE: 'local', DATA_FILE: path.join(dir, 'db.json') });
  try {
    const ana = await register(own, 'ana');
    const quiz = await importQuiz(own, buildQuestions(1), ana);
    const host = await connect(own, ana);
    const { pin } = await host.ask('host:create_room', { quizId: quiz.id });
    await host.ask('host:set_playing', { pin, playing: true });
    await host.ask('host:start_game', { pin });
    await host.next('game:question');
    await answer(host, pin);
    fs.rmSync(dir, { recursive: true });
    host.emit('host:next_question', { pin });
    assert.equal((await host.next('game:finished')).podium.length, 1);
    assert.equal((await http(own, 'POST', '/api/subjects', { name: 'S' }, ana)).status, 500);
    assert.equal(own.exited, false);
    host.disconnect();
  } finally {
    await own.stop();
  }
});

describe('con cuentas de usuario', () => {
  let own;
  before(async () => { own = await startServer({ AUTH_MODE: 'local' }); });
  after(() => own?.stop());

  test('sin sesión no se crea sala ni se juega', async () => {
    const guest = await connect(own);
    assert.ok((await guest.ask('host:create_room', { quizId: 'x' })).error);
    assert.ok((await guest.ask('player:join', { pin: '123456', name: 'X' })).error);
  });

  test('guarda puntos y mejor racha una sola vez, y protege el sitio de cada jugador', async () => {
    const [ana, beto, caro] = [await register(own, 'ana'), await register(own, 'beto'), await register(own, 'caro')];
    const quiz = await importQuiz(own, buildQuestions(3), ana);
    const host = await connect(own, ana);
    const player = await connect(own, beto);
    const { pin } = await host.ask('host:create_room', { quizId: quiz.id });
    await player.ask('player:join', { pin, name: 'beto', playerId: 'id-beto' });

    const thief = await connect(own, caro);
    const stolen = await thief.ask('player:join', { pin, name: 'caro', playerId: 'id-beto' });
    assert.notEqual(stolen.reconnected, true, 'otra cuenta no puede ocupar el sitio');

    await host.ask('host:start_game', { pin });
    for (const [i, choice] of [0, 0, 1].entries()) {
      await player.next('game:question');
      if (i === 1) {
        // Otro dispositivo de la misma cuenta, sin la sesión del navegador
        player.disconnect();
        await sleep(50);
        const other = await connect(own, beto);
        const back = await other.ask('player:join', { pin, name: 'beto', playerId: 'nuevo' });
        assert.deepEqual([back.reconnected, back.player.id], [true, 'id-beto']);
        Object.assign(player, other);
      }
      await player.ask('player:submit_answer', { pin, optionIndex: choice, questionIndex: i });
      host.emit('host:end_question', { pin });
      await host.next('game:question_results');
      host.emit('host:next_question', { pin });
      host.emit('host:next_question', { pin });
    }
    await host.next('game:finished');
    const { stats } = (await http(own, 'GET', '/api/friends/dashboard', undefined, beto)).body;
    assert.deepEqual([stats.groupGames, stats.bestStreak], [1, 2]);
  });
});
