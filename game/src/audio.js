// Tiny WebAudio synth: engine hum, item jingles, countdown beeps and a
// finish fanfare. No audio files, everything is oscillators and noise.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 720;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function setMuted(value) {
  muted = value;
  if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

/** Engine pitch follows player speed; silent on menus and when muted. */
export function updateEngine(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const target = muted || !racing ? 0 : 0.028 + speedRatio * 0.035;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(62 + speedRatio * 168, ctx.currentTime, 0.06);
}

function tone(freq, start, dur, type = 'square', vol = 0.08, slideTo = null) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  countdown(final) { tone(final ? 880 : 440, 0, final ? 0.5 : 0.18, 'square', 0.09); },
  pickup() { tone(660, 0, 0.09); tone(880, 0.07, 0.09); tone(1320, 0.14, 0.16); },
  boost() { tone(220, 0, 0.42, 'sawtooth', 0.07, 980); },
  shield() { tone(520, 0, 0.25, 'sine', 0.1, 1040); },
  banana() { tone(392, 0, 0.12, 'triangle', 0.09, 262); },
  spin() { tone(900, 0, 0.5, 'square', 0.07, 180); },
  block() { tone(1180, 0, 0.14, 'sine', 0.1); tone(1560, 0.08, 0.2, 'sine', 0.08); },
  bump() { tone(140, 0, 0.1, 'triangle', 0.08, 90); },
  lap() { tone(784, 0, 0.14); tone(1046, 0.12, 0.22); },
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.3, 'square', 0.08));
  },
};
