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
    playTone(392, 0.14, 'triangle', 0.12, 0);
    playTone(493.88, 0.2, 'triangle', 0.12, 0.1);
  } else if (place === 2) {
    playTone(440, 0.14, 'triangle', 0.13, 0);
    playTone(554.37, 0.22, 'triangle', 0.13, 0.1);
  } else if (place === 1) {
    playTone(523.25, 0.14, 'triangle', 0.14, 0);
    playTone(659.25, 0.14, 'triangle', 0.14, 0.09);
    playTone(783.99, 0.14, 'triangle', 0.15, 0.18);
    playTone(1046.5, 0.45, 'triangle', 0.16, 0.27);
  }
}
