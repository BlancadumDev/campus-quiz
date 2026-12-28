const MUTE_KEY = 'campusquiz_muted';

let audioCtx = null;

function getContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function playTone(freq, duration = 0.12, type = 'triangle', volume = 0.12, delay = 0) {
  if (isMuted()) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPlayerJoin() {
  playTone(523.25, 0.08, 'sine', 0.08, 0);
  playTone(659.25, 0.1, 'sine', 0.08, 0.06);
}

export function playCountdownTick(count) {
  const freq = count === 1 ? 784 : count === 2 ? 659.25 : 523.25;
  playTone(freq, 0.14, 'triangle', 0.14, 0);
}

export function playQuestionStart() {
  playTone(523.25, 0.12, 'triangle', 0.12, 0);
  playTone(659.25, 0.12, 'triangle', 0.12, 0.07);
  playTone(783.99, 0.14, 'triangle', 0.13, 0.14);
  playTone(1046.5, 0.24, 'triangle', 0.14, 0.21);
}

export function playTickUrgent() {
  playTone(880, 0.07, 'square', 0.045, 0);
}

export function playAnswerSelect() {
  playTone(440, 0.07, 'sine', 0.1, 0);
  playTone(660, 0.09, 'sine', 0.1, 0.045);
}

export function playCorrect() {
  playTone(523.25, 0.12, 'triangle', 0.13, 0);
  playTone(659.25, 0.12, 'triangle', 0.13, 0.08);
  playTone(783.99, 0.14, 'triangle', 0.14, 0.16);
  playTone(1046.5, 0.28, 'sine', 0.15, 0.24);
}

export function playWrong() {
  playTone(260, 0.16, 'sawtooth', 0.08, 0);
  playTone(196, 0.24, 'sawtooth', 0.08, 0.12);
}

export function playTimeUp() {
  playTone(440, 0.15, 'triangle', 0.12, 0);
  playTone(329.63, 0.28, 'triangle', 0.12, 0.14);
}

export function playPodiumReveal(place) {
  if (place === 3) {
    playTone(392.0, 0.12, 'triangle', 0.12, 0);
    playTone(493.88, 0.12, 'triangle', 0.12, 0.1);
    playTone(587.33, 0.28, 'triangle', 0.13, 0.2);
  } else if (place === 2) {
    playTone(440.0, 0.12, 'triangle', 0.13, 0);
    playTone(554.37, 0.12, 'triangle', 0.13, 0.1);
    playTone(659.25, 0.3, 'triangle', 0.14, 0.2);
  } else if (place === 1) {
    // Fanfarria festiva de victoria (~2.4 s) con melodía y acorde final brillante
    const melody = [
      { f: 523.25, d: 0.11, t: 0.0 },   // Do5
      { f: 659.25, d: 0.11, t: 0.11 },  // Mi5
      { f: 783.99, d: 0.11, t: 0.22 },  // Sol5
      { f: 1046.5, d: 0.24, t: 0.33 },  // Do6
      { f: 783.99, d: 0.12, t: 0.58 },  // Sol5
      { f: 1046.5, d: 0.16, t: 0.72 },  // Do6
      { f: 1174.66, d: 0.14, t: 0.90 }, // Re6
      { f: 1318.51, d: 0.18, t: 1.05 }, // Mi6
      { f: 1567.98, d: 0.22, t: 1.24 }, // Sol6
      { f: 1046.5, d: 0.85, t: 1.5 },   // Do6 final largo
    ];
    for (const n of melody) {
      playTone(n.f, n.d, 'triangle', 0.14, n.t);
      playTone(n.f * 0.5, n.d * 0.9, 'sine', 0.07, n.t);
    }
    // Acorde final brillante (Do mayor) + bajo cálido
    playTone(261.63, 0.9, 'sine', 0.1, 1.5);
    playTone(523.25, 0.9, 'triangle', 0.11, 1.5);
    playTone(659.25, 0.9, 'triangle', 0.11, 1.5);
    playTone(783.99, 0.9, 'triangle', 0.11, 1.5);
    playTone(1318.51, 0.95, 'sine', 0.09, 1.52);
    playTone(1567.98, 1.0, 'sine', 0.07, 1.56);
  }
}
