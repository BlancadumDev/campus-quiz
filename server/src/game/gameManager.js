import { config } from '../config.js';
import { resolveUserFromHeaders } from '../auth/authAdapter.js';
import { quizRepository } from '../repositories/quizRepository.js';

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
  }));
}

const COUNTDOWN_MS = 3000;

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
    io.to(room.hostSocketId).emit('game:question_results', {
      questionIndex: room.currentQuestionIndex,
      totalQuestions: room.quiz.questions.length,
      correctIndex: question.correctIndex,
      distribution,
      answeredCount: room.currentAnswers.size,
      totalPlayers: room.players.size,
      leaderboard: leaderboard.slice(0, 10),
      fullLeaderboardCount: leaderboard.length,
      isLastQuestion: room.currentQuestionIndex >= room.quiz.questions.length - 1,
    });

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

    io.to(pin).emit('game:countdown', {
      questionIndex,
      totalQuestions: room.quiz.questions.length,
      text: question.text,
      endsAt: room.countdownEndsAt,
      durationMs: COUNTDOWN_MS,
    });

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
        quizRepository.recordUserScore(player.userId, player.score, 'group', {
          quizId: room.quiz.id || null,
          quizTitle: room.quiz.title || 'Partida en equipo',
          subjectName: room.quiz.subject?.name || '',
          correctCount: player.correctCount || 0,
          totalQuestions: room.quiz.questions?.length || 0,
          bestStreak: player.streak || 0,
        });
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

  io.on('connection', (socket) => {
    // ---- Anfitrión ----

    socket.on('host:create_room', ({ quizId }, callback) => {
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

      const pin = generatePin(rooms);
      const room = {
        pin,
        hostSocketId: socket.id,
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

      const payload = {
        pin,
        quiz: {
          id: quiz.id,
          title: quiz.title,
          description: quiz.description,
          subject: quiz.subject,
          questionCount: quiz.questions.length,
        },
        players: [],
      };
      if (callback) callback(payload);
    });

    socket.on('host:start_game', ({ pin }, callback) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) {
        if (callback) callback({ error: 'Sala no válida.' });
        return;
      }
      if (room.players.size === 0) {
        if (callback) callback({ error: 'Necesitas al menos 1 jugador para empezar.' });
        return;
      }
      if (callback) callback({ ok: true });
      startQuestion(pin, 0);
    });

    socket.on('host:end_question', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      endCurrentQuestion(pin);
    });

    socket.on('host:next_question', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      const nextIdx = room.currentQuestionIndex + 1;
      if (nextIdx < room.quiz.questions.length) {
        startQuestion(pin, nextIdx);
      } else {
        finishGame(pin);
      }
    });

    socket.on('host:kick_player', ({ pin, playerId }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      if (room.phase !== 'lobby') return;

      const player = room.players.get(playerId);
      if (!player) return;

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

    socket.on('host:close_room', ({ pin }) => {
      const room = rooms.get(pin);
      if (!room || room.hostSocketId !== socket.id) return;
      clearRoomTimer(room);
      io.to(pin).emit('room:closed', { message: 'El anfitrión ha cerrado la sala.' });
      rooms.delete(pin);
    });

    // ---- Jugador ----

    socket.on('player:join', ({ pin, name, playerId: incomingPlayerId }, callback) => {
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

      // Intentar reconexión si ya existía este playerId en la sala
      if (incomingPlayerId && room.players.has(incomingPlayerId)) {
        const existing = room.players.get(incomingPlayerId);
        existing.socketId = socket.id;
        existing.connected = true;
        socket.join(cleanPin);
        socket.data.pin = cleanPin;
        socket.data.role = 'player';
        socket.data.playerId = existing.id;

        io.to(room.hostSocketId).emit('room:players_updated', {
          players: sanitizePlayersForLobby(room),
        });

        const response = {
          ok: true,
          reconnected: true,
          pin: cleanPin,
          phase: room.phase,
          player: { id: existing.id, name: existing.name, color: existing.color },
          quizTitle: room.quiz.title,
          subjectName: room.quiz.subject?.name || '',
        };

        if (room.phase === 'countdown') {
          const question = room.quiz.questions[room.currentQuestionIndex];
          response.countdown = {
            questionIndex: room.currentQuestionIndex,
            totalQuestions: room.quiz.questions.length,
            text: question.text,
            endsAt: room.countdownEndsAt,
            durationMs: COUNTDOWN_MS,
          };
        } else if (room.phase === 'question') {
          response.question = buildQuestionPayload(room);
          const ans = room.currentAnswers.get(existing.id);
          if (ans) {
            response.answered = true;
            response.selectedIndex = ans.optionIndex;
          }
          const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected).length;
          io.to(room.hostSocketId).emit('game:answer_progress', {
            answeredCount: room.currentAnswers.size,
            totalPlayers: connectedPlayers,
          });
        } else if (room.phase === 'reveal') {
          const rankById = room.lastRankById || new Map(getLeaderboard(room).map((p) => [p.id, p.rank]));
          response.result = buildPlayerResult(room, existing, rankById);
        } else if (room.phase === 'finished') {
          response.finalData = room.lastFinalData;
        }

        if (callback) callback(response);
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

      const duplicate = Array.from(room.players.values()).some(
        (p) => p.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        if (callback) callback({ error: 'Ese apodo ya está en uso en la sala.' });
        return;
      }

      const newPlayerId = incomingPlayerId || generatePlayerId();
      const player = {
        id: newPlayerId,
        userId: authUser?.id || null,
        socketId: socket.id,
        name: cleanName,
        color: AVATAR_COLORS[room.players.size % AVATAR_COLORS.length],
        score: 0,
        streak: 0,
        correctCount: 0,
        lastEarned: 0,
        connected: true,
      };

      room.players.set(player.id, player);
      socket.join(cleanPin);
      socket.data.pin = cleanPin;
      socket.data.role = 'player';
      socket.data.playerId = player.id;

      io.to(room.hostSocketId).emit('room:players_updated', {
        players: sanitizePlayersForLobby(room),
      });

      if (callback) {
        callback({
          ok: true,
          reconnected: false,
          phase: 'lobby',
          pin: cleanPin,
          player: { id: player.id, name: player.name, color: player.color },
          quizTitle: room.quiz.title,
          subjectName: room.quiz.subject?.name || '',
        });
      }
    });

    socket.on('player:submit_answer', ({ pin, optionIndex }, callback) => {
      const room = rooms.get(String(pin || '').trim());
      if (!room || room.phase !== 'question') {
        if (callback) callback({ error: 'No hay una pregunta activa.' });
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

      const idx = Number(optionIndex);
      if (Number.isNaN(idx) || idx < 0 || idx > 3) {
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

      const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected).length;

      io.to(room.hostSocketId).emit('game:answer_progress', {
        answeredCount: room.currentAnswers.size,
        totalPlayers: connectedPlayers,
      });

      if (callback) callback({ ok: true, optionIndex: idx });

      if (connectedPlayers > 0 && room.currentAnswers.size >= connectedPlayers) {
        endCurrentQuestion(room.pin);
      }
    });

    // ---- Desconexión ----

    socket.on('disconnect', () => {
      const { pin, role, playerId } = socket.data || {};
      if (!pin) return;
      const room = rooms.get(pin);
      if (!room) return;

      if (role === 'host' && room.hostSocketId === socket.id) {
        clearRoomTimer(room);
        io.to(pin).emit('room:closed', { message: 'El anfitrión se ha desconectado.' });
        rooms.delete(pin);
        return;
      }

      if (role === 'player' && playerId && room.players.has(playerId)) {
        const player = room.players.get(playerId);
        // Si ya se reconectó con otro socket, ignorar la desconexión del socket antiguo
        if (player.socketId !== socket.id) return;

        if (room.phase === 'lobby') {
          room.players.delete(playerId);
          io.to(room.hostSocketId).emit('room:players_updated', {
            players: sanitizePlayersForLobby(room),
          });
        } else {
          player.connected = false;
        }
      }
    });
  });
}
