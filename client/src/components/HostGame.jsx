import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Users,
  Play,
  SkipForward,
  LogOut,
  Trophy,
  Check,
  Copy,
  ArrowRight,
  Volume2,
  VolumeX,
  X,
  Flame,
  Share2,
} from 'lucide-react';
import { getSocket } from '../socket.js';
import { api } from '../api.js';
import { OPTION_STYLES } from '../constants.js';
import {
  isMuted,
  setMuted as saveMuted,
  playPlayerJoin,
  playCountdownTick,
  playQuestionStart,
  playTickUrgent,
  playTimeUp,
  playPodiumReveal,
} from '../sound.js';

const CONFETTI_COLORS = ['#fbbf24', '#e21b3c', '#1368ce', '#26890c', '#a855f7', '#38bdf8', '#fb7185'];
const CONFETTI_PIECES = Array.from({ length: 48 }, (_, i) => ({
  id: i,
  left: `${(i * 37) % 100}%`,
  delay: `${((i * 13) % 24) / 10}s`,
  duration: `${2.8 + ((i * 7) % 18) / 10}s`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: `${8 + (i % 5) * 2}px`,
  drift: `${((i % 2 === 0 ? 1 : -1) * (20 + (i * 11) % 50))}px`,
}));

export default function HostGame({ quizId, onExit }) {
  const socketRef = useRef(null);
  const prevPlayerCountRef = useRef(0);
  const lastCountdownTickRef = useRef(null);
  const lastUrgentTickRef = useRef(null);

  const [phase, setPhase] = useState('creating'); // creating | lobby | countdown | question | reveal | finished | error
  const [error, setError] = useState('');
  const [pin, setPin] = useState('');
  const [quiz, setQuiz] = useState(null);
  const [players, setPlayers] = useState([]);
  const [joinBaseUrl, setJoinBaseUrl] = useState(window.location.origin);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(() => isMuted());

  const [countdown, setCountdown] = useState(null);
  const [countdownLeft, setCountdownLeft] = useState(3);
  const [question, setQuestion] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answerProgress, setAnswerProgress] = useState({ answeredCount: 0, totalPlayers: 0 });
  const [results, setResults] = useState(null);
  const [finalData, setFinalData] = useState(null);
  const [podiumStep, setPodiumStep] = useState(0);

  // Construimos la URL del QR: si el anfitrión está en localhost, intentamos usar la IP LAN
  useEffect(() => {
    const { hostname, port, protocol, origin } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      api
        .getNetworkInfo()
        .then(({ localIp }) => {
          if (localIp && localIp !== 'localhost') {
            setJoinBaseUrl(`${protocol}//${localIp}${port ? `:${port}` : ''}`);
          }
        })
        .catch(() => setJoinBaseUrl(origin));
    } else {
      setJoinBaseUrl(origin);
    }
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const onPlayersUpdated = ({ players: list }) => {
      if (list.length > prevPlayerCountRef.current) {
        playPlayerJoin();
      }
      prevPlayerCountRef.current = list.length;
      setPlayers(list);
    };
    const onCountdown = (payload) => {
      setCountdown(payload);
      lastCountdownTickRef.current = null;
      const left = Math.max(1, Math.ceil((payload.endsAt - Date.now()) / 1000));
      setCountdownLeft(left);
      setPhase('countdown');
    };
    const onQuestion = (payload) => {
      setQuestion(payload);
      setResults(null);
      lastUrgentTickRef.current = null;
      setAnswerProgress({ answeredCount: 0, totalPlayers: payload.totalPlayers || 0 });
      setTimeLeft(Math.max(0, Math.ceil((payload.endsAt - Date.now()) / 1000)));
      playQuestionStart();
      setPhase('question');
    };
    const onAnswerProgress = (progress) => setAnswerProgress(progress);
    const onQuestionResults = (data) => {
      setResults(data);
      playTimeUp();
      setPhase('reveal');
    };
    const onFinished = (data) => {
      setFinalData(data);
      setPodiumStep(0);
      setPhase('finished');
    };

    socket.on('room:players_updated', onPlayersUpdated);
    socket.on('game:countdown', onCountdown);
    socket.on('game:question', onQuestion);
    socket.on('game:answer_progress', onAnswerProgress);
    socket.on('game:question_results', onQuestionResults);
    socket.on('game:finished', onFinished);

    socket.emit('host:create_room', { quizId }, (res) => {
      if (res?.error) {
        setError(res.error);
        setPhase('error');
        return;
      }
      setPin(res.pin);
      setQuiz(res.quiz);
      setPlayers(res.players || []);
      prevPlayerCountRef.current = (res.players || []).length;
      setPhase('lobby');
    });

    return () => {
      socket.off('room:players_updated', onPlayersUpdated);
      socket.off('game:countdown', onCountdown);
      socket.off('game:question', onQuestion);
      socket.off('game:answer_progress', onAnswerProgress);
      socket.off('game:question_results', onQuestionResults);
      socket.off('game:finished', onFinished);
    };
  }, [quizId]);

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
      const remaining = Math.max(0, Math.ceil((question.endsAt - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining >= 1 && remaining <= 5 && remaining !== lastUrgentTickRef.current) {
        lastUrgentTickRef.current = remaining;
        playTickUrgent();
      }
    }, 180);
    return () => clearInterval(interval);
  }, [phase, question]);

  useEffect(() => {
    if (phase !== 'finished' || !finalData) return;
    const timers = [];
    const has3 = Boolean(finalData.podium[2]);
    const has2 = Boolean(finalData.podium[1]);
    let delay = 250;

    if (has3) {
      timers.push(
        setTimeout(() => {
          setPodiumStep((s) => Math.max(s, 1));
          playPodiumReveal(3);
        }, delay)
      );
      delay += 650;
    }
    if (has2) {
      timers.push(
        setTimeout(() => {
          setPodiumStep((s) => Math.max(s, 2));
          playPodiumReveal(2);
        }, delay)
      );
      delay += 650;
    }
    timers.push(
      setTimeout(() => {
        setPodiumStep(3);
        playPodiumReveal(1);
      }, delay)
    );

    return () => timers.forEach(clearTimeout);
  }, [phase, finalData]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
  };

  const handleKick = (playerId) => {
    if (!pin) return;
    socketRef.current?.emit('host:kick_player', { pin, playerId });
  };

  const joinUrl = pin ? `${joinBaseUrl}/?pin=${pin}` : '';

  const handleCopyUrl = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const handleShareUrl = async () => {
    if (!joinUrl) return;
    const shareData = {
      title: `CampusQuiz — ${quiz?.title || 'Partida en vivo'}`,
      text: `¡Únete a mi partida de CampusQuiz con el PIN ${pin}!`,
      url: joinUrl,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyUrl();
  };

  const handleStart = () => {
    setError('');
    socketRef.current?.emit('host:start_game', { pin }, (res) => {
      if (res?.error) setError(res.error);
    });
  };

  const handleEndQuestion = () => {
    socketRef.current?.emit('host:end_question', { pin });
  };

  const handleNext = () => {
    socketRef.current?.emit('host:next_question', { pin });
  };

  const handleExit = () => {
    if (pin) {
      socketRef.current?.emit('host:close_room', { pin });
    }
    onExit();
  };

  return (
    <div className="game-screen">
      <div className="game-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="/brand/campusquiz-icono-oscuro.svg"
            alt="CampusQuiz"
            style={{ width: 34, height: 34, borderRadius: 10, display: 'block', flexShrink: 0 }}
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>{quiz?.title || 'Cargando...'}</div>
            <div style={{ fontSize: 12, opacity: 0.72 }}>
              {quiz?.subject?.name || 'Sala en vivo'}
              {pin ? ` · PIN: ${pin}` : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="btn btn-sm game-topbar-btn"
            onClick={toggleMute}
            title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button className="btn btn-sm game-topbar-btn" onClick={handleExit}>
            <LogOut size={15} /> Salir
          </button>
        </div>
      </div>

      {phase === 'creating' && (
        <div className="player-center">
          <h2>Creando sala en vivo...</h2>
        </div>
      )}

      {phase === 'error' && (
        <div className="player-center">
          <div className="card" style={{ color: '#0f172a', maxWidth: 420 }}>
            <h2 style={{ marginBottom: 8 }}>No se pudo iniciar</h2>
            <p style={{ color: '#64748b', marginBottom: 16 }}>{error}</p>
            <button className="btn btn-primary" onClick={onExit}>
              Volver a mis tests
            </button>
          </div>
        </div>
      )}

      {phase === 'lobby' && (
        <div className="lobby-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="pin-banner">
              <div style={{ fontSize: 14, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Código PIN de la partida
              </div>
              <div className="pin-huge">{pin}</div>
              <div style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                <span>Únete en: <strong>{joinBaseUrl}</strong></span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyUrl}
                  style={{ padding: '4px 10px' }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copiado' : 'Copiar enlace'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleShareUrl}
                  style={{ padding: '4px 10px' }}
                >
                  <Share2 size={14} /> Compartir
                </button>
              </div>
            </div>

            {error && <div className="error-banner">{error}</div>}

            <div
              style={{
                background: 'var(--game-panel-bg)',
                border: '1px solid var(--game-panel-border)',
                borderRadius: 20,
                padding: 22,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Users size={22} />
                  <h2 style={{ fontSize: 22 }}>
                    {players.length} {players.length === 1 ? 'jugador' : 'jugadores'}
                  </h2>
                </div>

                <button
                  className="btn btn-lg"
                  style={{ background: '#22c55e', color: '#052e16', fontWeight: 800 }}
                  onClick={handleStart}
                  disabled={players.length === 0}
                >
                  <Play size={18} /> Empezar partida
                </button>
              </div>

              {players.length === 0 ? (
                <p style={{ opacity: 0.72, margin: '18px 0 4px', fontSize: 15 }}>
                  Esperando a que tus compañeros escaneen el QR o introduzcan el PIN...
                </p>
              ) : (
                <div className="players-chip-list">
                  {players.map((p) => (
                    <span key={p.id} className="player-chip player-chip-host" style={{ background: p.color }}>
                      <span>{p.name}</span>
                      <button
                        type="button"
                        className="player-chip-kick"
                        title={`Expulsar a ${p.name}`}
                        aria-label={`Expulsar a ${p.name}`}
                        onClick={() => handleKick(p.id)}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="qr-card">
            <h3 style={{ fontSize: 18, marginBottom: 6 }}>Escanea para unirte</h3>
            <p style={{ fontSize: 13, color: '#64748b', margin: '0 0 16px' }}>
              {window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
                ? 'Abre la cámara de tu móvil en la misma red Wi-Fi'
                : 'Abre la cámara de tu móvil para entrar desde cualquier lugar'}
            </p>
            <div
              style={{
                display: 'inline-flex',
                padding: 14,
                borderRadius: 16,
                border: '1.5px solid #e2e8f0',
                background: '#fff',
              }}
            >
              <QRCodeSVG value={joinUrl} size={200} level="M" />
            </div>
            <p style={{ fontSize: 11, color: '#64748b', margin: '12px 0 0', wordBreak: 'break-all' }}>
              {joinUrl}
            </p>
          </aside>
        </div>
      )}

      {phase === 'countdown' && countdown && (
        <div className="countdown-stage">
          <span
            style={{
              background: 'var(--game-chip-bg)',
              color: 'var(--game-chip-text)',
              padding: '7px 16px',
              borderRadius: 999,
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
            Pregunta {countdown.questionIndex + 1} de {countdown.totalQuestions}
          </span>
          <div className="question-box" style={{ maxWidth: 820, width: '100%' }}>
            {countdown.text}
          </div>
          <div key={countdownLeft} className="countdown-number">
            {countdownLeft > 0 ? countdownLeft : '¡Ya!'}
          </div>
          <p style={{ opacity: 0.78, fontSize: 16, margin: 0 }}>¡Prepárate!</p>
        </div>
      )}

      {phase === 'question' && question && (
        <div className="question-stage">
          <div className="time-progress-track">
            <div
              className={`time-progress-bar ${timeLeft <= 5 ? 'urgent' : ''}`}
              style={{
                width: `${Math.max(0, Math.min(100, (timeLeft / Math.max(1, question.timeLimit)) * 100))}%`,
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div className={`timer-ring ${timeLeft <= 5 ? 'urgent' : ''}`}>{timeLeft}</div>

            <div style={{ textAlign: 'center', flex: 1 }}>
              <span
                style={{
                  background: 'var(--game-chip-bg)',
                  color: 'var(--game-chip-text)',
                  padding: '6px 14px',
                  borderRadius: 999,
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                Pregunta {question.questionIndex + 1} de {question.totalQuestions}
              </span>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>
                {answerProgress.answeredCount}/{answerProgress.totalPlayers}
              </div>
              <div style={{ fontSize: 12, opacity: 0.78, marginBottom: 6 }}>respuestas</div>
              <button
                className="btn btn-sm"
                style={{ background: 'var(--game-chip-bg)', color: 'var(--game-chip-text)', border: '1px solid var(--game-panel-border)' }}
                onClick={handleEndQuestion}
              >
                Mostrar resultado <SkipForward size={14} />
              </button>
            </div>
          </div>

          <div className="question-box">{question.text}</div>

          <div className="options-grid">
            {question.options.map((opt, idx) => {
              const style = OPTION_STYLES[idx];
              return (
                <div
                  key={idx}
                  className="option-tile"
                  style={{ background: style.bg, cursor: 'default' }}
                >
                  <span className="option-shape">{style.shape}</span>
                  <span>{opt}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {phase === 'reveal' && results && question && (
        <div className="question-stage">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, opacity: 0.75 }}>
                Pregunta {results.questionIndex + 1} de {results.totalQuestions} · {results.answeredCount}/{results.totalPlayers} respondieron
              </div>
              <h2 style={{ fontSize: 24, marginTop: 2 }}>{question.text}</h2>
            </div>

            <button
              className="btn btn-lg"
              style={{ background: '#22c55e', color: '#052e16', fontWeight: 800 }}
              onClick={handleNext}
            >
              {results.isLastQuestion ? 'Ver podio final' : 'Siguiente pregunta'} <ArrowRight size={18} />
            </button>
          </div>

          <div className="grid-reveal">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="bars-grid">
                {OPTION_STYLES.map((style, idx) => {
                  const count = results.distribution[idx] || 0;
                  const maxCount = Math.max(1, ...results.distribution);
                  const pct = Math.round((count / maxCount) * 100);
                  const isCorrect = idx === results.correctIndex;
                  return (
                    <div key={idx} className="bar-col">
                      <div
                        className="bar-fill"
                        style={{
                          height: `${Math.max(12, pct)}%`,
                          background: style.bg,
                          opacity: isCorrect ? 1 : 0.45,
                          outline: isCorrect ? '3px solid #fff' : 'none',
                        }}
                      >
                        {count}
                      </div>
                      <span style={{ fontSize: 18, fontWeight: 700 }}>
                        {style.shape} {isCorrect ? '✓' : ''}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="card" style={{ color: '#0f172a', padding: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#16a34a', textTransform: 'uppercase' }}>
                  Respuesta correcta
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                  {OPTION_STYLES[results.correctIndex]?.shape} {question.options[results.correctIndex]}
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--game-panel-bg)', border: '1px solid var(--game-panel-border)', borderRadius: 18, padding: 18 }}>
              <h3 style={{ fontSize: 18, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={18} color="#fbbf24" /> Clasificación
              </h3>
              <div className="leaderboard">
                {results.leaderboard.map((p) => (
                  <div key={p.id} className={`lb-row ${p.rank === 1 ? 'top1' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <strong style={{ width: 24 }}>#{p.rank}</strong>
                      <span
                        className="subject-dot"
                        style={{ width: 12, height: 12, background: p.color }}
                      />
                      <span style={{ fontWeight: 700 }}>{p.name}</span>
                      {p.streak >= 2 && (
                        <span className="streak-badge" title={`Racha de ${p.streak}`}>
                          <Flame size={12} /> {p.streak}
                        </span>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 800 }}>{p.score} pts</div>
                      {p.lastEarned > 0 && (
                        <div style={{ fontSize: 11, color: '#86efac' }}>+{p.lastEarned}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {phase === 'finished' && finalData && (
        <div className="question-stage" style={{ textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
          {podiumStep >= 3 && (
            <div className="confetti-layer" aria-hidden="true">
              {CONFETTI_PIECES.map((c) => (
                <span
                  key={c.id}
                  className="confetti-piece"
                  style={{
                    left: c.left,
                    width: c.size,
                    height: c.size,
                    background: c.color,
                    animationDelay: c.delay,
                    animationDuration: c.duration,
                    '--confetti-drift': c.drift,
                  }}
                />
              ))}
            </div>
          )}

          <div style={{ position: 'relative', zIndex: 2 }}>
            <div style={{ fontSize: 14, opacity: 0.78, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              {finalData.subjectName} · {finalData.quizTitle}
            </div>
            <h1 style={{ fontSize: 'clamp(32px, 5vw, 48px)', marginTop: 6 }}>¡Podio final!</h1>
          </div>

          <div className="podium-grid" style={{ position: 'relative', zIndex: 2 }}>
            {/* 2º puesto */}
            {finalData.podium[1] ? (
              <div
                className={`podium-step ${podiumStep >= 2 ? 'revealed' : 'hidden-step'}`}
                style={{ background: '#475569', minHeight: 165 }}
              >
                <div style={{ fontSize: 28, fontWeight: 800 }}>2º</div>
                <div style={{ fontSize: 20, fontWeight: 700, margin: '8px 0 4px' }}>
                  {finalData.podium[1].name}
                </div>
                <div style={{ fontSize: 16, opacity: 0.9 }}>{finalData.podium[1].score} pts</div>
              </div>
            ) : <div />}

            {/* 1º puesto */}
            {finalData.podium[0] && (
              <div
                className={`podium-step podium-first ${podiumStep >= 3 ? 'revealed' : 'hidden-step'}`}
                style={{
                  background: 'linear-gradient(180deg, #f59e0b 0%, #d97706 100%)',
                  minHeight: 220,
                }}
              >
                <Trophy size={36} style={{ marginBottom: 6 }} />
                <div style={{ fontSize: 32, fontWeight: 800 }}>1º</div>
                <div style={{ fontSize: 24, fontWeight: 800, margin: '8px 0 4px' }}>
                  {finalData.podium[0].name}
                </div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{finalData.podium[0].score} pts</div>
              </div>
            )}

            {/* 3º puesto */}
            {finalData.podium[2] ? (
              <div
                className={`podium-step ${podiumStep >= 1 ? 'revealed' : 'hidden-step'}`}
                style={{ background: '#9a3412', minHeight: 140 }}
              >
                <div style={{ fontSize: 26, fontWeight: 800 }}>3º</div>
                <div style={{ fontSize: 18, fontWeight: 700, margin: '8px 0 4px' }}>
                  {finalData.podium[2].name}
                </div>
                <div style={{ fontSize: 15, opacity: 0.9 }}>{finalData.podium[2].score} pts</div>
              </div>
            ) : <div />}
          </div>

          {finalData.leaderboard.length > 3 && podiumStep >= 3 && (
            <div style={{ maxWidth: 600, width: '100%', margin: '0 auto', textAlign: 'left', position: 'relative', zIndex: 2 }}>
              <div className="leaderboard">
                {finalData.leaderboard.slice(3).map((p) => (
                  <div key={p.id} className="lb-row">
                    <span>
                      <strong>#{p.rank}</strong> {p.name}
                    </span>
                    <strong>{p.score} pts</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 12, position: 'relative', zIndex: 2 }}>
            <button className="btn btn-lg" style={{ background: '#fff', color: '#312e81' }} onClick={handleExit}>
              Volver a mis tests
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
