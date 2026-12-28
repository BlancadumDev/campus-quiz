import React, { useEffect, useRef, useState } from 'react';
import {
  LogOut,
  Volume2,
  VolumeX,
  ArrowRight,
  RotateCcw,
  Trophy,
  CheckCircle2,
  XCircle,
  Flame,
} from 'lucide-react';
import { OPTION_STYLES } from '../constants.js';
import { api } from '../api.js';
import {
  isMuted,
  setMuted as saveMuted,
  playQuestionStart,
  playTickUrgent,
  playCorrect,
  playWrong,
  playTimeUp,
  playPodiumReveal,
} from '../sound.js';

const CONFETTI_COLORS = ['#fbbf24', '#e21b3c', '#1368ce', '#26890c', '#a855f7', '#38bdf8', '#fb7185'];
const CONFETTI_PIECES = Array.from({ length: 40 }, (_, i) => ({
  id: i,
  left: `${(i * 37) % 100}%`,
  delay: `${((i * 13) % 24) / 10}s`,
  duration: `${2.8 + ((i * 7) % 18) / 10}s`,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  size: `${8 + (i % 5) * 2}px`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (20 + ((i * 11) % 50))}px`,
}));

export default function SoloGame({ quiz, onExit }) {
  const questions = quiz?.questions || [];
  const lastUrgentTickRef = useRef(null);
  const startedAtRef = useRef(Date.now());

  const [muted, setMutedState] = useState(() => isMuted());
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState(questions.length > 0 ? 'question' : 'empty'); // question | reveal | finished | empty
  const [timeLeft, setTimeLeft] = useState(() => Number(questions[0]?.timeLimit) || 20);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [lastEarned, setLastEarned] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [answers, setAnswers] = useState([]);

  const currentQuestion = questions[index];
  const currentLimit = Number(currentQuestion?.timeLimit) || 20;

  useEffect(() => {
    if (phase !== 'question' || !currentQuestion) return;
    startedAtRef.current = Date.now();
    lastUrgentTickRef.current = null;
    setTimeLeft(currentLimit);
    playQuestionStart();

    const interval = setInterval(() => {
      const elapsedSec = (Date.now() - startedAtRef.current) / 1000;
      const remaining = Math.max(0, Math.ceil(currentLimit - elapsedSec));
      setTimeLeft(remaining);

      if (remaining >= 1 && remaining <= 5 && remaining !== lastUrgentTickRef.current) {
        lastUrgentTickRef.current = remaining;
        playTickUrgent();
      }

      if (remaining <= 0) {
        clearInterval(interval);
        finishQuestion(null, true);
      }
    }, 180);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, phase]);

  const finishQuestion = (optIdx, timedOut = false) => {
    if (!currentQuestion) return;
    const isCorrect = !timedOut && optIdx === currentQuestion.correctIndex;
    const elapsedMs = Math.max(0, Date.now() - startedAtRef.current);
    const durationMs = currentLimit * 1000;
    const remainingRatio = Math.max(0, Math.min(1, 1 - elapsedMs / durationMs));
    const basePoints = Number(currentQuestion.points) || 1000;

    let earned = 0;
    let nextStreak = 0;
    if (isCorrect) {
      nextStreak = streak + 1;
      const speedPoints = Math.round(basePoints * (0.5 + 0.5 * remainingRatio));
      const streakBonus = Math.min(nextStreak - 1, 5) * 50;
      earned = speedPoints + streakBonus;
      setScore((s) => s + earned);
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      playCorrect();
    } else {
      setStreak(0);
      if (timedOut) playTimeUp();
      else playWrong();
    }

    setSelectedIndex(optIdx);
    setLastEarned(earned);
    setAnswers((prev) => [
      ...prev,
      {
        question: currentQuestion,
        selectedIndex: optIdx,
        timedOut,
        isCorrect,
        earned,
      },
    ]);
    setPhase('reveal');
  };

  const handleAnswer = (optIdx) => {
    if (phase !== 'question') return;
    finishQuestion(optIdx, false);
  };

  const handleNext = () => {
    const nextIdx = index + 1;
    if (nextIdx >= questions.length) {
      playPodiumReveal(1);
      api.recordMyScore(score).catch(() => {});
      setPhase('finished');
    } else {
      setSelectedIndex(null);
      setLastEarned(0);
      setIndex(nextIdx);
      setPhase('question');
    }
  };

  const handleRestart = () => {
    setIndex(0);
    setSelectedIndex(null);
    setLastEarned(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setAnswers([]);
    setTimeLeft(Number(questions[0]?.timeLimit) || 20);
    setPhase(questions.length > 0 ? 'question' : 'empty');
  };

  const toggleMute = () => {
    const next = !muted;
    setMutedState(next);
    saveMuted(next);
  };

  const correctCount = answers.filter((a) => a.isCorrect).length;
  const accuracy = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
  const missedAnswers = answers.filter((a) => !a.isCorrect);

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
            <div style={{ fontWeight: 700, fontSize: 15 }}>{quiz?.title || 'Práctica individual'}</div>
            <div style={{ fontSize: 12, opacity: 0.72 }}>
              Modo individual · {quiz?.subject?.name || 'Práctica'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}
            onClick={toggleMute}
            title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            className="btn btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}
            onClick={onExit}
          >
            <LogOut size={15} /> Salir
          </button>
        </div>
      </div>

      {phase === 'empty' && (
        <div className="player-center">
          <h2>Este test no tiene preguntas todavía.</h2>
          <button className="btn btn-primary btn-lg" onClick={onExit}>
            Volver a Mis Tests
          </button>
        </div>
      )}

      {(phase === 'question' || phase === 'reveal') && currentQuestion && (
        <div className="question-stage">
          {phase === 'question' && (
            <div className="time-progress-track">
              <div
                className={`time-progress-bar ${timeLeft <= 5 ? 'urgent' : ''}`}
                style={{
                  width: `${Math.max(0, Math.min(100, (timeLeft / Math.max(1, currentLimit)) * 100))}%`,
                }}
              />
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div className={`timer-ring ${phase === 'question' && timeLeft <= 5 ? 'urgent' : ''}`}>
              {phase === 'question' ? timeLeft : selectedIndex === currentQuestion.correctIndex ? '✓' : '✕'}
            </div>

            <div style={{ textAlign: 'center', flex: 1 }}>
              <span
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  padding: '6px 14px',
                  borderRadius: 999,
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                Pregunta {index + 1} de {questions.length}
                {currentQuestion.category ? ` · ${currentQuestion.category}` : ''}
              </span>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>{score} pts</div>
              <div style={{ fontSize: 12, opacity: 0.78, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {streak >= 2 ? (
                  <span className="streak-badge">
                    <Flame size={11} /> Racha {streak}
                  </span>
                ) : (
                  <span>{correctCount}/{answers.length} aciertos</span>
                )}
              </div>
            </div>
          </div>

          <div className="question-box">{currentQuestion.text}</div>

          <div className="options-grid">
            {currentQuestion.options.map((opt, idx) => {
              const style = OPTION_STYLES[idx];
              const isCorrect = idx === currentQuestion.correctIndex;
              const isSelected = idx === selectedIndex;
              const classes = ['option-tile'];
              if (phase === 'reveal') {
                if (isCorrect) classes.push('correct-highlight');
                else if (!isSelected) classes.push('dimmed');
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={phase !== 'question'}
                  className={classes.join(' ')}
                  style={{
                    background: style.bg,
                    cursor: phase === 'question' ? 'pointer' : 'default',
                  }}
                  onClick={() => handleAnswer(idx)}
                >
                  <span className="option-shape">{style.shape}</span>
                  <span style={{ flex: 1 }}>{opt}</span>
                  {phase === 'reveal' && isCorrect && <CheckCircle2 size={24} />}
                  {phase === 'reveal' && isSelected && !isCorrect && <XCircle size={24} />}
                </button>
              );
            })}
          </div>

          {phase === 'reveal' && (
            <div
              className="card"
              style={{
                color: '#0f172a',
                padding: '16px 20px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: 18,
                    color: selectedIndex === currentQuestion.correctIndex ? '#16a34a' : '#dc2626',
                  }}
                >
                  {selectedIndex === currentQuestion.correctIndex
                    ? `¡Correcto! +${lastEarned} pts`
                    : selectedIndex === null
                      ? '¡Se acabó el tiempo!'
                      : 'Incorrecto'}
                </div>
                <div style={{ fontSize: 14, color: '#475569', marginTop: 2 }}>
                  Respuesta correcta: <strong>{OPTION_STYLES[currentQuestion.correctIndex]?.shape} {currentQuestion.options[currentQuestion.correctIndex]}</strong>
                </div>
              </div>

              <button type="button" className="btn btn-primary btn-lg" onClick={handleNext}>
                {index + 1 >= questions.length ? 'Ver resumen' : 'Siguiente'} <ArrowRight size={18} />
              </button>
            </div>
          )}
        </div>
      )}

      {phase === 'finished' && (
        <div className="question-stage" style={{ position: 'relative', overflow: 'hidden' }}>
          {accuracy >= 70 && (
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

          <div style={{ textAlign: 'center', position: 'relative', zIndex: 2 }}>
            <Trophy size={56} color="#fbbf24" style={{ marginBottom: 8 }} />
            <h1 style={{ fontSize: 'clamp(28px, 4.5vw, 42px)' }}>
              {accuracy >= 80 ? '¡Excelente!' : accuracy >= 50 ? '¡Buen repaso!' : '¡Sigue practicando!'}
            </h1>
            <p style={{ opacity: 0.82, margin: '6px 0 22px' }}>
              {quiz?.title}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 12,
                maxWidth: 620,
                margin: '0 auto 24px',
              }}
            >
              <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 16, padding: 16 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Puntuación</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{score}</div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 16, padding: 16 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Aciertos</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>
                  {correctCount}/{questions.length} ({accuracy}%)
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.14)', borderRadius: 16, padding: 16 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Mejor racha</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{bestStreak}</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 24 }}>
              <button
                type="button"
                className="btn btn-lg"
                style={{ background: '#22c55e', color: '#052e16', fontWeight: 800 }}
                onClick={handleRestart}
              >
                <RotateCcw size={18} /> Reintentar
              </button>
              <button
                type="button"
                className="btn btn-lg"
                style={{ background: '#fff', color: '#312e81' }}
                onClick={onExit}
              >
                Volver a Mis Tests
              </button>
            </div>
          </div>

          {missedAnswers.length > 0 && (
            <div style={{ maxWidth: 760, width: '100%', margin: '0 auto', position: 'relative', zIndex: 2 }}>
              <h2 style={{ fontSize: 20, marginBottom: 12 }}>
                Repaso de preguntas falladas ({missedAnswers.length})
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {missedAnswers.map((item, idx) => (
                  <div key={idx} className="card" style={{ color: '#0f172a', padding: 16 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>
                      {item.question.text}
                    </div>
                    <div style={{ fontSize: 13, color: '#dc2626', marginBottom: 4 }}>
                      Tu respuesta:{' '}
                      <strong>
                        {item.timedOut || item.selectedIndex === null
                          ? 'Sin responder (tiempo agotado)'
                          : `${OPTION_STYLES[item.selectedIndex]?.shape} ${item.question.options[item.selectedIndex]}`}
                      </strong>
                    </div>
                    <div style={{ fontSize: 13, color: '#16a34a' }}>
                      Correcta:{' '}
                      <strong>
                        {OPTION_STYLES[item.question.correctIndex]?.shape}{' '}
                        {item.question.options[item.question.correctIndex]}
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
