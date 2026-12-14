// Tiny WebAudio synth: no audio files, every sound is a few oscillators.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.08); },
  move() { tone(220, 0.12, 'sine', 0.06, 0, 330); },
  swing() { tone(900, 0.14, 'sawtooth', 0.05, 0, 240); },
  hit() { tone(160, 0.16, 'square', 0.1, 0, 80); tone(520, 0.08, 'triangle', 0.07); },
  crit() { tone(1180, 0.2, 'square', 0.09, 0, 1560); tone(180, 0.22, 'square', 0.11, 0.02, 70); },
  miss() { tone(480, 0.16, 'sine', 0.07, 0, 760); },
  heal() { tone(523, 0.18, 'sine', 0.09); tone(784, 0.24, 'sine', 0.09, 0.1); },
  shield() { tone(392, 0.2, 'triangle', 0.1); tone(587, 0.26, 'triangle', 0.08, 0.08); },
  fire() { tone(300, 0.3, 'sawtooth', 0.07, 0, 90); },
  fall() { tone(330, 0.4, 'triangle', 0.11, 0, 110); },
  turn() { tone(440, 0.1, 'triangle', 0.07); tone(587, 0.12, 'triangle', 0.07, 0.09); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.11, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, i * 0.17)); },
};

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;
