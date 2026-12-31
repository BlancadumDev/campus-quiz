import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, XCircle, Trophy, LogOut, Clock, Volume2, VolumeX, Flame } from 'lucide-react';
import { getSocket, withLocalDeadline } from '../socket.js';
import { OPTION_STYLES } from '../constants.js';
import {
  isMuted,
  setMuted as saveMuted,
  playCountdownTick,
  playAnswerSelect,
  playCorrect,
  playWrong,
} from '../sound.js';

const SESSION_KEY = 'campusquiz_player_session';

function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(data) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

function getOrCreatePlayerId(savedSession) {
  if (savedSession?.playerId) return savedSession.playerId;
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export default function PlayerGame({ initialPin = '', defaultName = '', onExit }) {
  const socketRef = useRef(null);
  const lastCountdownTickRef = useRef(null);
  const savedSessionRef = useRef(loadSession());
  const playerIdRef = useRef(getOrCreatePlayerId(savedSessionRef.current));

  // Datos con los que volver a entrar en la sala si se corta la conexión
  const joinedRef = useRef(null);
  const mountedRef = useRef(false);

  const [phase, setPhase] = useState('join'); // join | waiting | countdown | question | answered | result | finished | closed
  const [pin, setPin] = useState(initialPin || savedSessionRef.current?.pin || '');
  const [name, setName] = useState(savedSessionRef.current?.name || defaultName || '');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(() => isMuted());
  const [playerInfo, setPlayerInfo] = useState(null);
  const [quizTitle, setQuizTitle] = useState('');
  const [countdown, setCountdown] = useState(null);
  const [countdownLeft, setCountdownLeft] = useState(3);
  const [question, setQuestion] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [result, setResult] = useState(null);
  const [finalData, setFinalData] = useState(null);
  const [closedMessage, setClosedMessage] = useState('');
  const [online, setOnline] = useState(true);
  const [hostOnline, setHostOnline] = useState(true);

  const forgetSession = () => {
    joinedRef.current = null;
    clearSession();
  };

  const applyJoinResponse = (res) => {
    setPlayerInfo(res.player);
    setQuizTitle(res.quizTitle || '');
    setPin(res.pin);
    setError('');
    setHostOnline(res.hostConnected !== false);
    setClosedMessage('');
    const session = { pin: res.pin, name: res.player.name, playerId: res.player.id };
    playerIdRef.current = res.player.id;
    joinedRef.current = session;
    saveSession(session);

    if (res.phase === 'countdown' && res.countdown) {
      const nextCountdown = withLocalDeadline(res.countdown);
      setCountdown(nextCountdown);
      setCountdownLeft(Math.max(1, Math.ceil((nextCountdown.endsAt - Date.now()) / 1000)));
      setPhase('countdown');
    } else if (res.phase === 'question' && res.question) {
      const nextQuestion = withLocalDeadline(res.question);
      setQuestion(nextQuestion);
      setTimeLeft(Math.max(0, Math.ceil((nextQuestion.endsAt - Date.now()) / 1000)));
      if (res.answered) {
        setSelectedIndex(res.selectedIndex);
        setPhase('answered');
      } else {
        setSelectedIndex(null);
        setPhase('question');
      }
    } else if (res.phase === 'reveal' && res.result) {
      setResult(res.result);
      setPhase('result');
    } else if (res.phase === 'finished' && res.finalData) {
      setFinalData(res.finalData);
      setPhase('finished');
    } else {
      setPhase('waiting');
    }
  };

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const onCountdown = (data) => {
      const payload = withLocalDeadline(data);
      setCountdown(payload);
      lastCountdownTickRef.current = null;
      setCountdownLeft(Math.max(1, Math.ceil((payload.endsAt - Date.now()) / 1000)));
      setPhase('countdown');
    };
    const onQuestion = (data) => {
      const payload = withLocalDeadline(data);
      setQuestion(payload);
      setSelectedIndex(null);
      setError('');
      setResult(null);
      setTimeLeft(Math.max(0, Math.ceil((payload.endsAt - Date.now()) / 1000)));
      setPhase('question');
    };
    const onResult = (data) => {
      setResult(data);
      if (data?.isCorrect) playCorrect();
      else playWrong();
      setPhase('result');
    };
    const onFinished = (data) => {
      setFinalData(data);
      setPhase('finished');
    };
    const onClosed = ({ message }) => {
      setClosedMessage(message || 'La partida ha terminado.');
      forgetSession();
      // En el podio se conserva el resultado aunque el anfitrión cierre la sala
      setPhase((current) => (current === 'finished' ? current : 'closed'));
    };
    const onKicked = ({ message }) => {
      setClosedMessage(message || 'El anfitrión te ha sacado de la sala.');
      forgetSession();
      setPhase('closed');
    };

    const onRematch = () => {
      setResult(null);
      setFinalData(null);
      setSelectedIndex(null);
      setError('');
      setPhase('waiting');
    };
    const onHostStatus = ({ connected }) => setHostOnline(connected);

    // Tras cada (re)conexión el servidor nos ve como un socket nuevo: hay que volver a entrar
    const rejoin = () => {
      const session = joinedRef.current;
      if (!session) return;
      socket.emit('player:join', session, (res) => {
        if (joinedRef.current !== session) return;
        if (res?.ok) {
          applyJoinResponse(res);
          return;
        }
        forgetSession();
        setClosedMessage(res?.error || 'La partida ha terminado.');
        // Si aún no habíamos entrado, se queda en el formulario para unirse
        setPhase((current) => (current === 'join' || current === 'finished' ? current : 'closed'));
      });
    };
    const onConnect = () => {
      setOnline(true);
      rejoin();
    };
    const onDisconnect = () => setOnline(false);

    socket.on('game:countdown', onCountdown);
    socket.on('game:question', onQuestion);
    socket.on('player:question_result', onResult);
    socket.on('game:finished', onFinished);
    socket.on('game:rematch', onRematch);
    socket.on('room:closed', onClosed);
    socket.on('room:kicked', onKicked);
    socket.on('room:replaced', onKicked);
    socket.on('room:host_status', onHostStatus);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);

    // Auto-reconexión si hay sesión guardada para el mismo PIN
    const saved = savedSessionRef.current;
    if (saved?.pin && saved?.playerId && (!initialPin || initialPin === saved.pin)) {
      joinedRef.current = { pin: saved.pin, name: saved.name, playerId: saved.playerId };
    }
    // Si todavía no hay conexión, lo hará onConnect
    if (socket.connected) rejoin();

    return () => {
      socket.off('game:countdown', onCountdown);
      socket.off('game:question', onQuestion);
      socket.off('player:question_result', onResult);
      socket.off('game:finished', onFinished);
      socket.off('game:rematch', onRematch);
      socket.off('room:closed', onClosed);
      socket.off('room:kicked', onKicked);
      socket.off('room:replaced', onKicked);
      socket.off('room:host_status', onHostStatus);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [initialPin]);

  // Avisar al servidor al salir de la pantalla (el setTimeout ignora el remontaje de StrictMode)
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      setTimeout(() => {
        if (!mountedRef.current) socketRef.current?.emit('player:leave');
      }, 0);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'countdown' || !countdown?.endsAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((countdown.endsAt - Date.now()) / 1000));
      setCountdownLeft(remaining);
      if (remaining > 0 && remaining !== lastCountdownTickRef.current) {
        lastCountdownTickRef.current = remaining;
        playCountdownTick(remaining);
      }
    };
    tick();
    const interval = setInterval(tick, 120);
    return () => clearInterval(interval);
  }, [phase, countdown]);

  useEffect(() => {
    if (phase !== 'question' || !question?.endsAt) return;
    const interval = setInterval(() => {
      setTimeLeft(Math.max(0, Math.ceil((question.endsAt - Date.now()) / 1000)));
    }, 200);
    return () => clearInterval(interval);
  }, [phase, question]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
  };

  const handleJoin = (e) => {
    e.preventDefault();
    setError('');
    socketRef.current?.emit(
      'player:join',
      { pin, name, playerId: playerIdRef.current },
      (res) => {
        if (res?.error) {
          setError(res.error);
          return;
        }
        applyJoinResponse(res);
      }
    );
  };

  const handleAnswer = (idx) => {
    if (phase !== 'question') return;
    if (!socketRef.current?.connected) {
      setError('Sin conexión. En cuanto vuelva podrás responder.');
      return;
    }
    playAnswerSelect();
    setError('');
    setSelectedIndex(idx);
    setPhase('answered');
    socketRef.current.emit(
      'player:submit_answer',
      { pin, optionIndex: idx, questionIndex: question.questionIndex },
      (res) => {
        if (!res?.error) return;
        // La respuesta no se ha guardado: permitir volver a intentarlo
        setError(res.error);
        setPhase((current) => (current === 'answered' ? 'question' : current));
      }
    );
  };

  const handleExitClick = () => {
    forgetSession();
    onExit();
  };

  const myFinalRank = finalData?.leaderboard?.find((p) => p.id === playerInfo?.id);

  const bgByPhase =
    phase === 'result'
      ? result?.isCorrect
        ? '#15803d'
        : '#b91c1c'
      : '#1e1b4b';

  return (
    <div className="game-screen player-screen" style={{ background: bgByPhase, transition: 'background 0.25s ease' }}>
      <div className="game-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {playerInfo && (
            <span
              className="subject-dot"
              style={{ width: 12, height: 12, background: playerInfo.color }}
            />
          )}
          <span style={{ fontWeight: 700, fontSize: 15 }}>
            {playerInfo ? playerInfo.name : 'Unirse a partida'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}
            onClick={toggleMute}
            title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </button>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}
            onClick={handleExitClick}
          >
            <LogOut size={14} /> Salir
          </button>
        </div>
      </div>

      {!online && phase !== 'finished' && phase !== 'closed' && (
        <div className="connection-banner" role="status">
          Conexión perdida. Reconectando…
        </div>
      )}

      {online && !hostOnline && playerInfo && phase !== 'finished' && phase !== 'closed' && (
        <div className="connection-banner" role="status">
          El anfitrión ha perdido la conexión. Esperando a que vuelva…
        </div>
      )}

      {phase === 'join' && (
        <div className="player-center">
          <form
            className="card"
            onSubmit={handleJoin}
            style={{ width: '100%', maxWidth: 380, color: '#0f172a', textAlign: 'left' }}
          >
            <h2 style={{ fontSize: 22, marginBottom: 4 }}>Entrar a la sala</h2>
            <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 18px' }}>
              Confirma el PIN y elige tu apodo.
            </p>

            <div className="field" style={{ marginBottom: 12 }}>
              <label>Código PIN</label>
              <input
                className="input pin-input"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            <div className="field" style={{ marginBottom: 14 }}>
              <label>Tu apodo</label>
              <input
                className="input"
                maxLength={20}
                placeholder="Ej. Blanca"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                required
              />
            </div>

            {error && (
              <div className="error-banner" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              ¡Estoy dentro!
            </button>
          </form>
        </div>
      )}

      {phase === 'waiting' && (
        <div className="player-center">
          <div
            className="player-chip"
            style={{ background: playerInfo?.color || '#4f46e5', fontSize: 20, padding: '12px 24px' }}
          >
            {playerInfo?.name}
          </div>
          <h2 style={{ fontSize: 26 }}>¡Ya estás dentro!</h2>
          <p style={{ opacity: 0.82, maxWidth: 320, margin: 0 }}>
            {quizTitle ? `Test: ${quizTitle}. ` : ''}
            Mira la pantalla del anfitrión hasta que empiece la partida.
          </p>
        </div>
      )}

      {phase === 'countdown' && countdown && (
        <div className="countdown-stage">
          <span
            style={{
              background: 'rgba(255,255,255,0.16)',
              padding: '6px 14px',
              borderRadius: 999,
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            Pregunta {countdown.questionIndex + 1}/{countdown.totalQuestions}
          </span>
          <div key={countdownLeft} className="countdown-number">
            {countdownLeft > 0 ? countdownLeft : '¡Ya!'}
          </div>
          <p style={{ opacity: 0.85, fontSize: 16, margin: 0, maxWidth: 320 }}>
            ¡Atento a la pantalla! Las opciones salen en nada...
          </p>
        </div>
      )}

      {phase === 'question' && question && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              padding: '12px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span style={{ fontWeight: 700, fontSize: 14 }}>
              Pregunta {question.questionIndex + 1}/{question.totalQuestions}
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: timeLeft <= 5 ? '#dc2626' : 'rgba(255,255,255,0.16)',
                padding: '6px 12px',
                borderRadius: 999,
                fontWeight: 800,
              }}
            >
              <Clock size={14} /> {timeLeft}s
            </span>
          </div>

          <div
            style={{
              padding: '0 16px 8px',
              fontSize: 16,
              fontWeight: 600,
              textAlign: 'center',
              opacity: 0.94,
            }}
          >
            {question.text}
          </div>

          {error && (
            <div className="error-banner" role="alert" style={{ margin: '0 16px 4px' }}>
              {error}
            </div>
          )}

          <div className="player-options">
            {question.options.map((opt, idx) => {
              const style = OPTION_STYLES[idx];
              return (
                <button
                  key={idx}
                  className="option-tile"
                  style={{ background: style.bg }}
                  onClick={() => handleAnswer(idx)}
                >
                  <span className="option-shape" style={{ fontSize: 34 }}>
                    {style.shape}
                  </span>
                  <span style={{ fontSize: 15 }}>{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'answered' && (
        <div className="player-center">
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              background: OPTION_STYLES[selectedIndex]?.bg || '#4f46e5',
              display: 'grid',
              placeItems: 'center',
              fontSize: 34,
            }}
          >
            {OPTION_STYLES[selectedIndex]?.shape}
          </div>
          <h2 style={{ fontSize: 24 }}>Respuesta enviada</h2>
          <p style={{ opacity: 0.8, margin: 0 }}>Esperando a que acabe el tiempo...</p>
        </div>
      )}

      {phase === 'result' && result && (
        <div className="player-center">
          {result.isCorrect ? (
            <>
              <CheckCircle2 size={72} color="#bbf7d0" />
              <h2 style={{ fontSize: 32 }}>¡Correcto!</h2>
              <div style={{ fontSize: 24, fontWeight: 800 }}>+{result.pointsEarned} pts</div>
              {result.streak >= 2 && (
                <span className="streak-badge streak-badge-lg">
                  <Flame size={15} /> Racha de {result.streak}
                </span>
              )}
            </>
          ) : (
            <>
              <XCircle size={72} color="#fecaca" />
              <h2 style={{ fontSize: 30 }}>
                {result.answered ? 'Incorrecto' : '¡Se acabó el tiempo!'}
              </h2>
              <p style={{ opacity: 0.9, margin: 0 }}>
                La correcta era{' '}
                <strong>
                  {OPTION_STYLES[result.correctIndex]?.shape} {result.correctText}
                </strong>
              </p>
            </>
          )}

          {result.explanation && <p className="answer-explanation">{result.explanation}</p>}

          <div
            style={{
              marginTop: 12,
              background: 'rgba(0,0,0,0.2)',
              padding: '12px 22px',
              borderRadius: 14,
              fontSize: 15,
            }}
          >
            Puesto <strong>#{result.rank}</strong> de {result.totalPlayers} ·{' '}
            <strong>{result.totalScore} pts</strong>
          </div>
        </div>
      )}

      {phase === 'finished' && finalData && (
        <div className="player-center">
          <Trophy size={64} color="#fbbf24" />
          <h2 style={{ fontSize: 30 }}>¡Fin de la partida!</h2>
          {myFinalRank ? (
            <div
              style={{
                background: 'rgba(255,255,255,0.14)',
                borderRadius: 20,
                padding: '20px 32px',
              }}
            >
              <div style={{ fontSize: 14, opacity: 0.8 }}>Tu resultado</div>
              <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1.1 }}>
                #{myFinalRank.rank}
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                {myFinalRank.score} pts
              </div>
            </div>
          ) : null}
          <p style={{ opacity: 0.85, margin: 0, maxWidth: 340 }}>
            {closedMessage || 'Quédate aquí si queréis revancha: el anfitrión puede lanzarla con el mismo PIN.'}
          </p>
          <button
            className="btn btn-lg"
            style={{ background: '#fff', color: '#312e81', marginTop: 10 }}
            onClick={handleExitClick}
          >
            Volver al inicio
          </button>
        </div>
      )}

      {phase === 'closed' && (
        <div className="player-center">
          <h2>{closedMessage}</h2>
          <button className="btn btn-primary btn-lg" onClick={handleExitClick}>
            Volver al inicio
          </button>
        </div>
      )}
    </div>
  );
}
