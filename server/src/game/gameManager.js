import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import { resolveUserFromHeaders } from '../auth/authAdapter.js';
import { quizRepository } from '../repositories/quizRepository.js';
import { shuffleQuizQuestions } from '../utils/shuffle.js';

const AVATAR_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#10b981',
  '#06b6d4', '#3b82f6', '#6366f1', '#ec4899',
];

function generatePin(existingPins) {
  let pin;
  do {
    pin = String(Math.floor(100000 + Math.random() * 900000));
  } while (existingPins.has(pin));
  return pin;
}

function getLeaderboard(room) {
  return Array.from(room.players.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.correctCount - a.correctCount;
    })
    .map((p, index) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      score: p.score,
      streak: p.streak,
      correctCount: p.correctCount,
      lastEarned: p.lastEarned,
      rank: index + 1,
      connected: p.connected,
    }));
}

function sanitizePlayersForLobby(room) {
  return Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    connected: p.connected,
    isHost: Boolean(p.isHost),
  }));
}

const COUNTDOWN_MS = config.countdownMs;
const ANSWER_GRACE_MS = config.answerGraceMs;

function generatePlayerId() {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function setupGameSocket(io) {
  const rooms = new Map(); // pin -> room

  function clearRoomTimer(room) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }

  function closeRoom(room, message) {
    clearRoomTimer(room);
    clearTimeout(room.hostGraceTimer);
    io.to(room.pin).emit('room:closed', { message });
    io.in(room.pin).socketsLeave(room.pin);
    rooms.delete(room.pin);
  }

  function emitPlayers(room) {
    io.to(room.hostSocketId).emit('room:players_updated', {
      players: sanitizePlayersForLobby(room),
    });
  }

  function createPlayer(room, { id, userId, socketId, name, isHost = false }) {
    const player = {
      id,
      userId,
      socketId,
      name,
      isHost,
      color: AVATAR_COLORS[room.players.size % AVATAR_COLORS.length],
      score: 0,
      streak: 0,
      bestStreak: 0,
      correctCount: 0,
      lastEarned: 0,
      connected: true,
      disconnectedAt: 0,
    };
    room.players.set(player.id, player);
    return player;
  }

  function isNameTaken(room, name) {
    return Array.from(room.players.values()).some(
      (p) => p.name.toLowerCase() === name.toLowerCase()
    );
  }

  // Jugadores a los que la ronda debe esperar: conectados o con un corte muy reciente
  function isExpectedToAnswer(player) {
    return player.connected || Date.now() - player.disconnectedAt < ANSWER_GRACE_MS;
  }

  function buildAnswerProgress(room) {
    const counted = Array.from(room.players.values()).filter(
      (p) => p.connected || room.currentAnswers.has(p.id)
    );
    return { answeredCount: room.currentAnswers.size, totalPlayers: counted.length };
  }

  function endQuestionIfEveryoneAnswered(room) {
    if (rooms.get(room.pin) !== room || room.phase !== 'question') return;
    const players = Array.from(room.players.values());
    if (!players.some((p) => p.connected)) return;
    const pending = players.some((p) => isExpectedToAnswer(p) && !room.currentAnswers.has(p.id));
    if (!pending) endCurrentQuestion(room.pin);
  }

  function markDisconnected(room, player, { left = false } = {}) {
    player.connected = false;
    player.disconnectedAt = left ? 0 : Date.now();

    if (room.phase === 'lobby') {
      if (left) {
        room.players.delete(player.id);
      } else {
        const since = player.disconnectedAt;
        setTimeout(() => {
          if (rooms.get(room.pin) !== room || room.phase !== 'lobby') return;
          if (player.connected || player.disconnectedAt !== since) return;
          room.players.delete(player.id);
          emitPlayers(room);
        }, config.reconnectGraceMs).unref();
      }
    }
    emitPlayers(room);

    if (room.phase === 'question') {
      io.to(room.hostSocketId).emit('game:answer_progress', buildAnswerProgress(room));
      if (left) endQuestionIfEveryoneAnswered(room);
      else setTimeout(() => endQuestionIfEveryoneAnswered(room), ANSWER_GRACE_MS + 50).unref();
    }
  }

  // Un socket solo participa en una sala: al entrar en otra, abandona la anterior
  function leaveCurrentRoom(socket) {
    const { pin, role, playerId } = socket.data;
    socket.data.pin = null;
    socket.data.role = null;
    socket.data.playerId = null;
    if (!pin) return;
    socket.leave(pin);
    const room = rooms.get(pin);
    if (!room) return;

    if (role === 'host') {
      if (room.hostSocketId === socket.id) closeRoom(room, 'El anfitrión ha cerrado la sala.');
      return;
    }
    const player = room.players.get(playerId);
    if (player && player.socketId === socket.id) markDisconnected(room, player, { left: true });
  }

  // Expulsa de la sala a un socket antiguo cuando la misma persona entra desde otro
  function detachOldSocket(room, oldSocketId, socket) {
    if (!oldSocketId || oldSocketId === socket.id) return;
    const old = io.sockets.sockets.get(oldSocketId);
    if (!old) return;
    old.leave(room.pin);
    old.data.pin = null;
    old.data.role = null;
    old.data.playerId = null;
    old.emit('room:replaced', { message: 'Has abierto esta partida en otra pestaña o dispositivo.' });
  }

  // Estado de la fase actual, para quien vuelve a entrar en la sala
  function buildPhaseSnapshot(room, player) {
    const snapshot = { phase: room.phase };
    if (room.phase === 'countdown') {
      snapshot.countdown = buildCountdownPayload(room);
    } else if (room.phase === 'question' || room.phase === 'reveal') {
      snapshot.question = buildQuestionPayload(room);
      const answer = player && room.currentAnswers.get(player.id);
      if (answer) {
        snapshot.answered = true;
        snapshot.selectedIndex = answer.optionIndex;
      }
      if (room.phase === 'reveal' && player) {
        snapshot.result = buildPlayerResult(room, player, room.lastRankById);
      }
    } else if (room.phase === 'finished') {
      snapshot.finalData = room.lastFinalData;
    }
    return snapshot;
  }

  function buildCountdownPayload(room) {
    return {
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.quiz.questions.length,
      text: room.quiz.questions[room.currentQuestionIndex].text,
      endsAt: room.countdownEndsAt,
      serverNow: Date.now(),
      durationMs: COUNTDOWN_MS,
    };
  }

  function buildQuestionPayload(room) {
    const question = room.quiz.questions[room.currentQuestionIndex];
    const connectedCount = Array.from(room.players.values()).filter((p) => p.connected).length;
    return {
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.quiz.questions.length,
      text: question.text,
      options: question.options,
      timeLimit: question.timeLimit,
      endsAt: room.questionEndsAt,
      serverNow: Date.now(),
      totalPlayers: connectedCount,
    };
  }

  function buildPlayerResult(room, player, rankById) {
    const question = room.quiz.questions[room.currentQuestionIndex];
    const answer = room.currentAnswers.get(player.id);
    return {
      answered: Boolean(answer),
      selectedIndex: answer ? answer.optionIndex : null,
      correctIndex: question.correctIndex,
      correctText: question.options[question.correctIndex],
      explanation: question.explanation || '',
      isCorrect: answer ? answer.isCorrect : false,
      pointsEarned: answer ? answer.pointsEarned : 0,
      totalScore: player.score,
      streak: player.streak,
      rank: rankById.get(player.id) || 0,
      totalPlayers: room.players.size,
    };
  }

  function endCurrentQuestion(pin) {
    const room = rooms.get(pin);
    if (!room || room.phase !== 'question') return;

    clearRoomTimer(room);
    room.phase = 'reveal';

    const question = room.quiz.questions[room.currentQuestionIndex];
    const distribution = [0, 0, 0, 0];

    for (const answer of room.currentAnswers.values()) {
      if (answer.optionIndex >= 0 && answer.optionIndex < 4) {
        distribution[answer.optionIndex] += 1;
      }
    }

    const leaderboard = getLeaderboard(room);
    const rankById = new Map(leaderboard.map((p) => [p.id, p.rank]));
    room.lastRankById = rankById;

    // Emitir resultado detallado al anfitrión
    room.lastResults = {
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.quiz.questions.length,
      correctIndex: question.correctIndex,
      explanation: question.explanation || '',
      distribution,
      answeredCount: room.currentAnswers.size,
      totalPlayers: room.players.size,
      leaderboard: leaderboard.slice(0, 10),
      fullLeaderboardCount: leaderboard.length,
      isLastQuestion: room.currentQuestionIndex >= room.quiz.questions.length - 1,
    };
    io.to(room.hostSocketId).emit('game:question_results', room.lastResults);

    // Emitir resultado personal a cada jugador
    for (const player of room.players.values()) {
      if (!player.connected) continue;
      io.to(player.socketId).emit('player:question_result', buildPlayerResult(room, player, rankById));
    }
  }

  function beginQuestionRound(pin, questionIndex) {
    const room = rooms.get(pin);
    if (!room) return;

    clearRoomTimer(room);
    const question = room.quiz.questions[questionIndex];
    if (!question) {
      finishGame(pin);
      return;
    }

    room.phase = 'question';
    room.currentQuestionIndex = questionIndex;
    room.currentAnswers = new Map();
    room.questionStartedAt = Date.now();
    const durationMs = question.timeLimit * 1000;
    room.questionEndsAt = room.questionStartedAt + durationMs;

    // Resetear ganancia de la ronda anterior
    for (const player of room.players.values()) {
      player.lastEarned = 0;
    }

    io.to(pin).emit('game:question', buildQuestionPayload(room));

    room.timer = setTimeout(() => {
      endCurrentQuestion(pin);
    }, durationMs);
  }

  function startQuestion(pin, questionIndex) {
    const room = rooms.get(pin);
    if (!room) return;

    clearRoomTimer(room);
    const question = room.quiz.questions[questionIndex];
    if (!question) {
      finishGame(pin);
      return;
    }

    room.phase = 'countdown';
    room.currentQuestionIndex = questionIndex;
    room.countdownEndsAt = Date.now() + COUNTDOWN_MS;

    io.to(pin).emit('game:countdown', buildCountdownPayload(room));

    room.timer = setTimeout(() => {
      beginQuestionRound(pin, questionIndex);
    }, COUNTDOWN_MS);
  }

  function finishGame(pin) {
    const room = rooms.get(pin);
    if (!room) return;

    clearRoomTimer(room);
    room.phase = 'finished';
    const leaderboard = getLeaderboard(room);
    for (const player of room.players.values()) {
      if (player.userId && config.authMode !== 'open') {
        // Si no se puede guardar, la partida debe terminar igualmente para todos
        try {
          quizRepository.recordUserScore(player.userId, player.score, 'group', {
            quizId: room.quiz.id || null,
            quizTitle: room.quiz.title || 'Partida en equipo',
            subjectName: room.quiz.subject?.name || '',
            correctCount: player.correctCount || 0,
            totalQuestions: room.quiz.questions?.length || 0,
            bestStreak: player.bestStreak || 0,
          });
        } catch (err) {
          console.error('No se pudo guardar la puntuación:', err);
        }
      }
    }
    room.lastFinalData = {
      quizTitle: room.quiz.title,
      subjectName: room.quiz.subject?.name || '',
      podium: leaderboard.slice(0, 3),
      leaderboard,
    };

    io.to(pin).emit('game:finished', room.lastFinalData);
  }

  function getHostPlayer(room) {
    return Array.from(room.players.values()).find((p) => p.isHost) || null;
  }

  function buildHostState(room) {
    const { quiz } = room;
    return {
      pin: room.pin,
      hostKey: room.hostKey,
      quiz: {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        subject: quiz.subject,
        questionCount: quiz.questions.length,
      },
      players: sanitizePlayersForLobby(room),
      progress: buildAnswerProgress(room),
      results: room.phase === 'reveal' ? room.lastResults : null,
      ...buildPhaseSnapshot(room, getHostPlayer(room)),
    };
  }

  io.on('connection', (socket) => {
    // Los mensajes vienen de fuera: uno mal formado no debe tumbar el servidor para todos
    const on = (event, handler) => {
      socket.on(event, (payload, ack) => {
        const callback = [payload, ack].find((arg) => typeof arg === 'function');
        const data = payload && typeof payload === 'object' ? payload : {};
        try {
          handler(data, callback);
        } catch (err) {
          console.error(`Error al procesar ${event}:`, err);
          callback?.({ error: 'Se ha producido un error inesperado.' });
        }
      });
    };

    // ---- Anfitrión ----

    on('host:create_room', ({ quizId }, callback) => {
      const hostUser = resolveUserFromHeaders(socket.handshake?.headers);
      if (config.authMode !== 'open' && !hostUser) {
        const err = { error: 'Debes iniciar sesión para presentar un test.' };
        if (callback) callback(err);
        return;
      }
      const ownerId = config.authMode === 'open' ? null : hostUser.id;
      const quiz = quizRepository.getQuiz(quizId, ownerId);
      if (!quiz) {
        const err = { error: 'No se encontró el test seleccionado.' };
        if (callback) callback(err);
        return;
      }
      if (!quiz.questions || quiz.questions.length === 0) {
        const err = { error: 'Este test no tiene preguntas todavía.' };
        if (callback) callback(err);
        return;
      }

      leaveCurrentRoom(socket);
      const pin = generatePin(rooms);
      const room = {
        pin,
        hostSocketId: socket.id,
        hostKey: randomUUID(), // secreto para que solo el anfitrión pueda recuperar la sala
        hostConnected: true,
        hostGraceTimer: null,
        quiz,
        phase: 'lobby',
        players: new Map(),
        currentQuestionIndex: -1,
        currentAnswers: new Map(),
        questionStartedAt: 0,
        questionEndsAt: 0,
        timer: null,
      };

      rooms.set(pin, room);
      socket.join(pin);
      socket.data.pin = pin;
      socket.data.role = 'host';

      if (callback) callback(buildHostState(room));
    });

    // Recuperar la sala tras un corte de conexión o una recarga de la página
    on('host:resume_room', ({ pin, hostKey }, callback) => {
      const room = rooms.get(pin);
      if (!room || !hostKey || room.hostKey !== hostKey) {
        if (callback) callback({ error: 'La sala ya no está disponible.' });
        return;
      }
      if (socket.data.pin !== pin) leaveCurrentRoom(socket);
      detachOldSocket(room, room.hostSocketId, socket);

      clearTimeout(room.hostGraceTimer);
      room.hostSocketId = socket.id;
      room.hostConnected = true;
      socket.join(pin);
      socket.data.pin = pin;
      socket.data.role = 'host';

      const hostPlayer = getHostPlayer(room);
      if (hostPlayer) {
        hostPlayer.socketId = socket.id;
        hostPlayer.connected = true;
        socket.data.playerId = hostPlayer.id;
      }

      socket.to(pin).emit('room:host_status', { connected: true });
      if (callback) callback(buildHostState(room));
    });

    // El anfitrión decide si, además de presentar, también juega
    on('host:set_playing', ({ pin, playing, name }, callback) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id || room.phase !== 'lobby') {
        if (callback) callback({ error: 'Ahora no se puede cambiar.' });
        return;
      }
      const current = getHostPlayer(room);
      if (playing && !current) {
        const hostUser = resolveUserFromHeaders(socket.handshake?.headers);
        const cleanName = String(name || hostUser?.name || 'Anfitrión').trim().slice(0, 20) || 'Anfitrión';
        if (isNameTaken(room, cleanName)) {
          if (callback) callback({ error: `El apodo «${cleanName}» ya está en uso en la sala.` });
          return;
        }
        const player = createPlayer(room, {
          id: generatePlayerId(),
          userId: hostUser?.id || null,
          socketId: socket.id,
          name: cleanName,
          isHost: true,
        });
        socket.data.playerId = player.id;
      } else if (!playing && current) {
        room.players.delete(current.id);
        socket.data.playerId = null;
      }
      emitPlayers(room);
      if (callback) callback({ ok: true });
    });

    on('host:start_game', ({ pin }, callback) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) {
        if (callback) callback({ error: 'Sala no válida.' });
        return;
      }
      if (room.phase !== 'lobby') {
        if (callback) callback({ ok: true });
        return;
      }
      if (!Array.from(room.players.values()).some((p) => p.connected)) {
        if (callback) callback({ error: 'Necesitas al menos 1 jugador para empezar.' });
        return;
      }
      if (callback) callback({ ok: true });
      startQuestion(pin, 0);
    });

    on('host:end_question', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      endCurrentQuestion(pin);
    });

    on('host:next_question', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      // Evita que un doble clic salte una pregunta o guarde dos veces la puntuación
      if (room.phase !== 'reveal') return;
      const nextIdx = room.currentQuestionIndex + 1;
      if (nextIdx < room.quiz.questions.length) {
        startQuestion(pin, nextIdx);
      } else {
        finishGame(pin);
      }
    });

    // Revancha: misma sala, mismo PIN y mismos jugadores, con marcadores a cero y preguntas barajadas
    on('host:rematch', ({ pin }, callback) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id || room.phase !== 'finished') {
        if (callback) callback({ error: 'Ahora no se puede empezar la revancha.' });
        return;
      }

      // Otro orden de preguntas y respuestas, para que no valga con recordar la posición
      room.quiz = { ...room.quiz, questions: shuffleQuizQuestions(room.quiz.questions) };
      room.phase = 'lobby';
      room.currentQuestionIndex = -1;
      room.currentAnswers = new Map();
      room.lastResults = null;
      room.lastFinalData = null;
      for (const player of Array.from(room.players.values())) {
        // Quien pulsó «Salir» no vuelve; a quien se le cortó la conexión se le guarda el sitio
        if (!player.connected && !player.disconnectedAt) {
          room.players.delete(player.id);
          continue;
        }
        player.score = 0;
        player.streak = 0;
        player.bestStreak = 0;
        player.correctCount = 0;
        player.lastEarned = 0;
        if (!player.connected) markDisconnected(room, player);
      }

      socket.to(pin).emit('game:rematch');
      if (callback) callback(buildHostState(room));
    });

    on('host:kick_player', ({ pin, playerId }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.phase !== 'lobby') return;

      const player = room.players.get(playerId);
      if (!player || player.isHost) return;

      const targetSocket = io.sockets.sockets.get(player.socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', { message: 'El anfitrión te ha sacado de la sala.' });
        targetSocket.leave(pin);
        targetSocket.data.pin = null;
        targetSocket.data.role = null;
        targetSocket.data.playerId = null;
      }

      room.players.delete(playerId);
      io.to(room.hostSocketId).emit('room:players_updated', {
        players: sanitizePlayersForLobby(room),
      });
    });

    on('host:close_room', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      leaveCurrentRoom(socket);
    });

    // ---- Jugador ----

    on('player:join', ({ pin, name, playerId: incomingPlayerId }, callback) => {
      const authUser = resolveUserFromHeaders(socket.handshake?.headers);
      if (config.authMode !== 'open' && !authUser) {
        if (callback) callback({ error: 'Debes iniciar sesión o registrarte para jugar.' });
        return;
      }

      const cleanPin = String(pin || '').trim();
      const cleanName = String(name || authUser?.name || '').trim().slice(0, 20);

      if (!cleanPin) {
        if (callback) callback({ error: 'Introduce el código PIN.' });
        return;
      }

      const room = rooms.get(cleanPin);
      if (!room) {
        if (callback) callback({ error: 'No existe ninguna partida con ese PIN.' });
        return;
      }

      if (room.hostSocketId === socket.id) {
        if (callback) callback({ error: 'Eres el anfitrión de esta sala: activa «Yo también juego».' });
        return;
      }

      // Reconexión: por playerId o, si se perdió la sesión del navegador, por cuenta
      let existing = room.players.get(incomingPlayerId);
      if (!existing && config.authMode !== 'open') {
        existing = Array.from(room.players.values()).find(
          (p) => !p.connected && !p.isHost && p.userId === authUser.id
        );
      }
      if (existing && config.authMode !== 'open' && existing.userId !== authUser.id) {
        if (callback) callback({ error: 'Ese sitio pertenece a otra cuenta.' });
        return;
      }
      if (existing?.isHost) {
        if (callback) callback({ error: 'Ese jugador es el anfitrión de la sala.' });
        return;
      }
      if (existing) {
        if (socket.data.pin !== cleanPin || socket.data.playerId !== existing.id) {
          leaveCurrentRoom(socket);
        }
        detachOldSocket(room, existing.socketId, socket);
        existing.socketId = socket.id;
        existing.connected = true;
        socket.join(cleanPin);
        socket.data.pin = cleanPin;
        socket.data.role = 'player';
        socket.data.playerId = existing.id;

        emitPlayers(room);
        if (room.phase === 'question') {
          io.to(room.hostSocketId).emit('game:answer_progress', buildAnswerProgress(room));
        }

        if (callback) {
          callback({
            ok: true,
            reconnected: true,
            pin: cleanPin,
            player: { id: existing.id, name: existing.name, color: existing.color },
            quizTitle: room.quiz.title,
            subjectName: room.quiz.subject?.name || '',
            hostConnected: room.hostConnected,
            ...buildPhaseSnapshot(room, existing),
          });
        }
        return;
      }

      if (!cleanName) {
        if (callback) callback({ error: 'Introduce tu nombre o apodo.' });
        return;
      }
      if (room.phase !== 'lobby') {
        if (callback) callback({ error: 'La partida ya ha comenzado.' });
        return;
      }

      if (isNameTaken(room, cleanName)) {
        if (callback) callback({ error: 'Ese apodo ya está en uso en la sala.' });
        return;
      }

      leaveCurrentRoom(socket);
      const player = createPlayer(room, {
        id: incomingPlayerId || generatePlayerId(),
        userId: authUser?.id || null,
        socketId: socket.id,
        name: cleanName,
      });
      socket.join(cleanPin);
      socket.data.pin = cleanPin;
      socket.data.role = 'player';
      socket.data.playerId = player.id;

      emitPlayers(room);

      if (callback) {
        callback({
          ok: true,
          reconnected: false,
          hostConnected: room.hostConnected,
          phase: 'lobby',
          pin: cleanPin,
          player: { id: player.id, name: player.name, color: player.color },
          quizTitle: room.quiz.title,
          subjectName: room.quiz.subject?.name || '',
        });
      }
    });

    on('player:leave', () => {
      if (socket.data.role === 'player') leaveCurrentRoom(socket);
    });

    on('player:submit_answer', ({ pin, optionIndex, questionIndex }, callback) => {
      const room = rooms.get(String(pin || '').trim());
      if (!room || room.phase !== 'question') {
        if (callback) callback({ error: 'No hay una pregunta activa.' });
        return;
      }
      // Una respuesta que llega tarde no debe contar para la pregunta siguiente
      if (questionIndex !== undefined && questionIndex !== room.currentQuestionIndex) {
        if (callback) callback({ error: 'Esa pregunta ya ha terminado.' });
        return;
      }

      const player = room.players.get(socket.data.playerId);
      if (!player) {
        if (callback) callback({ error: 'Jugador no encontrado en la sala.' });
        return;
      }

      if (room.currentAnswers.has(player.id)) {
        if (callback) callback({ error: 'Ya has respondido a esta pregunta.' });
        return;
      }

      const idx = optionIndex;
      if (!Number.isInteger(idx) || idx < 0 || idx > 3) {
        if (callback) callback({ error: 'Opción no válida.' });
        return;
      }

      const question = room.quiz.questions[room.currentQuestionIndex];
      const elapsedMs = Math.max(0, Date.now() - room.questionStartedAt);
      const durationMs = question.timeLimit * 1000;
      const remainingRatio = Math.max(0, Math.min(1, 1 - elapsedMs / durationMs));
      const isCorrect = idx === question.correctIndex;

      let pointsEarned = 0;
      if (isCorrect) {
        player.streak += 1;
        player.bestStreak = Math.max(player.bestStreak, player.streak);
        player.correctCount += 1;
        const rawBase = Number(question.points) || 100;
        const normalizedBase = rawBase >= 200 ? Math.min(100, Math.round(rawBase / 10)) : Math.max(10, Math.min(100, rawBase));
        const speedPoints = Math.round(normalizedBase * (0.5 + 0.5 * remainingRatio));
        const streakBonus = Math.min(player.streak - 1, 5) * 5;
        pointsEarned = speedPoints + streakBonus;
        player.score += pointsEarned;
      } else {
        player.streak = 0;
      }
      player.lastEarned = pointsEarned;

      room.currentAnswers.set(player.id, {
        optionIndex: idx,
        isCorrect,
        pointsEarned,
        elapsedMs,
      });

      io.to(room.hostSocketId).emit('game:answer_progress', buildAnswerProgress(room));

      if (callback) callback({ ok: true, optionIndex: idx });

      endQuestionIfEveryoneAnswered(room);
    });

    // ---- Desconexión ----

    socket.on('disconnect', () => {
      const { pin, role, playerId } = socket.data || {};
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room) return;

      if (role === 'host') {
        if (room.hostSocketId !== socket.id) return;
        // La partida sigue viva un tiempo para que el anfitrión pueda volver
        room.hostConnected = false;
        clearTimeout(room.hostGraceTimer);
        room.hostGraceTimer = setTimeout(() => {
          if (rooms.get(pin) === room && !room.hostConnected) {
            closeRoom(room, 'El anfitrión se ha desconectado.');
          }
        }, config.reconnectGraceMs);
        room.hostGraceTimer.unref();
        io.to(pin).emit('room:host_status', { connected: false });
      }

      const player = room.players.get(playerId);
      // Si ya se reconectó con otro socket, ignorar la desconexión del socket antiguo
      if (player && player.socketId === socket.id) markDisconnected(room, player);
    });
  });
}
