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
  Play,
  SlidersHorizontal,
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

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildSessionQuestions(source, { count, shuffleQuestions, shuffleOptions }) {
  let list = [...source];
  if (shuffleQuestions) {
    list = shuffleArray(list);
  }
  const safeCount = Math.max(1, Math.min(list.length, Number(count) || list.length));
  list = list.slice(0, safeCount);
  if (shuffleOptions) {
    list = list.map((item) => {
      const tagged = (item.options || []).map((text, idx) => ({
        text,
        isCorrect: idx === item.correctIndex,
      }));
      const shuffled = shuffleArray(tagged);
      const newCorrect = shuffled.findIndex((x) => x.isCorrect);
      return {
        ...item,
        options: shuffled.map((x) => x.text),
        correctIndex: newCorrect >= 0 ? newCorrect : 0,
      };
    });
  }
  return list;
}

export default function SoloGame({ quiz, onExit }) {
  const allQuestions = quiz?.questions || [];
  const lastUrgentTickRef = useRef(null);
  const startedAtRef = useRef(Date.now());

  const [muted, setMuted] = useState(() => isMuted());
  const [questionCount, setQuestionCount] = useState(() => allQuestions.length);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [sessionQuestions, setSessionQuestions] = useState(() => allQuestions);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState(
    allQuestions.length > 1 ? 'setup' : allQuestions.length === 1 ? 'question' : 'empty'
  ); // setup | question | reveal | finished | empty
  const [timeLeft, setTimeLeft] = useState(() => Number(allQuestions[0]?.timeLimit) || 20);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [lastEarned, setLastEarned] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [answers, setAnswers] = useState([]);

  const questions = sessionQuestions;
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
    const rawBase = Number(currentQuestion.points) || 100;
    const basePoints = rawBase >= 200 ? Math.min(100, Math.round(rawBase / 10)) : Math.max(10, Math.min(100, rawBase));

    let earned = 0;
    let nextStreak = 0;
    if (isCorrect) {
      nextStreak = streak + 1;
      const speedPoints = Math.round(basePoints * (0.5 + 0.5 * remainingRatio));
      const streakBonus = Math.min(nextStreak - 1, 5) * 5;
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
      api
        .recordMyScore(score, 'solo', {
          quizId: quiz?.id || null,
          quizTitle: quiz?.title || 'Práctica individual',
          subjectName: quiz?.subject?.name || '',
          correctCount: answers.filter((a) => a.isCorrect).length,
          totalQuestions: questions.length,
          bestStreak,
        })
        .catch(() => {});
      setPhase('finished');
    } else {
      setSelectedIndex(null);
      setLastEarned(0);
      setIndex(nextIdx);
      setPhase('question');
    }
  };

  const startSession = () => {
    if (allQuestions.length === 0) return;
    const prepared = buildSessionQuestions(allQuestions, {
      count: questionCount,
      shuffleQuestions,
      shuffleOptions,
    });
    setSessionQuestions(prepared);
    setIndex(0);
    setSelectedIndex(null);
    setLastEarned(0);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setAnswers([]);
    setTimeLeft(Number(prepared[0]?.timeLimit) || 20);
    setPhase('question');
  };

  const handleRestart = () => {
    startSession();
  };

  const quickCounts = [5, 10, 15, 20, 30, 40].filter((n) => n < allQuestions.length);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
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
            className="btn btn-sm game-topbar-btn"
            onClick={toggleMute}
            title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            className="btn btn-sm game-topbar-btn"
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

      {phase === 'setup' && (
        <div className="player-center" style={{ padding: '24px 16px' }}>
          <div
            className="card"
            style={{
              maxWidth: 520,
              width: '100%',
              padding: 28,
              color: 'var(--cq-text, #0f172a)',
              textAlign: 'left',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <SlidersHorizontal size={20} color="#2F5BFF" />
              <h2 style={{ margin: 0, fontSize: 22 }}>Configurar partida</h2>
            </div>
            <p style={{ margin: '0 0 20px', fontSize: 14, opacity: 0.78 }}>
              {quiz?.title} · <strong>{allQuestions.length}</strong> preguntas disponibles en total
            </p>

            <div className="field" style={{ marginBottom: 18 }}>
              <label style={{ fontWeight: 700, marginBottom: 8, display: 'block' }}>
                ¿Cuántas preguntas quieres practicar?
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                {quickCounts.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`btn btn-sm ${Number(questionCount) === n ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setQuestionCount(n)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn btn-sm ${Number(questionCount) === allQuestions.length ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setQuestionCount(allQuestions.length)}
                >
                  Todas ({allQuestions.length})
                </button>
              </div>
              <input
                type="number"
                className="input"
                min={1}
                max={allQuestions.length}
                value={questionCount}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(allQuestions.length, Number(e.target.value) || 1));
                  setQuestionCount(val);
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 22 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                />
                Aleatorizar orden y seleccionar al azar del total
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                />
                Mezclar orden de las respuestas (A/B/C/D)
              </label>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={startSession}
            >
              <Play size={18} /> Empezar ({Math.max(1, Math.min(allQuestions.length, Number(questionCount) || allQuestions.length))} preguntas)
            </button>
          </div>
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
                  background: 'var(--game-chip-bg)',
                  color: 'var(--game-chip-text)',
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
                {currentQuestion.explanation && (
                  <p className="answer-explanation" style={{ color: '#475569' }}>
                    {currentQuestion.explanation}
                  </p>
                )}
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
              <div style={{ background: 'var(--game-panel-bg)', border: '1px solid var(--game-panel-border)', borderRadius: 16, padding: 16 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Puntuación</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{score}</div>
              </div>
              <div style={{ background: 'var(--game-panel-bg)', border: '1px solid var(--game-panel-border)', borderRadius: 16, padding: 16 }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Aciertos</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>
                  {correctCount}/{questions.length} ({accuracy}%)
                </div>
              </div>
              <div style={{ background: 'var(--game-panel-bg)', border: '1px solid var(--game-panel-border)', borderRadius: 16, padding: 16 }}>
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
              {allQuestions.length > 1 && (
                <button
                  type="button"
                  className="btn btn-lg"
                  style={{ background: 'var(--game-chip-bg)', color: 'var(--game-chip-text)', border: '1px solid var(--game-panel-border)' }}
                  onClick={() => setPhase('setup')}
                >
                  <SlidersHorizontal size={18} /> Configurar
                </button>
              )}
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
                    {item.question.explanation && (
                      <p className="answer-explanation" style={{ color: '#475569' }}>
                        {item.question.explanation}
                      </p>
                    )}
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
